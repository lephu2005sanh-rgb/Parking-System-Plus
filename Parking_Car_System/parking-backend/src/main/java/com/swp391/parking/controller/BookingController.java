package com.swp391.parking.controller;

import com.swp391.parking.dto.request.CreateBookingRequest;
import com.swp391.parking.dto.response.ApiResponse;
import com.swp391.parking.dto.response.BookingResponse;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.UserRepository;
import com.swp391.parking.service.BookingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/api/bookings", "/api/v1/bookings"})
@RequiredArgsConstructor
@Tag(name = "Booking", description = "Quản lý đặt chỗ")
@SecurityRequirement(name = "bearerAuth")
public class BookingController {

    private final BookingService bookingService;
    private final UserRepository userRepository;

    @PostMapping
    @PreAuthorize("hasRole('DRIVER')")
    @Operation(summary = "Tạo booking mới",
            description = "Driver đặt chỗ trước ≥10 phút. Trả về depositAmount — cần thanh toán để lấy QR.")
    public ResponseEntity<ApiResponse<BookingResponse>> create(
            @AuthenticationPrincipal UserDetails ud,
            @Valid @RequestBody CreateBookingRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Đặt chỗ thành công, vui lòng thanh toán cọc để nhận QR",
                bookingService.createBooking(getCurrentUserId(ud), request)));
    }

    @PostMapping("/quote")
    @PreAuthorize("hasRole('DRIVER')")
    @Operation(summary = "Báo giá trước khi giữ chỗ",
            description = "Kiểm tra điều kiện + trả về số tiền trả ngay, giờ bắt đầu/kết thúc, các hình thức đặt bãi có. Không lưu gì.")
    public ResponseEntity<ApiResponse<com.swp391.parking.dto.response.BookingQuoteResponse>> quote(
            @AuthenticationPrincipal UserDetails ud,
            @Valid @RequestBody com.swp391.parking.dto.request.BookingQuoteRequest request) {
        return ResponseEntity.ok(ApiResponse.success(bookingService.quoteBooking(getCurrentUserId(ud), request)));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('DRIVER','STAFF','MANAGER','ADMIN')")
    @Operation(summary = "Xem chi tiết booking")
    public ResponseEntity<ApiResponse<BookingResponse>> getOne(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails ud) {
        Long currentUserId = getCurrentUserId(ud);
        boolean isStaff = ud.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_STAFF"));
        BookingResponse booking = bookingService.getBooking(id, currentUserId, isStaff);
        boolean isDriver = ud.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_DRIVER"));
        if (isDriver && !booking.getUserId().equals(currentUserId)) {
            throw new AppException(HttpStatus.FORBIDDEN, "Không có quyền xem booking này");
        }
        return ResponseEntity.ok(ApiResponse.success(booking));
    }

    @GetMapping("/my")
    @PreAuthorize("hasRole('DRIVER')")
    @Operation(summary = "Lấy danh sách booking của tôi")
    public ResponseEntity<ApiResponse<List<BookingResponse>>> getMy(
            @AuthenticationPrincipal UserDetails ud) {
        return ResponseEntity.ok(ApiResponse.success(bookingService.getMyBookings(getCurrentUserId(ud))));
    }

    @GetMapping("/search")
    @PreAuthorize("hasAnyRole('STAFF','MANAGER','ADMIN')")
    @Operation(summary = "Tim booking theo bien so xe",
            description = "Staff dung de kiem tra xe co booking active khong")
    public ResponseEntity<ApiResponse<List<BookingResponse>>> searchByPlate(
            @RequestParam String licensePlate,
            @AuthenticationPrincipal UserDetails ud) {
        boolean isStaff = ud.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_STAFF"));
        return ResponseEntity.ok(ApiResponse.success(
                bookingService.searchByPlate(licensePlate, getCurrentUserId(ud), isStaff)));
    }

    @PostMapping("/verify-qr")
    @PreAuthorize("hasAnyRole('MANAGER','ADMIN') or hasAuthority('PERM_GATE_OPERATE')")
    @Operation(summary = "Verify booking QR without consuming it")
    public ResponseEntity<ApiResponse<BookingResponse>> verifyQr(
            @RequestParam String qrToken,
            @AuthenticationPrincipal UserDetails ud) {
        boolean isStaff = ud.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_STAFF"));
        return ResponseEntity.ok(ApiResponse.success("QR hợp lệ",
                bookingService.verifyQrToken(qrToken, getCurrentUserId(ud), isStaff)));
    }

    @PutMapping("/{id}/cancel")
    @PreAuthorize("hasRole('DRIVER')")
    @Operation(summary = "Hủy booking", description = "Chỉ hủy được PENDING_PAYMENT hoặc CONFIRMED.")
    public ResponseEntity<ApiResponse<BookingResponse>> cancel(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails ud) {
        return ResponseEntity.ok(ApiResponse.success("Hủy thành công",
                bookingService.cancelBooking(id, getCurrentUserId(ud))));
    }

    @PutMapping("/{id}/regenerate-qr")
    @PreAuthorize("hasRole('DRIVER')")
    @Operation(summary = "Tạo lại QR cho booking còn hiệu lực",
            description = "Driver tạo lại QR cho booking CONFIRMED khi QR cũ chưa dùng và QR/booking còn trong hạn.")
    public ResponseEntity<ApiResponse<BookingResponse>> regenerateQr(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails ud) {
        return ResponseEntity.ok(ApiResponse.success("QR đã được tạo lại",
                bookingService.regenerateQr(id, getCurrentUserId(ud))));
    }

    @PutMapping("/{id}/confirm-payment")
    @PreAuthorize("hasAnyRole('MANAGER','ADMIN') or hasAuthority('PERM_COLLECT_PAYMENT')")
    @Operation(summary = "[Internal] Xác nhận thanh toán deposit → sinh QR",
            description = "BE4 gọi sau khi payment deposit PAID.")
    public ResponseEntity<ApiResponse<BookingResponse>> confirmPayment(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success("QR đã được tạo",
                bookingService.confirmBookingAfterPayment(id)));
    }

    private Long getCurrentUserId(UserDetails ud) {
        return userRepository.findByUsername(ud.getUsername())
                .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "User không tồn tại"))
                .getUserId().longValue();
    }
}
