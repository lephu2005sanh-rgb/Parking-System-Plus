package com.swp391.parking.pricing;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static com.swp391.parking.pricing.PricingRuleKey.*;

/**
 * Áp các quy tắc giá lên phí gốc (phí gốc vẫn do FeeCalculatorUtil tính từ bảng giá). Hàm thuần, không đụng DB,
 * nên mô phỏng và kiểm thử được độc lập.
 *
 * Thứ tự: phí gốc → phụ thu lễ → giảm thấp điểm → giảm gửi lâu → phí tối thiểu → trần theo ngày → trả trước.
 */
public final class PricingEngine {

    private PricingEngine() {}

    /** Giá theo giờ tại một thời điểm (theo bảng giá của toà nhà/loại xe). */
    @FunctionalInterface
    public interface RateAt {
        BigDecimal at(LocalDateTime time);
    }

    public record Line(String label, BigDecimal amount) {}

    public record Adjusted(BigDecimal fee, List<Line> lines) {}

    /** Kết quả tính phí khi ra của lượt gửi có đặt trước. */
    public record BookedExit(BigDecimal base, BigDecimal earlyFee, BigDecimal overstayFee, BigDecimal capReduction,
                             BigDecimal prepaid, BigDecimal earlyExitRefund, BigDecimal total, List<Line> lines) {
        /** Phần phát sinh ngoài khung đã đặt (đến sớm + quá giờ, đã trừ trần). */
        public BigDecimal extras() {
            return earlyFee.add(overstayFee).subtract(capReduction).max(BigDecimal.ZERO);
        }
    }

    public record Refund(int percent, BigDecimal amount, String reason) {}

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    // ── Trả trước ────────────────────────────────────────────────────────────

    /** Số tiền phải trả khi đặt. Gói ngày/tuần/tháng luôn trả trọn; theo giờ theo quy tắc PREPAY. */
    public static BigDecimal prepay(RuleSet rules, String bookingType, BigDecimal bookedFee, BigDecimal legacyDeposit) {
        BigDecimal fee = nz(bookedFee);
        if (bookingType != null && !"HOURLY".equalsIgnoreCase(bookingType)) return vnd(fee);
        if (!rules.on(PREPAY)) return vnd(nz(legacyDeposit));
        return vnd(percentOf(fee, clampPercent(rules.num(PREPAY, "percent"))));
    }

    // ── Điều chỉnh phí của một khoảng gửi ────────────────────────────────────

    public static Adjusted adjust(RuleSet rules, BigDecimal raw, LocalDateTime from, LocalDateTime to,
                                  BigDecimal dailyRate) {
        BigDecimal base = nz(raw);
        List<Line> lines = new ArrayList<>();
        if (base.signum() <= 0 || from == null || to == null) return new Adjusted(vnd(base), lines);
        BigDecimal fee = base;

        if (rules.on(HOLIDAY_SURCHARGE) && rules.isHoliday(from.toLocalDate())) {
            BigDecimal add = vnd(percentOf(base, clampPercent(rules.num(HOLIDAY_SURCHARGE, "percent"))));
            fee = fee.add(add);
            lines.add(new Line("Phụ thu ngày lễ", add));
        }
        if (rules.on(OFFPEAK_DISCOUNT) && inHourRange(from.getHour(),
                (int) rules.whole(OFFPEAK_DISCOUNT, "startHour"), (int) rules.whole(OFFPEAK_DISCOUNT, "endHour"))) {
            BigDecimal off = vnd(percentOf(base, clampPercent(rules.num(OFFPEAK_DISCOUNT, "percent"))));
            fee = fee.subtract(off);
            lines.add(new Line("Giảm giờ thấp điểm", off.negate()));
        }
        if (rules.on(LONGSTAY_DISCOUNT)
                && minutes(from, to) >= rules.whole(LONGSTAY_DISCOUNT, "minHours") * 60) {
            BigDecimal off = vnd(percentOf(base, clampPercent(rules.num(LONGSTAY_DISCOUNT, "percent"))));
            fee = fee.subtract(off);
            lines.add(new Line("Giảm gửi lâu", off.negate()));
        }
        fee = fee.max(BigDecimal.ZERO);
        if (rules.on(MIN_CHARGE)) {
            BigDecimal min = vnd(rules.num(MIN_CHARGE, "amount"));
            if (fee.compareTo(min) < 0) {
                lines.add(new Line("Phí tối thiểu", min.subtract(fee)));
                fee = min;
            }
        }
        BigDecimal cap = dailyCap(rules, dailyRate, from, to);
        if (cap != null && fee.compareTo(cap) > 0) {
            lines.add(new Line("Trần phí theo ngày", cap.subtract(fee)));
            fee = cap;
        }
        return new Adjusted(vnd(fee), lines);
    }

