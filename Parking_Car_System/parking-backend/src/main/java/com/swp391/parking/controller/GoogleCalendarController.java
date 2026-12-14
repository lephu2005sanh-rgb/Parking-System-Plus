package com.swp391.parking.controller;

import com.swp391.parking.dto.response.ApiResponse;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.UserRepository;
import com.swp391.parking.service.GoogleCalendarService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Khách kết nối / ngắt kết nối Google Calendar để ParkSmart tự thêm lịch gửi xe sau khi thanh toán. */
@RestController
@RequestMapping("/api/v1/users/me/google-calendar")
@PreAuthorize("isAuthenticated()")
@RequiredArgsConstructor
public class GoogleCalendarController {

    private final GoogleCalendarService calendar;
    private final UserRepository users;

    @GetMapping
    public ResponseEntity<ApiResponse<GoogleCalendarService.Status>> status(Authentication auth) {
        return ResponseEntity.ok(ApiResponse.success(calendar.status(userId(auth))));
    }

    /** body: { "code": mã uỷ quyền lấy từ popup Google Identity Services }. */
    @PostMapping
    public ResponseEntity<ApiResponse<GoogleCalendarService.Status>> connect(
            Authentication auth, @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(ApiResponse.success("Đã kết nối Google Calendar",
                calendar.connect(userId(auth), body == null ? null : body.get("code"))));
    }

    @DeleteMapping
    public ResponseEntity<ApiResponse<GoogleCalendarService.Status>> disconnect(Authentication auth) {
        return ResponseEntity.ok(ApiResponse.success("Đã ngắt kết nối Google Calendar",
                calendar.disconnect(userId(auth))));
    }

    private Integer userId(Authentication auth) {
        return users.findByUsername(auth.getName())
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản"))
                .getUserId();
    }
}
