package com.swp391.parking.pricing;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PricingEngineTest {

    private static final BigDecimal RATE = new BigDecimal("15000");
    private static final LocalDateTime START = LocalDateTime.of(2026, 12, 15, 8, 0);
    private static final LocalDateTime END = START.plusHours(2);
    private static final PricingEngine.RateAt FLAT_RATE = t -> RATE;

    private static BigDecimal vnd(long v) {
        return BigDecimal.valueOf(v);
    }

    private static PricingEngine.BookedExit exit(RuleSet rules, LocalDateTime entry, LocalDateTime out) {
        return PricingEngine.bookedExit(rules, START, END, entry, out, vnd(30000), vnd(30000), FLAT_RATE, 30, null);
    }

    @Test
    void prepayDefaultsToFullBookedFeeAndFallsBackToLegacyDepositWhenOff() {
        RuleSet rules = RuleSet.defaults();
        assertThat(PricingEngine.prepay(rules, "HOURLY", vnd(30000), vnd(10000))).isEqualByComparingTo("30000");
        assertThat(PricingEngine.prepay(rules.with(PricingRuleKey.PREPAY, true, Map.of("percent", 50)),
                "HOURLY", vnd(30000), vnd(10000))).isEqualByComparingTo("15000");
        assertThat(PricingEngine.prepay(rules.with(PricingRuleKey.PREPAY, false, null),
                "HOURLY", vnd(30000), vnd(10000))).isEqualByComparingTo("10000");
        // Gói luôn trả trọn dù quy tắc tắt
        assertThat(PricingEngine.prepay(rules.with(PricingRuleKey.PREPAY, false, null),
                "DAILY", vnd(120000), vnd(10000))).isEqualByComparingTo("120000");
    }

    @Test
    void overstayExampleFromProposal() {
        // Đặt 2h, đã trả 30k, ra trễ 50 phút: miễn 15', còn 35' = 2 block 30' = 1h × 15k × 1.2 = 18k
        PricingEngine.BookedExit r = exit(RuleSet.defaults(), START, END.plusMinutes(50));
        assertThat(r.overstayFee()).isEqualByComparingTo("18000");
        assertThat(r.total()).isEqualByComparingTo("18000");
        assertThat(r.base().add(r.extras())).isEqualByComparingTo("48000");
    }

    @Test
    void withinFreeWindowsNothingMoreToPay() {
        PricingEngine.BookedExit r = exit(RuleSet.defaults(), START.minusMinutes(15), END.plusMinutes(15));
        assertThat(r.earlyFee()).isZero();
        assertThat(r.overstayFee()).isZero();
        assertThat(r.total()).isZero();
    }

    @Test
    void earlyArrivalBeyondFreeMinutesIsBilledAtNormalRate() {
        // Vào sớm 50': miễn 15', 35' còn lại = 2 block 30' = 15k
        PricingEngine.BookedExit r = exit(RuleSet.defaults(), START.minusMinutes(50), END);
        assertThat(r.earlyFee()).isEqualByComparingTo("15000");
        assertThat(r.total()).isEqualByComparingTo("15000");
    }

    @Test
    void overstayOffBillsFromEndWithoutMultiplier() {
        RuleSet rules = RuleSet.defaults().with(PricingRuleKey.OVERSTAY, false, null);
        PricingEngine.BookedExit r = exit(rules, START, END.plusMinutes(50));
        assertThat(r.overstayFee()).isEqualByComparingTo("15000"); // 2 block × 7.5k
    }

    @Test
    void dailyCapLimitsExtrasButNeverGoesBelowBookedFee() {
        PricingEngine.BookedExit r = PricingEngine.bookedExit(RuleSet.defaults(), START, END, START,
                END.plusHours(10), vnd(30000), vnd(30000), FLAT_RATE, 30, vnd(100000));
        assertThat(r.base().add(r.extras())).isEqualByComparingTo("100000");
        assertThat(r.total()).isEqualByComparingTo("70000");
    }

    @Test
    void earlyExitRefundOnlyWhenEnabled() {
        assertThat(exit(RuleSet.defaults(), START, START.plusHours(1)).earlyExitRefund()).isZero();
        RuleSet on = RuleSet.defaults().with(PricingRuleKey.EARLY_EXIT_REFUND, true, Map.of("percent", 50));
        // Bỏ 1h trong 2h → 50% của 30k × 50% = 7.5k
        assertThat(exit(on, START, START.plusHours(1)).earlyExitRefund()).isEqualByComparingTo("7500");
    }

    @Test
    void partialPrepayLeavesRemainderToPayAtExit() {
        PricingEngine.BookedExit r = PricingEngine.bookedExit(RuleSet.defaults(), START, END, START, END,
                vnd(30000), vnd(15000), FLAT_RATE, 30, null);
        assertThat(r.total()).isEqualByComparingTo("15000");
    }

    @Test
    void adjustAppliesSurchargeDiscountsMinimumAndCapInOrder() {
        RuleSet rules = RuleSet.defaults()
                .with(PricingRuleKey.HOLIDAY_SURCHARGE, true, Map.of("percent", 20, "dates", List.of("12-15")))
                .with(PricingRuleKey.LONGSTAY_DISCOUNT, true, Map.of("minHours", 2, "percent", 10));
        PricingEngine.Adjusted a = PricingEngine.adjust(rules, vnd(30000), START, END, null);
        assertThat(a.fee()).isEqualByComparingTo("33000"); // +6k lễ, −3k gửi lâu
        assertThat(a.lines()).hasSize(2);

        RuleSet min = RuleSet.defaults().with(PricingRuleKey.MIN_CHARGE, true, Map.of("amount", 10000));
        assertThat(PricingEngine.adjust(min, vnd(7500), START, START.plusMinutes(40), null).fee())
                .isEqualByComparingTo("10000");
        // Lượt miễn phí (trong thời gian ân hạn) không bị áp phí tối thiểu
        assertThat(PricingEngine.adjust(min, BigDecimal.ZERO, START, START.plusMinutes(5), null).fee()).isZero();

        assertThat(PricingEngine.adjust(RuleSet.defaults(), vnd(300000), START, START.plusHours(20), vnd(120000)).fee())
                .isEqualByComparingTo("120000");
        assertThat(PricingEngine.adjust(RuleSet.defaults(), vnd(300000), START, START.plusHours(30), vnd(120000)).fee())
                .isEqualByComparingTo("240000");
    }

    @Test
    void offPeakWindowWrapsMidnight() {
        RuleSet rules = RuleSet.defaults().with(PricingRuleKey.OFFPEAK_DISCOUNT, true,
                Map.of("percent", 20, "startHour", 22, "endHour", 6));
        LocalDateTime night = START.withHour(23);
        assertThat(PricingEngine.adjust(rules, vnd(20000), night, night.plusHours(1), null).fee())
                .isEqualByComparingTo("16000");
        assertThat(PricingEngine.adjust(rules, vnd(20000), START, START.plusHours(1), null).fee())
                .isEqualByComparingTo("20000");
    }

    @Test
    void cancelRefundTiers() {
        RuleSet rules = RuleSet.defaults();
        LocalDateTime paidAt = START.minusHours(3);
        // Trong 10' sau khi trả
        assertThat(PricingEngine.cancelRefund(rules, vnd(30000), paidAt, paidAt.plusMinutes(5), START, 10).percent())
                .isEqualTo(100);
        // ≥ 60' trước giờ bắt đầu
        assertThat(PricingEngine.cancelRefund(rules, vnd(30000), paidAt, START.minusMinutes(60), START, 10).amount())
                .isEqualByComparingTo("30000");
        // 15–60'
        PricingEngine.Refund mid = PricingEngine.cancelRefund(rules, vnd(30000), paidAt, START.minusMinutes(30), START, 10);
        assertThat(mid.percent()).isEqualTo(50);
        assertThat(mid.amount()).isEqualByComparingTo("15000");
        // < 15'
        assertThat(PricingEngine.cancelRefund(rules, vnd(30000), paidAt, START.minusMinutes(5), START, 10).amount())
                .isZero();
        // Tắt quy tắc → kiểu cũ: chỉ hoàn trong cửa sổ 10'
        RuleSet off = rules.with(PricingRuleKey.CANCEL_REFUND, false, null);
        assertThat(PricingEngine.cancelRefund(off, vnd(30000), paidAt, START.minusHours(2), START, 10).percent())
                .isZero();
    }

    @Test
    void noShowKeepsConfiguredShare() {
        assertThat(PricingEngine.noShowRefund(RuleSet.defaults(), vnd(30000)).amount()).isZero();
        RuleSet keep70 = RuleSet.defaults().with(PricingRuleKey.NO_SHOW, true, Map.of("keepPercent", 70));
        assertThat(PricingEngine.noShowRefund(keep70, vnd(30000)).amount()).isEqualByComparingTo("9000");
    }

    @Test
    void ruleSetRoundTripsThroughMapAndKeepsDefaultsForMissingParams() {
        RuleSet custom = RuleSet.defaults().with(PricingRuleKey.OVERSTAY, true, Map.of("multiplier", 1.5));
        RuleSet back = RuleSet.fromMap(custom.toMap());
        assertThat(back.num(PricingRuleKey.OVERSTAY, "multiplier")).isEqualByComparingTo("1.5");
        assertThat(back.whole(PricingRuleKey.OVERSTAY, "freeMinutes")).isEqualTo(15);
        assertThat(back.on(PricingRuleKey.MIN_CHARGE)).isFalse();
    }

    @Test
    void validationRejectsBadParams() {
        assertThatThrownBy(() -> PricingRuleService.validate(PricingRuleKey.PREPAY, Map.of("percent", 150)))
                .hasMessageContaining("0–100");
        assertThatThrownBy(() -> PricingRuleService.validate(PricingRuleKey.PREPAY, Map.of("foo", 1)))
                .hasMessageContaining("foo");
        assertThatThrownBy(() -> PricingRuleService.validate(PricingRuleKey.CANCEL_REFUND,
                Map.of("partialRefundMinutesBefore", 120))).hasMessageContaining("Mốc");
        assertThatThrownBy(() -> PricingRuleService.validate(PricingRuleKey.HOLIDAY_SURCHARGE,
                Map.of("dates", List.of("30/4")))).hasMessageContaining("yyyy-MM-dd");
        assertThat(PricingRuleService.validate(PricingRuleKey.OVERSTAY, Map.of("multiplier", "1.5")))
                .containsEntry("multiplier", 1.5);
    }

    @Test
    void legacyRuleSetReproducesPreRuleBehaviour() {
        RuleSet legacy = RuleSet.legacy();
        assertThat(PricingEngine.prepay(legacy, "HOURLY", vnd(30000), BigDecimal.ZERO)).isZero();
        assertThat(PricingEngine.adjust(legacy, vnd(300000), START, START.plusHours(20), vnd(100000)).fee())
                .isEqualByComparingTo("300000");
        assertThat(PricingEngine.noShowRefund(legacy, vnd(10000)).amount()).isZero();
        assertThat(PricingEngine.cancelRefund(legacy, vnd(10000), START.minusHours(3), START.minusHours(1), START, 10)
                .amount()).isZero();
    }

    @Test
    void rulesApplyOnlyToCars() {
        var car = new com.swp391.parking.entity.VehicleType();
        car.setName("CAR");
        var moto = new com.swp391.parking.entity.VehicleType();
        moto.setName("MOTORBIKE");
        assertThat(BookingPricingService.rulesApplyTo(car)).isTrue();
        assertThat(BookingPricingService.rulesApplyTo(moto)).isFalse();
        assertThat(BookingPricingService.rulesApplyTo(null)).isFalse();
    }
}