    /** Trần = giá gói ngày × số ngày bắt đầu (24h). null khi quy tắc tắt hoặc toà nhà không có gói ngày. */
    public static BigDecimal dailyCap(RuleSet rules, BigDecimal dailyRate, LocalDateTime from, LocalDateTime to) {
        if (!rules.on(DAILY_CAP) || dailyRate == null || dailyRate.signum() <= 0 || from == null || to == null) {
            return null;
        }
        long days = Math.max(1, (long) Math.ceil(minutes(from, to) / 1440.0));
        return vnd(dailyRate.multiply(BigDecimal.valueOf(days)));
    }

    // ── Khi ra: lượt có đặt trước ────────────────────────────────────────────

    /**
     * Phí khi ra của lượt có đặt trước: phí khung đã đặt (đã trả trước bao nhiêu thì trừ) + đến sớm + quá giờ,
     * giới hạn bởi trần theo ngày. Ra sớm có thể được hoàn một phần (ghi nhận riêng, không làm âm hoá đơn).
     */
    public static BookedExit bookedExit(RuleSet rules, LocalDateTime start, LocalDateTime end,
                                        LocalDateTime entry, LocalDateTime exit,
                                        BigDecimal bookedFee, BigDecimal prepaid, RateAt rate,
                                        long billingBlockMinutes, BigDecimal dailyRate) {
        BigDecimal base = vnd(nz(bookedFee));
        BigDecimal paid = vnd(nz(prepaid));
        List<Line> lines = new ArrayList<>();
        lines.add(new Line("Phí khung giờ đã đặt", base));

        BigDecimal early = BigDecimal.ZERO;
        if (entry != null && start != null) {
            LocalDateTime freeFrom = rules.on(EARLY_ARRIVAL)
                    ? start.minusMinutes(rules.whole(EARLY_ARRIVAL, "freeMinutes")) : start;
            if (entry.isBefore(freeFrom)) {
                early = blockFee(entry, freeFrom, billingBlockMinutes, rate.at(entry), BigDecimal.ONE);
                lines.add(new Line("Đến sớm " + minutes(entry, start) + " phút", early));
            }
        }

        BigDecimal over = BigDecimal.ZERO;
        if (exit != null && end != null && exit.isAfter(end)) {
            boolean ruleOn = rules.on(OVERSTAY);
            LocalDateTime chargeFrom = ruleOn ? end.plusMinutes(rules.whole(OVERSTAY, "freeMinutes")) : end;
            long block = ruleOn ? Math.max(1, rules.whole(OVERSTAY, "blockMinutes")) : billingBlockMinutes;
            BigDecimal multiplier = ruleOn ? rules.num(OVERSTAY, "multiplier") : BigDecimal.ONE;
            if (multiplier.signum() <= 0) multiplier = BigDecimal.ONE;
            if (exit.isAfter(chargeFrom)) {
                over = blockFee(chargeFrom, exit, block, rate.at(end), multiplier);
                lines.add(new Line("Quá giờ " + minutes(end, exit) + " phút"
                        + (multiplier.compareTo(BigDecimal.ONE) != 0 ? " (×" + multiplier.stripTrailingZeros().toPlainString() + ")" : ""),
                        over));
            }
        }

        BigDecimal capReduction = BigDecimal.ZERO;
        LocalDateTime from = earliest(entry, start);
        LocalDateTime to = latest(exit, end);
        BigDecimal cap = dailyCap(rules, dailyRate, from, to);
        BigDecimal gross = base.add(early).add(over);
        if (cap != null && gross.compareTo(cap) > 0) {
            capReduction = gross.subtract(cap.max(base));
            if (capReduction.signum() > 0) lines.add(new Line("Trần phí theo ngày", capReduction.negate()));
            else capReduction = BigDecimal.ZERO;
        }

        BigDecimal refund = BigDecimal.ZERO;
        if (rules.on(EARLY_EXIT_REFUND) && exit != null && start != null && end != null
                && exit.isBefore(end) && base.signum() > 0) {
            long window = minutes(start, end);
            long unused = minutes(latest(exit, start), end);
            if (window > 0 && unused > 0) {
                refund = vnd(base.multiply(BigDecimal.valueOf(unused))
                        .divide(BigDecimal.valueOf(window), 4, RoundingMode.HALF_UP)
                        .multiply(clampPercent(rules.num(EARLY_EXIT_REFUND, "percent")))
                        .divide(HUNDRED, 4, RoundingMode.HALF_UP));
                refund = refund.min(paid);
            }
        }

        if (paid.signum() > 0) lines.add(new Line("Đã trả trước", paid.negate()));
        BigDecimal total = gross.subtract(capReduction).subtract(paid).max(BigDecimal.ZERO);
        return new BookedExit(base, early, over, capReduction, paid, refund, vnd(total), lines);
    }

