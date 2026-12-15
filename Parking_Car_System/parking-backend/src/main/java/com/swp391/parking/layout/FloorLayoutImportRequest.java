package com.swp391.parking.layout;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Nhập mặt bằng một tầng từ bản vẽ CAD đã đọc ở frontend.
 *
 * @param vehicleTypeId loại xe cho các khu mới
 * @param sourceName    tên file gốc (để hiển thị)
 * @param zones         khu cần tạo, mỗi khu kèm danh sách mã ô
 * @param layout        hình học (outline, slots[{code,x,y,heading,w,l}], gates, size) – lưu nguyên để dựng 3D
 */
public record FloorLayoutImportRequest(
        @NotNull(message = "Chọn loại xe cho các khu") Long vehicleTypeId,
        @Size(max = 255) String sourceName,
        @NotEmpty(message = "Bản vẽ không có khu nào") @Valid List<ZoneItem> zones,
        @NotNull(message = "Thiếu dữ liệu hình học") JsonNode layout) {

    public record ZoneItem(
            @NotBlank @Size(max = 50) String name,
            @NotEmpty List<@NotBlank @Size(max = 20) String> slotCodes) {
    }
}
