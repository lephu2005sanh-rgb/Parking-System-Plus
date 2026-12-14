package com.swp391.parking.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Set;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuthResponse {
    private String token;
    private boolean requiresOtp;
    private String otpPurpose;
    private Integer userId;
    private String username;
    private String fullName;
    private String email;
    private Set<String> roles;   // ["ROLE_DRIVER"] hoặc ["ROLE_STAFF"]
    private Integer assignedBuildingId;
    private String assignedBuildingName;
    /** Chỉ có ở môi trường dev chưa cấu hình SMTP (app.dev.expose-otp=true): mã OTP để test đăng ký. */
    private String devOtp;
}