    // ── Huỷ / không đến ──────────────────────────────────────────────────────

    public static Refund cancelRefund(RuleSet rules, BigDecimal paid, LocalDateTime paidAt, LocalDateTime now,
                                      LocalDateTime start, long legacyWindowMinutes) {
        BigDecimal amount = nz(paid);
        if (amount.signum() <= 0) return new Refund(0, BigDecimal.ZERO, "Chưa thanh toán");
        if (!rules.on(CANCEL_REFUND)) {
            boolean inWindow = paidAt != null && !paidAt.plusMinutes(legacyWindowMinutes).isBefore(now);
            return inWindow ? refund(amount, 100, "Huỷ trong " + legacyWindowMinutes + " phút sau khi thanh toán")
                    : refund(amount, 0, "Quá " + legacyWindowMinutes + " phút sau khi thanh toán");
        }
        long coolOff = rules.whole(CANCEL_REFUND, "coolingOffMinutes");
        if (paidAt != null && !paidAt.plusMinutes(coolOff).isBefore(now)) {
            return refund(amount, 100, "Huỷ trong " + coolOff + " phút sau khi thanh toán");
        }
        long before = start == null ? 0 : Duration.between(now, start).toMinutes();
        long full = rules.whole(CANCEL_REFUND, "fullRefundMinutesBefore");
        long partial = rules.whole(CANCEL_REFUND, "partialRefundMinutesBefore");
        if (before >= full) return refund(amount, 100, "Huỷ trước giờ bắt đầu từ " + full + " phút");
        if (before >= partial) {
            int pct = clampPercent(rules.num(CANCEL_REFUND, "partialPercent")).intValue();
            return refund(amount, pct, "Huỷ trước giờ bắt đầu " + partial + "–" + full + " phút");
        }
        return refund(amount, 0, "Huỷ sát giờ (dưới " + partial + " phút)");
    }

    public static Refund noShowRefund(RuleSet rules, BigDecimal paid) {
        BigDecimal amount = nz(paid);
        if (amount.signum() <= 0) return new Refund(0, BigDecimal.ZERO, "Chưa thanh toán");
        if (!rules.on(NO_SHOW)) return refund(amount, 0, "Không đến");
        int keep = clampPercent(rules.num(NO_SHOW, "keepPercent")).intValue();
        return refund(amount, 100 - keep, "Không đến, giữ lại " + keep + "%");
    }

    // ── Mô tả cho khách ──────────────────────────────────────────────────────

