package com.swp391.parking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Cài đặt thông báo của khách (mục Tài khoản → Thông báo). Bảng riêng, không thêm cột vào users:
 * máy chưa có bảng thì mọi thứ vẫn chạy theo mặc định (xem NotificationSettingService).
 */
@Entity
@Table(name = "user_notification_settings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NotificationSetting {

    public static final int DEFAULT_REMINDER_MINUTES = 30;

    @Id
    @Column(name = "user_id")
    private Integer userId;

    /** Email xác nhận đặt chỗ kèm mã QR. */
    @Builder.Default
    @Column(name = "email_booking", nullable = false)
    private boolean emailBooking = true;

    /** Email biên lai khi trả phí gửi xe. */
    @Builder.Default
    @Column(name = "email_receipt", nullable = false)
    private boolean emailReceipt = true;

    /** Gửi email xác nhận dưới dạng lời mời lịch để Gmail/Outlook tự thêm vào lịch. */
    @Builder.Default
    @Column(name = "calendar_invite", nullable = false)
    private boolean calendarInvite = true;

    /** Lịch nhắc trước bao nhiêu phút; 0 = không nhắc. */
    @Builder.Default
    @Column(name = "reminder_minutes", nullable = false)
    private int reminderMinutes = DEFAULT_REMINDER_MINUTES;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    public static NotificationSetting defaults(Integer userId) {
        return NotificationSetting.builder().userId(userId).build();
    }
}
