package com.swp391.parking.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * Báo giá trước khi giữ chỗ (luồng đặt chỗ trên mô hình 3D, dùng chung cho web và app).
 * Chỉ vehicleId + slotId là bắt buộc; các trường còn lại để trống thì server tự chọn mặc định.
 */
@Data
public class BookingQuoteRequest {
    @NotNull(message = "vehicleId không được để trống")
    private Long vehicleId;

    @NotNull(message = "slotId không được để trống")
    private Long slotId;

    /** Trống → sớm nhất có thể (thời gian đặt trước tối thiểu + 5 phút, làm tròn 5 phút). */
    private LocalDateTime bookingStartTime;

    /** Chỉ dùng cho HOURLY; trống → bắt đầu + 2 giờ (như khi tạo booking). */
    private LocalDateTime bookingEndTime;

    /** HOURLY | DAILY | WEEKLY | MONTHLY; trống → HOURLY nếu bãi có, không thì gói đầu tiên bãi có. */
    private String bookingType;

    /** Số ngày/tuần/tháng cho gói; trống → 1. */
    private Integer durationUnits;
}
