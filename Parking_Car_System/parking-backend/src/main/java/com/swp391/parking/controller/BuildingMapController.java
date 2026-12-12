package com.swp391.parking.controller;

import com.swp391.parking.dto.response.ApiResponse;
import com.swp391.parking.dto.response.BuildingMapItem;
import com.swp391.parking.dto.response.BuildingSlotItem;
import com.swp391.parking.service.BuildingMapService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Ban do 3D 3 cap (FRS-30). Public: guest cung xem duoc ban do va so cho trong.
 * Snapshot lay qua day, cap nhat sau do qua STOMP /topic/city/summary.
 */
@RestController
@RequestMapping("/api/v1/buildings")
@RequiredArgsConstructor
public class BuildingMapController {

    private final BuildingMapService buildingMapService;

    @GetMapping("/map")
    public ResponseEntity<ApiResponse<List<BuildingMapItem>>> getMap() {
        return ResponseEntity.ok()
                // So cho thay doi lien tuc: khong cache, realtime di qua WebSocket.
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(buildingMapService.getMapBuildings()));
    }

    /** Trang thai tung o cua 1 bai (mo hinh 3D cap bai). Public nhu ban do; khong lo du lieu ca nhan. */
    @GetMapping("/{id}/slots")
    public ResponseEntity<ApiResponse<List<BuildingSlotItem>>> getSlots(@PathVariable Long id) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(buildingMapService.getBuildingSlots(id)));
    }
}