    /** Các quy tắc đang bật, viết thành câu ngắn để hiện ở màn đặt chỗ. */
    public static List<String> customerSummary(RuleSet rules, String bookingType) {
        List<String> out = new ArrayList<>();
        boolean hourly = bookingType == null || "HOURLY".equalsIgnoreCase(bookingType);
        if (!hourly) out.add("Gói trả trọn khi đặt.");
        else if (rules.on(PREPAY)) {
            int pct = clampPercent(rules.num(PREPAY, "percent")).intValue();
            out.add(pct >= 100 ? "Trả trước toàn bộ phí khung giờ đã đặt."
                    : "Trả trước " + pct + "% phí khung giờ đã đặt, phần còn lại trả khi ra.");
        } else out.add("Trả cọc khi đặt, được trừ vào phí khi ra.");
        if (rules.on(EARLY_ARRIVAL)) {
            out.add("Đến sớm tối đa " + rules.whole(EARLY_ARRIVAL, "freeMinutes") + " phút không tính thêm.");
        }
        if (rules.on(OVERSTAY)) {
            BigDecimal m = rules.num(OVERSTAY, "multiplier");
            out.add("Ra trễ quá " + rules.whole(OVERSTAY, "freeMinutes") + " phút tính thêm theo block "
                    + rules.whole(OVERSTAY, "blockMinutes") + " phút"
                    + (m.compareTo(BigDecimal.ONE) > 0 ? ", giá ×" + m.stripTrailingZeros().toPlainString() : "") + ".");
        }
        if (rules.on(CANCEL_REFUND)) {
            out.add("Huỷ trong " + rules.whole(CANCEL_REFUND, "coolingOffMinutes")
                    + " phút sau khi trả hoặc trước giờ bắt đầu " + rules.whole(CANCEL_REFUND, "fullRefundMinutesBefore")
                    + " phút: hoàn 100%; trước " + rules.whole(CANCEL_REFUND, "partialRefundMinutesBefore")
                    + " phút: hoàn " + clampPercent(rules.num(CANCEL_REFUND, "partialPercent")).intValue() + "%.");
        }
        if (rules.on(NO_SHOW)) {
            int keep = clampPercent(rules.num(NO_SHOW, "keepPercent")).intValue();
            out.add(keep >= 100 ? "Không đến: không hoàn tiền." : "Không đến: hoàn " + (100 - keep) + "%.");
        }
        if (rules.on(EARLY_EXIT_REFUND)) {
            out.add("Ra sớm: hoàn " + clampPercent(rules.num(EARLY_EXIT_REFUND, "percent")).intValue()
                    + "% phần thời gian chưa dùng.");
        }
        if (rules.on(DAILY_CAP)) out.add("Phí không vượt giá gói ngày cho mỗi 24 giờ.");
        if (rules.on(MIN_CHARGE)) out.add("Phí tối thiểu mỗi lượt: " + money(rules.num(MIN_CHARGE, "amount")) + ".");
        if (rules.on(HOLIDAY_SURCHARGE)) {
            out.add("Ngày lễ phụ thu " + clampPercent(rules.num(HOLIDAY_SURCHARGE, "percent")).intValue() + "%.");
        }
        if (rules.on(OFFPEAK_DISCOUNT)) {
            out.add("Bắt đầu từ " + rules.whole(OFFPEAK_DISCOUNT, "startHour") + "h đến "
                    + rules.whole(OFFPEAK_DISCOUNT, "endHour") + "h giảm "
                    + clampPercent(rules.num(OFFPEAK_DISCOUNT, "percent")).intValue() + "%.");
        }
        if (rules.on(LONGSTAY_DISCOUNT)) {
            out.add("Gửi từ " + rules.whole(LONGSTAY_DISCOUNT, "minHours") + " giờ giảm "
                    + clampPercent(rules.num(LONGSTAY_DISCOUNT, "percent")).intValue() + "%.");
        }
        return out;
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    static BigDecimal blockFee(LocalDateTime from, LocalDateTime to, long blockMinutes,
                               BigDecimal hourlyRate, BigDecimal multiplier) {
        if (from == null || to == null || !to.isAfter(from) || hourlyRate == null) return BigDecimal.ZERO;
        long block = Math.max(1, blockMinutes);
        long blocks = (long) Math.ceil(Duration.between(from, to).getSeconds() / (double) (block * 60));
        return vnd(hourlyRate.multiply(BigDecimal.valueOf(block * blocks))
                .multiply(multiplier)
                .divide(BigDecimal.valueOf(60), 4, RoundingMode.HALF_UP));
    }

    private static Refund refund(BigDecimal paid, int percent, String reason) {
        return new Refund(percent, vnd(percentOf(paid, BigDecimal.valueOf(percent))), reason);
    }

    private static BigDecimal percentOf(BigDecimal amount, BigDecimal percent) {
        return amount.multiply(percent).divide(HUNDRED, 4, RoundingMode.HALF_UP);
    }

    private static BigDecimal clampPercent(BigDecimal p) {
        if (p == null || p.signum() < 0) return BigDecimal.ZERO;
        return p.min(HUNDRED);
    }

    static BigDecimal vnd(BigDecimal x) {
        return nz(x).setScale(0, RoundingMode.HALF_UP);
    }

    private static BigDecimal nz(BigDecimal x) {
        return x == null ? BigDecimal.ZERO : x;
    }

    private static long minutes(LocalDateTime a, LocalDateTime b) {
        return Math.max(0, Duration.between(a, b).toMinutes());
    }

    private static boolean inHourRange(int hour, int start, int end) {
        if (start == end) return true;
        if (start < end) return hour >= start && hour < end;
        return hour >= start || hour < end;
    }

    private static LocalDateTime earliest(LocalDateTime a, LocalDateTime b) {
        if (a == null) return b;
        if (b == null) return a;
        return a.isBefore(b) ? a : b;
    }

    private static LocalDateTime latest(LocalDateTime a, LocalDateTime b) {
        if (a == null) return b;
        if (b == null) return a;
        return a.isAfter(b) ? a : b;
    }

    private static String money(BigDecimal v) {
        return NumberFormat.getInstance(new Locale("vi", "VN")).format(vnd(v)) + "đ";
    }
}
