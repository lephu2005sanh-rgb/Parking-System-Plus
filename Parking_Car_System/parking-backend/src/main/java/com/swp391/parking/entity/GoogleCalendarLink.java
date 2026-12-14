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
 * Khách đã cho ParkSmart ghi vào Google Calendar của mình. Refresh token lưu dạng mã hoá (AES-GCM),
 * ngắt kết nối thì xoá dòng và thu hồi quyền phía Google.
 */
@Entity
@Table(name = "user_google_calendar")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GoogleCalendarLink {

    @Id
    @Column(name = "user_id")
    private Integer userId;

    /** Tài khoản Google đã kết nối (có thể khác email đăng nhập ParkSmart). */
    @Column(name = "google_email", length = 255)
    private String googleEmail;

    @Column(name = "refresh_token_enc", nullable = false, length = 2048)
    private String refreshTokenEnc;

    @Column(name = "connected_at", nullable = false)
    private LocalDateTime connectedAt;
}
