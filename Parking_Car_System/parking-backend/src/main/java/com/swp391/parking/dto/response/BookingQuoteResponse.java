package com.swp391.parking.dto.response;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Kết quả báo giá: đủ để client hiển thị và gửi lại nguyên tham số khi tạo booking. */
@Data @Builder
public class BookingQuoteResponse {
    private Long vehicleId;
    private String licensePlate;
    private Long slotId;
    private String slotCode;
    private String zoneName;
    private String buildingName;

    private String bookingType;
    private Integer durationUnits;
    private LocalDateTime bookingStartTime;
    private LocalDateTime bookingEndTime;

    /** Số tiền phải trả ngay để nhận QR (trả trước theo quy tắc, hoặc trọn gói với DAILY/WEEKLY/MONTHLY). */
    private BigDecimal payNow;
    /** true = payNow đã phủ hết phí khung đặt (chỉ tính thêm khi đến sớm/ra trễ). */
    private Boolean prepaid;
    /** Giá theo giờ tại thời điểm bắt đầu (HOURLY), null với gói. */
    private BigDecimal hourlyRate;
    /** Phí của khung đã đặt (đã áp quy tắc giá: giảm giá, phụ thu, tối thiểu, trần). */
    private BigDecimal estimatedFee;
    /** PREPAY (trả trước theo quy tắc), DEPOSIT (cọc kiểu cũ), FLAT (gói). */
    private String prepayMode;
    /** Quy tắc đang áp dụng, viết thành câu cho khách đọc. */
    private List<String> rules;
    /** Các điều chỉnh đã cộng/trừ vào phí gốc (phụ thu lễ, giảm giá...). */
    private List<Line> adjustments;

    @Data @Builder
    public static class Line {
        private String label;
        private BigDecimal amount;
    }

    /** Các hình thức đặt bãi này có bảng giá cho loại xe này (để client chỉ hiện lựa chọn hợp lệ). */
    private List<String> availableTypes;
    /** Sớm nhất được phép bắt đầu (now + thời gian đặt trước tối thiểu). */
    private LocalDateTime earliestStart;
}
