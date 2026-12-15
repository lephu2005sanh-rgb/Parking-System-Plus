package com.swp391.parking.ops;

import com.swp391.parking.dto.response.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Ops", description = "Tình trạng hệ thống và vận hành toàn bộ các bãi")
public class AdminOpsController {

    private final SystemHealthService healthService;
    private final OperationsService operationsService;

    @GetMapping("/health")
    @Operation(summary = "Sức khoẻ hệ thống: CSDL, email, OCR, AI, thanh toán, lưu trữ, JVM, job nền")
    public ResponseEntity<ApiResponse<SystemHealthService.Health>> health(
            @RequestParam(defaultValue = "false") boolean force) {
        return ResponseEntity.ok(ApiResponse.success(healthService.check(force)));
    }

    @GetMapping("/operations")
    @Operation(summary = "Vận hành theo từng bãi + cảnh báo + sự cố đang mở")
    public ResponseEntity<ApiResponse<OperationsService.Operations>> operations() {
        return ResponseEntity.ok(ApiResponse.success(operationsService.snapshot()));
    }
}
