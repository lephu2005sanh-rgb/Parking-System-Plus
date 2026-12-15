package com.swp391.parking.integration;

import com.swp391.parking.entity.Floor;
import com.swp391.parking.entity.ParkingBuilding;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.Role;
import com.swp391.parking.entity.VehicleType;
import com.swp391.parking.entity.Zone;
import com.swp391.parking.support.AbstractIntegrationTestSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Nhập bản vẽ CAD cho một tầng: tạo khu + ô và lưu hình học để dựng 3D. */
class FloorLayoutIntegrationTest extends AbstractIntegrationTestSupport {

    private VehicleType car;
    private Floor floor;

    @BeforeEach
    void setUp() {
        createUser("layout-admin", Role.RoleName.ADMIN);
        createUser("layout-manager", Role.RoleName.MANAGER);
        car = createVehicleType("Car", VehicleType.SlotSize.LARGE);
        ParkingBuilding building = createBuilding("Layout Tower");
        floor = createFloor(building, 1);
        Zone old = createZone(createFloor(building, 2), car, "T2-A");
        createSlot(old, "T2-A-01", ParkingSlot.Status.AVAILABLE);
    }

    private Map<String, Object> body(String zone, List<String> codes) {
        return Map.of(
                "vehicleTypeId", car.getId(),
                "sourceName", "tang1.dxf",
                "zones", List.of(Map.of("name", zone, "slotCodes", codes)),
                "layout", Map.of(
                        "outline", List.of(List.of(0, 0), List.of(40, 0), List.of(40, 20), List.of(0, 20)),
                        "size", Map.of("length", 40, "depth", 20),
                        "slots", List.of(Map.of("code", codes.get(0), "x", 5, "y", 3, "heading", 1.57, "w", 2.5, "l", 5)),
                        "gates", List.of()));
    }

    @Test
    @WithMockUser(username = "layout-admin", roles = "ADMIN")
    void adminImportCreatesZonesSlotsAndStoresLayout() throws Exception {
        mockMvc.perform(post("/api/v1/floors/{id}/layout", floor.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(body("T1-A", List.of("T1-A-01", "T1-A-02", "T1-A-03")))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.slotCount").value(3))
                .andExpect(jsonPath("$.data.layout.slots[0].code").value("T1-A-01"));

        List<Zone> zones = zoneRepository.findByFloorId(floor.getId());
        assertThat(zones).extracting(Zone::getName).containsExactly("T1-A");
        assertThat(parkingSlotRepository.findByZoneId(zones.get(0).getId()))
                .extracting(ParkingSlot::getSlotCode).containsExactlyInAnyOrder("T1-A-01", "T1-A-02", "T1-A-03");
        assertThat(floorRepository.findById(floor.getId()).orElseThrow().getCapacity()).isEqualTo(3);

        // Xem bản vẽ không cần đăng nhập
        mockMvc.perform(get("/api/v1/floors/{id}/layout", floor.getId()).with(r -> {
                    org.springframework.security.core.context.SecurityContextHolder.clearContext();
                    return r;
                }))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sourceName").value("tang1.dxf"))
                .andExpect(jsonPath("$.data.layout.size.length").value(40));
    }

    @Test
    @WithMockUser(username = "layout-admin", roles = "ADMIN")
    void rejectsCodesAlreadyUsedInTheBuildingWithoutCreatingAnything() throws Exception {
        mockMvc.perform(post("/api/v1/floors/{id}/layout", floor.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(body("T1-A", List.of("T1-A-01", "T2-A-01")))))
                .andExpect(status().isConflict());
        assertThat(zoneRepository.findByFloorId(floor.getId())).isEmpty();

        mockMvc.perform(post("/api/v1/floors/{id}/layout", floor.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(body("T1-A", List.of("T1-A-01", "T1-A-01")))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @WithMockUser(username = "layout-manager", roles = "MANAGER")
    void managerCannotImport() throws Exception {
        mockMvc.perform(post("/api/v1/floors/{id}/layout", floor.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(body("T1-A", List.of("T1-A-01")))))
                .andExpect(status().isForbidden());
    }

    @Test
    void missingLayoutIs404() throws Exception {
        mockMvc.perform(get("/api/v1/floors/{id}/layout", floor.getId())).andExpect(status().isNotFound());
    }
}
