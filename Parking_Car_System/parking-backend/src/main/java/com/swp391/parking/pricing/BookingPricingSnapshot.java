package com.swp391.parking.pricing;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Chụp lại quy tắc + báo giá lúc khách đặt. Khi ra/huỷ/không đến luôn tính theo bản chụp này,
 * nên admin đổi quy tắc sau đó không ảnh hưởng tới booking đã đặt.
 */
@Entity
@Table(name = "booking_pricing_snapshot")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BookingPricingSnapshot {

    @Id
    @Column(name = "booking_id")
    private Long bookingId;

    /** PREPAY (trả trước theo quy tắc), DEPOSIT (cọc kiểu cũ), FLAT (gói trả trọn). */
    @Column(name = "prepay_mode", nullable = false, length = 20)
    private String prepayMode;

    @Column(name = "booked_fee", precision = 12, scale = 2)
    private BigDecimal bookedFee;

    @Column(name = "prepaid_amount", precision = 12, scale = 2)
    private BigDecimal prepaidAmount;

    @Column(name = "hourly_rate", precision = 12, scale = 2)
    private BigDecimal hourlyRate;

    @Column(name = "rules_json", columnDefinition = "TEXT")
    private String rulesJson;

    @Column(name = "created_at")
    private LocalDateTime createdAt;
}
