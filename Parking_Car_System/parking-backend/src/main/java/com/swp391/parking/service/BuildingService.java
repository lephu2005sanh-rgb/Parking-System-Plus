package com.swp391.parking.service;

import com.swp391.parking.dto.request.BuildingRequest;
import com.swp391.parking.entity.ParkingBuilding;
import java.util.List;

public interface BuildingService {
    List<ParkingBuilding> getAll();
    List<ParkingBuilding> getAllIncludingInactive();
    ParkingBuilding getById(Long id);
    ParkingBuilding create(BuildingRequest req);
    ParkingBuilding update(Long id, BuildingRequest req, Long scopeBuildingId);
    void deactivate(Long id, Long scopeBuildingId);

    /** ADMIN mở lại bãi đã ngừng: bật lại bãi cùng tầng/khu/chỗ/cổng bên trong. */
    ParkingBuilding activate(Long id);
}
