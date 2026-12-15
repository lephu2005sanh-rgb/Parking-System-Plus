package com.swp391.parking.pricing;

import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.ParkingSession;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.Payment;
import com.swp391.parking.entity.PricingPolicy;
import com.swp391.parking.entity.Vehicle;
import com.swp391.parking.repository.PaymentRepository;
import com.swp391.parking.repository.PricingPolicyRepository;
import com.swp391.parking.service.SystemConfigService;
import com.swp391.parking.util.FeeCalculatorUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * Nối PricingEngine với dữ liệu thật: báo giá khi đặt, chụp quy tắc, tính phí khi ra, hoàn tiền khi huỷ/không đến.
 * Booking cũ (trước khi có bản chụp) vẫn tính đúng như trước để không đổi giá đã báo cho khách.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class BookingPricingService {

    public static final String MODE_PREPAY = "PREPAY";
    public static final String MODE_DEPOSIT = "DEPOSIT";
    public static final String MODE_FLAT = "FLAT";

    private static final BigDecimal DEFAULT_RATE = new BigDecimal("20000");

    private final PricingRuleService ruleService;
    private final PricingPolicyRepository pricingPolicyRepository;
    private final FeeCalculatorUtil feeCalculatorUtil;
    private final SystemConfigService systemConfigService;
    private final PaymentRepository paymentRepository;
    private final BookingPricingSnapshotRepository snapshotRepository;
    private final BookingSettlementRepository settlementRepository;

    public record BookingQuote(String mode, BigDecimal hourlyRate, BigDecimal bookedFee, BigDecimal payNow,
                               RuleSet rules, List<String> summary, List<PricingEngine.Line> adjustments) {}

    public record SessionFee(BigDecimal rate, BigDecimal baseFee, BigDecimal overtimeFee, BigDecimal penaltyFee,
                             BigDecimal discount, BigDecimal depositDeducted, BigDecimal total, BigDecimal gross,
                             BigDecimal earlyExitRefund, List<PricingEngine.Line> lines) {}

    /**
     * Giai đoạn này quy tắc giá chỉ áp dụng cho ô tô; xe máy (và loại khác) giữ nguyên cách tính cũ,
     * sẽ làm riêng sau.
     */
    public static boolean rulesApplyTo(com.swp391.parking.entity.VehicleType type) {
        if (type == null || type.getName() == null) return false;
        String name = type.getName().trim();
        return "CAR".equalsIgnoreCase(name) || "ELECTRIC_CAR".equalsIgnoreCase(name);
    }

    /** Quy tắc hiện hành của toà nhà cho loại xe này (xe ngoài phạm vi → bộ quy tắc kiểu cũ). */
    public RuleSet rulesFor(Long buildingId, com.swp391.parking.entity.VehicleType type) {
        return rulesApplyTo(type) ? ruleService.resolve(buildingId) : RuleSet.legacy();
    }

    // ── Khi đặt ──────────────────────────────────────────────────────────────

    public BookingQuote quote(Vehicle vehicle, Long buildingId, String bookingType,
                              LocalDateTime start, LocalDateTime end, long minutesUntilStart) {
        RuleSet rules = rulesFor(buildingId, vehicle.getVehicleType());
        Long vtId = vehicle.getVehicleType() != null ? vehicle.getVehicleType().getId() : null;
        List<PricingPolicy> active = vtId == null ? List.of()
                : pricingPolicyRepository.resolveActiveForBuilding(vtId, buildingId);
        BigDecimal rate = feeCalculatorUtil.resolveHourlyRate(active, start);
        List<String> summary = PricingEngine.customerSummary(rules, bookingType);

        if (!"HOURLY".equalsIgnoreCase(bookingType)) {
            BigDecimal flat = PricingEngine.vnd(feeCalculatorUtil.calculateSessionFee(
                    start, end, active, rate, bookingType, end));
            return new BookingQuote(MODE_FLAT, null, flat, flat, rules, summary, List.of());
        }

        BigDecimal raw = feeCalculatorUtil.calculateSessionFee(start, end, active, rate);
        PricingEngine.Adjusted adjusted = PricingEngine.adjust(rules, raw, start, end,
                feeCalculatorUtil.resolveDailyRate(active, start));
        String typeName = vehicle.getVehicleType() != null ? vehicle.getVehicleType().getName() : "";
        BigDecimal payNow = PricingEngine.prepay(rules, bookingType, adjusted.fee(),
                legacyDeposit(typeName, minutesUntilStart));
        return new BookingQuote(rules.on(PricingRuleKey.PREPAY) ? MODE_PREPAY : MODE_DEPOSIT,
                rate, adjusted.fee(), payNow, rules, summary, adjusted.lines());
    }

    @Transactional
    public void saveSnapshot(Booking booking, BookingQuote quote) {
        snapshotRepository.save(BookingPricingSnapshot.builder()
                .bookingId(booking.getId())
                .prepayMode(quote.mode())
                .bookedFee(quote.bookedFee())
                .prepaidAmount(quote.payNow())
                .hourlyRate(quote.hourlyRate())
                .rulesJson(ruleService.toJson(quote.rules()))
                .createdAt(LocalDateTime.now())
                .build());
    }

    /** Cọc kiểu cũ (BR-03d) — dùng khi quy tắc Trả trước bị tắt. */
    static BigDecimal legacyDeposit(String vehicleTypeName, long minutesUntilStart) {
        if (!"CAR".equalsIgnoreCase(vehicleTypeName) && !"ELECTRIC_CAR".equalsIgnoreCase(vehicleTypeName)) {
            return BigDecimal.ZERO;
        }
        if (minutesUntilStart < 10) return BigDecimal.ZERO;
        if (minutesUntilStart < 120) return new BigDecimal("10000");
        if (minutesUntilStart < 240) return new BigDecimal("15000");
        if (minutesUntilStart < 360) return new BigDecimal("20000");
        return new BigDecimal("30000");
    }

    // ── Khi ra ───────────────────────────────────────────────────────────────

    public SessionFee sessionFee(ParkingSession session, LocalDateTime exit) {
        LocalDateTime entry = session.getEntryTime();
        Long buildingId = buildingIdOf(session.getSlot());
        Long vtId = session.getVehicle() != null && session.getVehicle().getVehicleType() != null
                ? session.getVehicle().getVehicleType().getId() : null;
        // Tất cả phiên bản giá (kể cả đã bị thay) để tính đúng từng đoạn thời gian đã qua.
        List<PricingPolicy> policies = vtId == null ? List.of() : pricingPolicyRepository.resolveForBuilding(vtId, buildingId);
        List<PricingPolicy> active = vtId == null ? List.of() : pricingPolicyRepository.resolveActiveForBuilding(vtId, buildingId);
        BigDecimal rate = vtId == null ? DEFAULT_RATE
                : feeCalculatorUtil.resolveHourlyRate(policies, entry != null ? entry : LocalDateTime.now());
        if (entry == null || exit == null) {
            return new SessionFee(rate, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                    BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, List.of());
        }
        BigDecimal dailyRate = feeCalculatorUtil.resolveDailyRate(active, entry);
        Booking booking = session.getBooking();

        if (booking == null) {
            BigDecimal raw = feeCalculatorUtil.calculateSessionFee(entry, exit, policies, rate);
            RuleSet walkIn = rulesFor(buildingId, session.getVehicle() != null ? session.getVehicle().getVehicleType() : null);
            PricingEngine.Adjusted adj = PricingEngine.adjust(walkIn, raw, entry, exit, dailyRate);
            BigDecimal diff = adj.fee().subtract(PricingEngine.vnd(raw));
            return new SessionFee(rate, PricingEngine.vnd(raw), BigDecimal.ZERO, diff.max(BigDecimal.ZERO),
                    diff.negate().max(BigDecimal.ZERO), BigDecimal.ZERO, adj.fee(), adj.fee(), BigDecimal.ZERO,
                    adj.lines());
        }

        Optional<BookingPricingSnapshot> snap = snapshotRepository.findById(booking.getId());
        BigDecimal paid = booking.getDepositAmount() != null ? booking.getDepositAmount() : BigDecimal.ZERO;
        if (snap.isEmpty() || MODE_DEPOSIT.equals(snap.get().getPrepayMode())) {
            return legacyBookedFee(booking, entry, exit, policies, rate, paid);
        }

        RuleSet rules = ruleService.fromJson(snap.get().getRulesJson());
        BigDecimal bookedFee = snap.get().getBookedFee() != null ? snap.get().getBookedFee() : paid;
        PricingEngine.BookedExit r = PricingEngine.bookedExit(rules, booking.getBookingStartTime(),
                booking.getBookingEndTime(), entry, exit, bookedFee, paid,
                t -> feeCalculatorUtil.resolveHourlyRate(policies, t),
                feeCalculatorUtil.billingBlockMinutes(), dailyRate);
        BigDecimal extras = r.extras();
        return new SessionFee(rate, r.base(), extras, BigDecimal.ZERO, BigDecimal.ZERO, r.prepaid(), r.total(),
                r.base().add(extras), r.earlyExitRefund(), r.lines());
    }

    /** Cách tính trước khi có quy tắc: cọc được trừ vào tổng phí từ lúc vào; gói thì chỉ tính phần quá hạn. */
    private SessionFee legacyBookedFee(Booking booking, LocalDateTime entry, LocalDateTime exit,
                                       List<PricingPolicy> policies, BigDecimal rate, BigDecimal deposit) {
        String type = booking.getBookingType();
        LocalDateTime end = booking.getBookingEndTime();
        BigDecimal combined = feeCalculatorUtil.calculateSessionFee(entry, exit, policies, rate, type, end);
        BigDecimal overtime = feeCalculatorUtil.calculateOvertimeFee(type, exit, end, policies, rate);
        boolean flatPrepaid = type != null && !"HOURLY".equalsIgnoreCase(type) && deposit.signum() > 0;
        BigDecimal base = flatPrepaid ? deposit : combined.subtract(overtime);
        BigDecimal total = FeeCalculatorUtil.calculateTotal(base, overtime, BigDecimal.ZERO, BigDecimal.ZERO, deposit);
        return new SessionFee(rate, base, overtime, BigDecimal.ZERO, BigDecimal.ZERO, deposit, total,
                combined, BigDecimal.ZERO, List.of());
    }

    // ── Mô phỏng cho màn quản trị ────────────────────────────────────────────

    public record Simulation(List<String> summary, BigDecimal bookedFee, BigDecimal payNow, String mode,
                             List<PricingEngine.Line> adjustments, PricingEngine.BookedExit exit,
                             PricingEngine.Refund cancelNow, PricingEngine.Refund noShow) {}

    /**
     * Chạy thử bộ quy tắc (đang lưu, hoặc bản nháp gửi kèm) trên một tình huống: giá giờ, khung đặt, giờ vào/ra thực tế.
     * Không ghi gì vào DB.
     */
    public Simulation simulate(RuleSet rules, BigDecimal hourlyRate, BigDecimal dailyRate,
                               LocalDateTime start, LocalDateTime end, LocalDateTime entry, LocalDateTime exit,
                               LocalDateTime cancelAt) {
        BigDecimal rate = hourlyRate != null && hourlyRate.signum() > 0 ? hourlyRate : DEFAULT_RATE;
        BigDecimal raw = feeCalculatorUtil.calculateSessionFee(start, end, List.of(), rate);
        PricingEngine.Adjusted adj = PricingEngine.adjust(rules, raw, start, end, dailyRate);
        BigDecimal payNow = PricingEngine.prepay(rules, "HOURLY", adj.fee(), legacyDeposit("CAR",
                java.time.Duration.between(cancelAt != null ? cancelAt : start.minusHours(1), start).toMinutes()));
        PricingEngine.BookedExit exitResult = entry == null || exit == null ? null
                : PricingEngine.bookedExit(rules, start, end, entry, exit, adj.fee(), payNow, t -> rate,
                        feeCalculatorUtil.billingBlockMinutes(), dailyRate);
        LocalDateTime when = cancelAt != null ? cancelAt : start.minusMinutes(30);
        PricingEngine.Refund cancel = PricingEngine.cancelRefund(rules, payNow, when.minusMinutes(60), when, start,
                systemConfigService.getLongValue("BOOKING_CANCEL_WINDOW_MINUTES", 10));
        return new Simulation(PricingEngine.customerSummary(rules, "HOURLY"), adj.fee(), payNow,
                rules.on(PricingRuleKey.PREPAY) ? MODE_PREPAY : MODE_DEPOSIT, adj.lines(), exitResult, cancel,
                PricingEngine.noShowRefund(rules, payNow));
    }

    // ── Huỷ / không đến / ra sớm ─────────────────────────────────────────────

    /** Rules đã chụp khi đặt; booking cũ chưa có bản chụp thì dùng quy tắc hiện tại của toà nhà. */
    public RuleSet rulesFor(Booking booking) {
        return snapshotRepository.findById(booking.getId())
                .map(s -> ruleService.fromJson(s.getRulesJson()))
                .orElseGet(() -> rulesFor(buildingIdOf(booking.getSlot()),
                        booking.getVehicle() != null ? booking.getVehicle().getVehicleType() : null));
    }

    @Transactional
    public PricingEngine.Refund settleCancel(Booking booking, LocalDateTime now) {
        Payment deposit = paidDeposit(booking);
        BigDecimal paid = deposit != null ? deposit.getTotalAmount() : BigDecimal.ZERO;
        long legacyWindow = systemConfigService.getLongValue("BOOKING_CANCEL_WINDOW_MINUTES", 10);
        PricingEngine.Refund refund = PricingEngine.cancelRefund(rulesFor(booking), paid,
                booking.getDepositPaidAt(), now, booking.getBookingStartTime(), legacyWindow);
        record(booking, BookingSettlement.Kind.CANCEL, paid, refund, deposit, "BOOKING-CANCEL-REFUND-");
        return refund;
    }

    @Transactional
    public PricingEngine.Refund settleNoShow(Booking booking) {
        if (settlementRepository.existsByBookingIdAndKind(booking.getId(), BookingSettlement.Kind.NO_SHOW)) {
            return null;
        }
        Payment deposit = paidDeposit(booking);
        BigDecimal paid = deposit != null ? deposit.getTotalAmount() : BigDecimal.ZERO;
        PricingEngine.Refund refund = PricingEngine.noShowRefund(rulesFor(booking), paid);
        record(booking, BookingSettlement.Kind.NO_SHOW, paid, refund, deposit, "BOOKING-NOSHOW-REFUND-");
        return refund;
    }

    @Transactional
    public void recordEarlyExit(Long bookingId, BigDecimal paid, BigDecimal refundAmount) {
        if (bookingId == null || refundAmount == null || refundAmount.signum() <= 0) return;
        if (settlementRepository.existsByBookingIdAndKind(bookingId, BookingSettlement.Kind.EARLY_EXIT)) return;
        int pct = paid != null && paid.signum() > 0
                ? refundAmount.multiply(BigDecimal.valueOf(100)).divide(paid, 0, java.math.RoundingMode.HALF_UP).intValue()
                : 0;
        settlementRepository.save(BookingSettlement.builder()
                .bookingId(bookingId).kind(BookingSettlement.Kind.EARLY_EXIT)
                .paidAmount(paid).refundAmount(refundAmount).refundPercent(pct)
                .reason("Ra sớm hơn giờ kết thúc").createdAt(LocalDateTime.now()).build());
    }

    public Optional<BookingSettlement> latestSettlement(Long bookingId) {
        if (bookingId == null) return Optional.empty();
        return settlementRepository.findByBookingIdOrderByIdDesc(bookingId).stream().findFirst();
    }

    private void record(Booking booking, BookingSettlement.Kind kind, BigDecimal paid,
                        PricingEngine.Refund refund, Payment deposit, String refPrefix) {
        if (paid == null || paid.signum() <= 0) return;
        settlementRepository.save(BookingSettlement.builder()
                .bookingId(booking.getId()).kind(kind)
                .paidAmount(paid).refundPercent(refund.percent()).refundAmount(refund.amount())
                .reason(refund.reason()).createdAt(LocalDateTime.now()).build());
        if (refund.percent() >= 100 && deposit != null) {
            deposit.setPaymentStatus(Payment.PaymentStatus.REFUNDED);
            if (deposit.getTransactionRef() == null || deposit.getTransactionRef().isBlank()) {
                deposit.setTransactionRef(refPrefix + booking.getId() + "-" + System.currentTimeMillis());
            }
            paymentRepository.save(deposit);
        }
        log.info("Booking #{} {}: paid={}, refund {}% = {} ({})", booking.getId(), kind, paid,
                refund.percent(), refund.amount(), refund.reason());
    }

    private Payment paidDeposit(Booking booking) {
        return paymentRepository.findByBookingIdAndPaymentType(booking.getId().intValue(), Payment.PaymentType.DEPOSIT)
                .filter(p -> p.getPaymentStatus() == Payment.PaymentStatus.PAID)
                .orElse(null);
    }

    private static Long buildingIdOf(ParkingSlot slot) {
        if (slot == null || slot.getZone() == null || slot.getZone().getFloor() == null
                || slot.getZone().getFloor().getBuilding() == null) {
            return null;
        }
        return slot.getZone().getFloor().getBuilding().getId();
    }
}
