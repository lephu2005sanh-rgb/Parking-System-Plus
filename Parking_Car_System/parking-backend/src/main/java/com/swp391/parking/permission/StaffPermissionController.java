package com.swp391.parking.permission;

import com.swp391.parking.dto.response.ApiResponse;
import com.swp391.parking.entity.User;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/staff-permissions")
@RequiredArgsConstructor
@Tag(name = "Staff permissions", description = "Quyền phụ bật/tắt cho từng nhân viên (role vẫn cố định)")
public class StaffPermissionController {

    private final StaffPermissionService service;
    private final UserRepository userRepository;

    @GetMapping("/me")
    @Operation(summary = "Quyền hiệu lực của tài khoản đang đăng nhập")
    @PreAuthorize("hasAnyRole('STAFF','MANAGER','ADMIN')")
    public ResponseEntity<ApiResponse<Map<StaffPermission, Boolean>>> mine(Authentication auth) {
        return ResponseEntity.ok(ApiResponse.success(service.effective(currentUser(auth))));
    }

    @GetMapping("/{userId}")
    @Operation(summary = "Quyền phụ của một nhân viên (manager: nhân viên bãi mình; admin: mọi nhân viên)")
    @PreAuthorize("hasAnyRole('MANAGER','ADMIN')")
    public ResponseEntity<ApiResponse<Map<StaffPermission, Boolean>>> get(@PathVariable Integer userId, Authentication auth) {
        return ResponseEntity.ok(ApiResponse.success(service.getFor(currentUser(auth), userId)));
    }

    @PutMapping("/{userId}")
    @Operation(summary = "Bật / tắt quyền phụ của nhân viên", description = "Body: {\"REFUND\": false, ...}; khoá nào không gửi thì giữ nguyên.")
    @PreAuthorize("hasAnyRole('MANAGER','ADMIN')")
    public ResponseEntity<ApiResponse<Map<StaffPermission, Boolean>>> update(
            @PathVariable Integer userId, @RequestBody Map<StaffPermission, Boolean> body, Authentication auth) {
        return ResponseEntity.ok(ApiResponse.success("Đã cập nhật quyền nhân viên", service.update(currentUser(auth), userId, body)));
    }

    private User currentUser(Authentication auth) {
        return userRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "Không tìm thấy user hiện tại"));
    }
}
