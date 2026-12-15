package com.swp391.parking.layout;

import com.swp391.parking.dto.response.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Bản vẽ mặt bằng tầng. Xem: công khai (như bản đồ 3D). Nhập / gỡ: chỉ ADMIN (admin thêm bãi).
 */
@RestController
@RequestMapping("/api/v1/floors/{floorId}/layout")
@RequiredArgsConstructor
public class FloorLayoutController {

    private final FloorLayoutService service;

    @GetMapping
    public ResponseEntity<ApiResponse<FloorLayoutResponse>> get(@PathVariable Long floorId) {
        return ResponseEntity.ok(ApiResponse.success(service.get(floorId)));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<FloorLayoutResponse>> importLayout(
            @PathVariable Long floorId,
            @Valid @RequestBody FloorLayoutImportRequest req,
            Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.success("Đã nhập bản vẽ",
                service.importLayout(floorId, req, authentication != null ? authentication.getName() : null)));
    }

    @DeleteMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> remove(@PathVariable Long floorId) {
        service.removeLayout(floorId);
        return ResponseEntity.ok(ApiResponse.success("Đã gỡ bản vẽ (khu và ô vẫn giữ)"));
    }
}
