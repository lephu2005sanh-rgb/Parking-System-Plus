package com.swp391.parking.controller;

import com.swp391.parking.dto.request.SessionEntryRequest;
import com.swp391.parking.dto.request.SessionExitRequest;
import com.swp391.parking.dto.response.ApiResponse;
import com.swp391.parking.dto.response.SessionResponse;
import com.swp391.parking.entity.Role;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.UserRepository;
import com.swp391.parking.service.ParkingSessionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/sessions", "/api/v1/sessions"})
@RequiredArgsConstructor
@Tag(name = "Parking Session", description = "Check-in / Check-out")
@SecurityRequirement(name = "bearerAuth")
public class ParkingSessionController {

    private final ParkingSessionService sessionService;
    private final UserRepository userRepository;

    @PostMapping("/entry")
    @PreAuthorize("hasAnyRole('MANAGER','ADMIN') or hasAuthority('PERM_GATE_OPERATE')")
    @Operation(summary = "Xe vào cổng",
            description = "entryMode: BOOKING (truyền qrToken) | WALK_IN_AUTO | WALK_IN_MANUAL (truyền licensePlate + slotId)")
    public ResponseEntity<ApiResponse<SessionResponse>> entry(
            @Valid @RequestBody SessionEntryRequest request,
            Authentication authentication) {
        request.setStaffUserId(resolveStaffUserId(authentication));
        return ResponseEntity.ok(ApiResponse.success("Xe đã vào bãi",
                sessionService.processEntry(request)));
    }

    @PostMapping("/{id}/exit")
    @PreAuthorize("hasAnyRole('MANAGER','ADMIN') or hasAuthority('PERM_GATE_OPERATE')")
    @Operation(summary = "Xe ra cổng — chờ thanh toán",
            description = "Session → WAITING_PAYMENT va tao san parking fee pending de thu tien mat hoac VNPay.")
    public ResponseEntity<ApiResponse<SessionResponse>> exit(
            @PathVariable Long id,
            @Valid @RequestBody SessionExitRequest request,
            Authentication authentication) {
        request.setStaffUserId(resolveStaffUserId(authentication));
        return ResponseEntity.ok(ApiResponse.success("Xe đang chờ thanh toán",
                sessionService.processExit(id, request)));
    }

    private Long resolveStaffUserId(Authentication authentication) {
        return userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "User không tồn tại"))
                .getUserId().longValue();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('DRIVER','STAFF','MANAGER','ADMIN')")
    @Operation(summary = "Xem chi tiết session")
    public ResponseEntity<ApiResponse<SessionResponse>> getOne(
            @PathVariable Long id,
            Authentication authentication) {
        SessionResponse response = sessionService.getSession(id);
        if (authentication != null && hasRole(authentication, Role.RoleName.DRIVER)) {
            Long currentUserId = userRepository.findByUsername(authentication.getName())
                    .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "User không tồn tại"))
                    .getUserId().longValue();
            if (!currentUserId.equals(response.getUserId())) {
                throw new AppException(HttpStatus.NOT_FOUND, "Không tìm thấy session #" + id);
            }
        } else if (authentication != null && hasRole(authentication, Role.RoleName.STAFF)) {
            com.swp391.parking.entity.User staffUser = userRepository
                    .findByUsername(authentication.getName())
                    .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "User không tồn tại"));
            if (staffUser.getAssignedBuilding() != null
                    && staffUser.getAssignedBuilding().getId() != null
                    && response.getBuildingId() != null
                    && !staffUser.getAssignedBuilding().getId().equals(response.getBuildingId())) {
                throw new AppException(HttpStatus.NOT_FOUND, "Không tìm thấy session #" + id);
            }
        }
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping({"", "/"})
    @PreAuthorize("hasAnyRole('STAFF','MANAGER','ADMIN')")
    @Operation(summary = "Danh sach session cho staff")
    public ResponseEntity<ApiResponse<List<SessionResponse>>> getSessions(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String keyword,
            Authentication authentication) {
        Long currentUserId = resolveStaffUserId(authentication);
        boolean staffScoped = hasRole(authentication, Role.RoleName.STAFF);
        return ResponseEntity.ok(ApiResponse.success(
                sessionService.getSessions(status, keyword, currentUserId, staffScoped)));
    }

    @GetMapping("/by-plate/{plate}")
    @PreAuthorize("hasAnyRole('STAFF','MANAGER','ADMIN')")
    @Operation(summary = "Tim session dang active hoac waiting_payment theo bien so (khong gioi han building)")
    public ResponseEntity<ApiResponse<SessionResponse>> getActiveByPlate(@PathVariable String plate) {
        return ResponseEntity.ok(ApiResponse.success(
                sessionService.findActiveByPlate(plate).orElse(null)));
    }

    @GetMapping("/my")
    @PreAuthorize("hasRole('DRIVER')")
    @Operation(summary = "Lịch sử đỗ xe của tôi")
    public ResponseEntity<ApiResponse<List<SessionResponse>>> getMy(
            @AuthenticationPrincipal UserDetails ud) {
        Long userId = userRepository.findByUsername(ud.getUsername())
                .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "User không tồn tại"))
                .getUserId().longValue();
        return ResponseEntity.ok(ApiResponse.success(sessionService.getMySessions(userId)));
    }
    private boolean hasRole(Authentication authentication, Role.RoleName roleName) {
        String authority = "ROLE_" + roleName.name();
        return authentication.getAuthorities().stream()
                .anyMatch(grantedAuthority -> authority.equals(grantedAuthority.getAuthority()));
    }
}
