package com.swp391.parking.layout;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Mặt bằng hình học của một tầng (ranh giới, vị trí/góc từng ô, cổng), nhập từ bản vẽ CAD (DXF).
 * Ô thật vẫn nằm ở bảng parking_slot; ở đây chỉ giữ hình để dựng 3D, khớp theo mã ô.
 */
@Entity
@Table(name = "floor_layout")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FloorLayout {

    @Id
    @Column(name = "floor_id")
    private Long floorId;

    @Lob
    @Column(name = "layout_json", nullable = false)
    private String layoutJson;

    @Column(name = "source_name", length = 255)
    private String sourceName;

    @Column(name = "slot_count", nullable = false)
    private Integer slotCount;

    @Column(name = "updated_by")
    private Integer updatedBy;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
