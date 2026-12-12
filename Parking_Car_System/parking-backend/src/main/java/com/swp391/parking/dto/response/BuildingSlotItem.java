package com.swp391.parking.dto.response;

/**
 * Mot o trong mo hinh 3D cua bai (FRS-30 cap bai), GET /api/v1/buildings/{id}/slots.
 * Vi tri/goc cua o nam o frontend (twin), khop theo code (vd "A-01").
 */
public record BuildingSlotItem(Long id, String code, String status, String zone) {
}
