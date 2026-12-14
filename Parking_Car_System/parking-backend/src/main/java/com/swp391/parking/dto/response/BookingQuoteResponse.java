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

    /** Số tiền phải trả ngay để nhận QR (cọc với HOURLY, trọn gói với DAILY/WEEKLY/MONTHLY). */
    private BigDecimal payNow;
    /** true = payNow là phí trọn gói (không tính thêm khi ra, trừ khi quá hạn). */
    private Boolean prepaid;
    /** Giá theo giờ tại thời điểm bắt đầu (HOURLY), null với gói. */
    private BigDecimal hourlyRate;
    /** Phí ước tính cho cả khoảng bắt đầu → kết thúc. */
    private BigDecimal estimatedFee;

    /** Các hình thức đặt bãi này có bảng giá cho loại xe này (để client chỉ hiện lựa chọn hợp lệ). */
    private List<String> availableTypes;
    /** Sớm nhất được phép bắt đầu (now + thời gian đặt trước tối thiểu). */
    private LocalDateTime earliestStart;
}
