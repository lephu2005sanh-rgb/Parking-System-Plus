package com.swp391.parking.integration;

import com.swp391.parking.entity.Floor;
import com.swp391.parking.entity.ParkingBuilding;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.VehicleType;
import com.swp391.parking.entity.Zone;
import com.swp391.parking.support.AbstractIntegrationTestSupport;
import org.junit.jupiter.api.Test;

import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** FRS-30: GET /api/v1/buildings/map - public, so cho that tu DB, co khoa twin. */
class BuildingMapIntegrationTest extends AbstractIntegrationTestSupport {

    @Test
    void mapShouldBePublicAndReturnLiveCountsWithTwinKey() throws Exception {
        VehicleType car = createVehicleType("Car", VehicleType.SlotSize.LARGE);

        // Ten co dau -> khop twin "fpt-hcm" sau khi bo dau
        ParkingBuilding fpt = createBuilding("Bãi xe FPT HCM");
        Zone zoneA = createZone(createFloor(fpt, 1), car, "A");
        createSlot(zoneA, "A-01", ParkingSlot.Status.AVAILABLE);
        createSlot(zoneA, "A-02", ParkingSlot.Status.AVAILABLE);
        createSlot(zoneA, "A-03", ParkingSlot.Status.OCCUPIED);

        ParkingBuilding other = createBuilding("Map Tower");
        Floor f1 = createFloor(other, 1);
        Floor f2 = createFloor(other, 2);
        createSlot(createZone(f1, car, "T1-A"), "T1-A-01", ParkingSlot.Status.RESERVED);
        createSlot(createZone(f2, car, "T2-A"), "T2-A-01", ParkingSlot.Status.AVAILABLE);

        String fptPath = "$.data[?(@.id == " + fpt.getId() + ")]";
        String otherPath = "$.data[?(@.id == " + other.getId() + ")]";

        mockMvc.perform(get("/api/v1/buildings/map")) // khong dang nhap
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath(fptPath + ".available").value(hasItem(2)))
                .andExpect(jsonPath(fptPath + ".total").value(hasItem(3)))
                .andExpect(jsonPath(fptPath + ".shortName").value(hasItem("FPT HCM")))
                .andExpect(jsonPath(fptPath + ".hasTwin").value(hasItem(true)))
                .andExpect(jsonPath(fptPath + ".twinKey").value(hasItem("fpt-hcm")))
                .andExpect(jsonPath(fptPath + ".kind").value(hasItem("GROUND")))
                .andExpect(jsonPath(otherPath + ".available").value(hasItem(1)))
                .andExpect(jsonPath(otherPath + ".total").value(hasItem(2)))
                .andExpect(jsonPath(otherPath + ".floors").value(hasItem(2)))
                .andExpect(jsonPath(otherPath + ".kind").value(hasItem("MULTI_LEVEL")))
                .andExpect(jsonPath(otherPath + ".hasTwin").value(hasItem(false)));
    }
}
