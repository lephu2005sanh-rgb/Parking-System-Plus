package com.swp391.parking.dto.response;

import java.math.BigDecimal;
import java.time.LocalTime;

/**
 * Mot bai tren ban do 3 cap (FRS-30), GET /api/v1/buildings/map.
 *
 * kind: GROUND (bai mat dat) | MULTI_LEVEL (nhieu tang) - frontend tu dich ra chu.
 * twinKey: khoa mo hinh 3D chi tiet cua bai (vd "fpt-hcm"); null = chua co twin,
 * the chi tiet bao "Mo hinh 3D dang duoc dung" (FRS-30 A1).
 */
public record BuildingMapItem(
        Long id,
        String name,
        String shortName,
        String address,
        Double latitude,
        Double longitude,
        LocalTime openTime,
        LocalTime closeTime,
        int available,
        int total,
        int floors,
        String kind,
        boolean hasTwin,
        String twinKey,
        BigDecimal priceFrom
) {
}
