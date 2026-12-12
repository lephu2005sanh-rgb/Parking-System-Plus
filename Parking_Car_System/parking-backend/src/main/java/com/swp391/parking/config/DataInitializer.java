package com.swp391.parking.config;

import com.swp391.parking.entity.Floor;
import com.swp391.parking.entity.Gate;
import com.swp391.parking.entity.ParkingBuilding;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.Role;
import com.swp391.parking.entity.User;
import com.swp391.parking.entity.Vehicle;
import com.swp391.parking.entity.VehicleType;
import com.swp391.parking.entity.Zone;
import com.swp391.parking.entity.SystemConfig;
import com.swp391.parking.repository.FloorRepository;
import com.swp391.parking.repository.GateRepository;
import com.swp391.parking.repository.ParkingBuildingRepository;
import com.swp391.parking.repository.ParkingSlotRepository;
import com.swp391.parking.repository.SystemConfigRepository;
import com.swp391.parking.repository.UserRepository;
import com.swp391.parking.repository.VehicleRepository;
import com.swp391.parking.repository.VehicleTypeRepository;
import com.swp391.parking.repository.ZoneRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// Chi seed du lieu demo cho DB that (dev/prod). Khong chay o profile "test" vi
// DB test (H2) khoi tao rong hoan toan moi lan chay - cac test class tu dung
// AbstractIntegrationTestSupport de tao fixture rieng cho tung test.
@Configuration
@Profile("!test")
@RequiredArgsConstructor
@Slf4j
public class DataInitializer implements CommandLineRunner {

    private static final String[] STAFF_TEST_PLATES = {
            "30K-550.55",
            "38A-666.66",
            "59G2-67890"
    };

    private static final List<String> ZONE_SUFFIXES = List.of("A", "B", "C", "D", "E", "F");
    private static final int FLOOR_COUNT = 2;
    private static final int SLOT_COUNT_PER_ZONE = 6;

    /** Bai nhieu tang mac dinh: 2 tang x 6 zone (T{n}-A..F) x 6 o. */
    private static final LayoutSpec STANDARD_LAYOUT = standardLayout();

    /**
     * Bai FPT HCM theo mo hinh 3D da duyet (FRS-20 muc 4f, BR-28): bai mat dat chu U up
     * nguoc, 1 tang, zone A/B/C, o cheo 60 do. So o moi zone khop tools/map3d/out/geo3.json
     * (A-01..A-38, B-01..B-66, C-01..C-30) de ma o tren 3D trung ma o trong DB.
     */
    private static final LayoutSpec FPT_GROUND_LAYOUT = new LayoutSpec(List.of(
            new FloorSpec(1, "M\u1eb7t \u0111\u1ea5t - \u00d4 t\u00f4", List.of(
                    new ZoneSpec("A", "Zone A - c\u1ea1nh C\u1ed5ng 1 (v\u00e0o)", 38),
                    new ZoneSpec("B", "Zone B - d\u1ecdc ph\u00eda b\u1eafc", 66),
                    new ZoneSpec("C", "Zone C - c\u1ea1nh C\u1ed5ng 2 (ra)", 30)
            ))
    ));

    // Ten/dia chi/mo ta viet dung dau tieng Viet bang unicode escape (thay vi
    // go dau truc tiep) vi platform dang compile bang Cp1252 chu khong phai UTF-8
    // (pom.xml chua khai bao sourceEncoding) - escape la ASCII thuan nen doc
    // dung bat ke encoding nao, tranh bi mojibake nhu vai cho khac trong repo.
    // Danh sach seed demo co dinh 4 toa nha thuc te dang su dung: FPT HCM,
    // Ben Bach Dang, Le Van Tam, Tan Son Nhat.
    private static final List<BuildingSeed> HCMC_BUILDINGS = List.of(
            new BuildingSeed("B\u00e3i xe FPT HCM", "L\u00f4 E2a-7, \u0110\u01b0\u1eddng D1, Long Th\u1ea1nh M\u1ef9, Th\u1ee7 \u0110\u1ee9c, TP.HCM", "0900000010", "parking@fpt.edu.vn", "B\u00e3i \u0111\u1ed7 xe m\u1eb7t \u0111\u1ea5t \u00f4 t\u00f4 t\u1ea1i khu FPT HCM, 3 zone, \u00f4 ch\u00e9o", 10.8413, 106.8098, "FPTHCM", FPT_GROUND_LAYOUT),
            new BuildingSeed("B\u00e3i xe B\u1ebfn B\u1ea1ch \u0110\u1eb1ng", "T\u00f4n \u0110\u1ee9c Th\u1eafng, B\u1ebfn Ngh\u00e9, Qu\u1eadn 1, TP.HCM", "0900000012", "bachdang@parking.vn", "B\u00e3i \u0111\u1ed7 xe \u00f4 t\u00f4 g\u1ea7n ph\u1ed1 \u0111i b\u1ed9 Nguy\u1ec5n Hu\u1ec7", 10.7729, 106.7053, "BACHDANG", STANDARD_LAYOUT),
            new BuildingSeed("B\u00e3i xe L\u00ea V\u0103n T\u00e1m", "Hai B\u00e0 Tr\u01b0ng, \u0110a Kao, Qu\u1eadn 1, TP.HCM", "0900000014", "levantam@parking.vn", "B\u00e3i \u0111\u1ed7 xe \u00f4 t\u00f4 g\u1ea7n c\u00f4ng vi\u00ean L\u00ea V\u0103n T\u00e1m", 10.7873, 106.7001, "LEVANTAM", STANDARD_LAYOUT),
            new BuildingSeed("B\u00e3i xe T\u00e2n S\u01a1n Nh\u1ea5t", "Tr\u01b0\u1eddng S\u01a1n, Ph\u01b0\u1eddng 2, T\u00e2n B\u00ecnh, TP.HCM", "0900000016", "tsn@parking.vn", "B\u00e3i \u0111\u1ed7 xe \u00f4 t\u00f4 g\u1ea7n s\u00e2n bay T\u00e2n S\u01a1n Nh\u1ea5t", 10.8128, 106.6668, "TSN", STANDARD_LAYOUT)
    );

    private final UserRepository userRepository;
    private final VehicleRepository vehicleRepository;
    private final VehicleTypeRepository vehicleTypeRepository;
    private final ParkingBuildingRepository parkingBuildingRepository;
    private final FloorRepository floorRepository;
    private final ZoneRepository zoneRepository;
    private final ParkingSlotRepository parkingSlotRepository;
    private final GateRepository gateRepository;
    private final SystemConfigRepository systemConfigRepository;

    @Override
    @Transactional
    public void run(String... args) {
        seedSystemConfigs();
        seedParkingBuildingsAndLayouts();
        seedStaffTestVehicles();
    }

    private void seedSystemConfigs() {
        ensureConfig("GRACE_PERIOD_MINUTES",    "10", "Thời gian miễn phí (phút)");
        ensureConfig("BILLING_BLOCK_MINUTES",   "30", "Đơn vị tính phí theo block (phút)");
        ensureConfig("BOOKING_EXPIRE_AFTER_START", "30", "Tự huỷ booking sau (phút)");
        ensureConfig("BOOKING_CANCEL_WINDOW_MINUTES", "10", "Hạn hoàn cọc khi huỷ (phút)");
    }

    private void ensureConfig(String key, String defaultValue, String description) {
        if (!systemConfigRepository.existsByConfigKey(key)) {
            systemConfigRepository.save(SystemConfig.builder()
                    .configKey(key)
                    .configValue(defaultValue)
                    .description(description)
                    .updatedAt(java.time.LocalDateTime.now())
                    .build());
            log.info("Seeded SystemConfig: {}={}", key, defaultValue);
        }
    }

    private void seedParkingBuildingsAndLayouts() {
        VehicleType carVehicleType = resolveCarVehicleType();
        int createdCount = 0;
        int updatedCount = 0;

        for (BuildingSeed seed : HCMC_BUILDINGS) {
            ParkingBuilding building = parkingBuildingRepository.findByNameIgnoreCase(seed.name())
                    .orElseGet(ParkingBuilding::new);
            boolean isNew = building.getId() == null;

            building.setName(seed.name());
            building.setAddress(seed.address());
            building.setPhone(seed.phone());
            building.setEmail(seed.email());
            building.setDescription(seed.description());
            building.setOpenTime(LocalTime.of(6, 0));
            building.setCloseTime(LocalTime.of(22, 0));
            building.setLatitude(seed.latitude());
            building.setLongitude(seed.longitude());
            if (isNew) {
                building.setIsActive(true);
            }
            building = parkingBuildingRepository.save(building);

            normalizeBuildingLayout(building, seed.code(), seed.layout(), carVehicleType);

            if (isNew) {
                createdCount++;
            } else {
                updatedCount++;
            }
        }

        log.info("Seeded HCMC parking buildings and layouts: created={}, updated={}", createdCount, updatedCount);
    }

    private void seedStaffTestVehicles() {
        User driver = userRepository.findByUsername("driver1")
                .or(() -> userRepository.findByRolesRoleName(Role.RoleName.DRIVER).stream().findFirst())
                .or(() -> userRepository.findAll().stream().findFirst())
                .orElse(null);
        VehicleType carType = vehicleTypeRepository.findByIsActiveTrue().stream()
                .filter(type -> "MEDIUM".equals(type.getSlotSize().name()))
                .findFirst()
                .or(() -> vehicleTypeRepository.findByIsActiveTrue().stream().findFirst())
                .orElse(null);

        if (driver == null || carType == null) {
            log.warn("Skip staff test plate seed because driver={} carType={}", driver != null, carType != null);
            return;
        }

        for (String plate : STAFF_TEST_PLATES) {
            if (!vehicleRepository.existsByLicensePlate(plate)) {
                vehicleRepository.save(Vehicle.builder()
                        .userId(driver.getUserId().longValue())
                        .vehicleType(carType)
                        .licensePlate(plate)
                        .brand("Test")
                        .model("Staff Flow")
                        .color("White")
                        .isActive(true)
                        .build());
                log.info("Seeded staff test vehicle plate {} for user #{}", plate, driver.getUserId());
            }
        }
    }

    private VehicleType resolveCarVehicleType() {
        return vehicleTypeRepository.findByIsActiveTrue().stream()
                .filter(type -> "CAR".equalsIgnoreCase(type.getName()) || type.getSlotSize() == VehicleType.SlotSize.LARGE)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Missing active CAR vehicle type for demo layout seed"));
    }

    private void normalizeBuildingLayout(ParkingBuilding building, String buildingCode, LayoutSpec layout, VehicleType carVehicleType) {
        List<Floor> existingFloors = floorRepository.findByBuildingId(building.getId());
        Map<Integer, Floor> floorsByNumber = existingFloors.stream()
                .collect(Collectors.toMap(Floor::getFloorNumber, Function.identity(), (left, right) -> left));
        Set<Integer> expectedFloors = layout.floors().stream().map(FloorSpec::number).collect(Collectors.toSet());

        // Tang khong con trong layout (vd FPT doi tu 2 tang sang 1 tang mat dat): chi an
        // (is_active = 0) ca tang, zone va slot - khong xoa de booking/session cu van tra duoc.
        for (Floor floor : existingFloors) {
            if (floor.getFloorNumber() == null || !expectedFloors.contains(floor.getFloorNumber())) {
                floor.setIsActive(false);
                floorRepository.save(floor);
                for (Zone zone : zoneRepository.findByFloorId(floor.getId())) {
                    zone.setIsActive(false);
                    zoneRepository.save(zone);
                    deactivateZoneSlots(zone);
                }
            }
        }

        for (FloorSpec spec : layout.floors()) {
            Floor floor = floorsByNumber.get(spec.number());
            if (floor == null) {
                floor = Floor.builder()
                        .building(building)
                        .floorNumber(spec.number())
                        .name(spec.name())
                        .capacity(spec.capacity())
                        .isActive(true)
                        .build();
            }

            floor.setBuilding(building);
            floor.setFloorNumber(spec.number());
            floor.setName(spec.name());
            floor.setCapacity(spec.capacity());
            floor.setIsActive(true);
            floor = floorRepository.save(floor);

            normalizeZonesAndSlots(floor, spec, carVehicleType);
        }

        normalizeGates(building, buildingCode);
    }

    private void normalizeZonesAndSlots(Floor floor, FloorSpec spec, VehicleType carVehicleType) {
        List<Zone> existingZones = zoneRepository.findByFloorId(floor.getId());
        Map<String, Zone> zonesByName = existingZones.stream()
                .collect(Collectors.toMap(zone -> normalizeKey(zone.getName()), Function.identity(), (left, right) -> left));
        Set<String> expectedZones = spec.zones().stream().map(z -> normalizeKey(z.name())).collect(Collectors.toSet());

        for (Zone zone : existingZones) {
            if (!expectedZones.contains(normalizeKey(zone.getName()))) {
                zone.setIsActive(false);
                zoneRepository.save(zone);
                deactivateZoneSlots(zone);
            }
        }

        for (ZoneSpec zoneSpec : spec.zones()) {
            Zone zone = zonesByName.get(normalizeKey(zoneSpec.name()));
            if (zone == null) {
                zone = Zone.builder()
                        .floor(floor)
                        .vehicleType(carVehicleType)
                        .name(zoneSpec.name())
                        .description(zoneSpec.description())
                        .isActive(true)
                        .build();
            }

            zone.setFloor(floor);
            zone.setVehicleType(carVehicleType);
            zone.setName(zoneSpec.name());
            zone.setDescription(zoneSpec.description());
            zone.setIsActive(true);
            zone = zoneRepository.save(zone);

            normalizeSlots(zone, zoneSpec.slotCount());
        }
    }

    private void normalizeSlots(Zone zone, int slotCount) {
        List<ParkingSlot> existingSlots = parkingSlotRepository.findByZoneId(zone.getId());
        Map<String, ParkingSlot> slotsByCode = existingSlots.stream()
                .collect(Collectors.toMap(slot -> normalizeKey(slot.getSlotCode()), Function.identity(), (left, right) -> left));
        Set<String> expectedCodes = new HashSet<>();
        for (int slotIndex = 1; slotIndex <= slotCount; slotIndex++) {
            expectedCodes.add(normalizeKey(buildSlotCode(zone.getName(), slotIndex)));
        }

        for (ParkingSlot slot : existingSlots) {
            if (!expectedCodes.contains(normalizeKey(slot.getSlotCode()))) {
                slot.setIsActive(false);
                parkingSlotRepository.save(slot);
            }
        }

        for (int slotIndex = 1; slotIndex <= slotCount; slotIndex++) {
            String slotCode = buildSlotCode(zone.getName(), slotIndex);
            ParkingSlot slot = slotsByCode.get(normalizeKey(slotCode));
            boolean isNew = slot == null;
            if (isNew) {
                slot = ParkingSlot.builder()
                        .zone(zone)
                        .slotCode(slotCode)
                        .slotSize(ParkingSlot.SlotSize.LARGE)
                        .status(ParkingSlot.Status.AVAILABLE)
                        .isActive(true)
                        .build();
            }

            slot.setZone(zone);
            slot.setSlotCode(slotCode);
            slot.setSlotSize(ParkingSlot.SlotSize.LARGE);
            // Slot da ton tai: KHONG duoc ghi de status ve AVAILABLE — se xoa mat
            // trang thai OCCUPIED/RESERVED that cua xe dang do moi lan app restart.
            // Chi slot moi tao (isNew) moi mac dinh AVAILABLE.
            if (isNew) {
                slot.setStatus(ParkingSlot.Status.AVAILABLE);
            }
            slot.setIsActive(true);
            parkingSlotRepository.save(slot);
        }
    }

    private void deactivateZoneSlots(Zone zone) {
        for (ParkingSlot slot : parkingSlotRepository.findByZoneId(zone.getId())) {
            slot.setIsActive(false);
            parkingSlotRepository.save(slot);
        }
    }

    private void normalizeGates(ParkingBuilding building, String buildingCode) {
        List<Gate> existingGates = gateRepository.findByBuildingId(building.getId());
        ensureGate(existingGates, building, buildingCode + "-ENTRY", Gate.GateType.ENTRY);
        ensureGate(existingGates, building, buildingCode + "-EXIT", Gate.GateType.EXIT);
        ensureGate(existingGates, building, buildingCode + "-BOTH", Gate.GateType.BOTH);
    }

    private void ensureGate(List<Gate> existingGates, ParkingBuilding building, String gateCode, Gate.GateType gateType) {
        Gate gate = existingGates.stream()
                .filter(item -> normalizeKey(gateCode).equals(normalizeKey(item.getGateCode())))
                .findFirst()
                .orElseGet(() -> gateRepository.findByGateCode(gateCode)
                        .orElseGet(() -> Gate.builder()
                                .building(building)
                                .gateCode(gateCode)
                                .gateType(gateType)
                                .isActive(true)
                                .build()));

        gate.setBuilding(building);
        gate.setGateCode(gateCode);
        gate.setGateType(gateType);
        gate.setIsActive(true);
        gateRepository.save(gate);
    }

    private String buildSlotCode(String zoneName, int slotIndex) {
        return zoneName + "-" + String.format("%02d", slotIndex);
    }

    private String normalizeKey(String value) {
        return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
    }

    private static LayoutSpec standardLayout() {
        List<FloorSpec> floors = new ArrayList<>();
        for (int floorNumber = 1; floorNumber <= FLOOR_COUNT; floorNumber++) {
            List<ZoneSpec> zones = new ArrayList<>();
            for (String suffix : ZONE_SUFFIXES) {
                zones.add(new ZoneSpec("T" + floorNumber + "-" + suffix,
                        "Khu " + suffix + " - \u00d4 t\u00f4 t\u1ea7ng " + floorNumber, SLOT_COUNT_PER_ZONE));
            }
            floors.add(new FloorSpec(floorNumber, "T\u1ea7ng " + floorNumber + " - \u00d4 t\u00f4", zones));
        }
        return new LayoutSpec(List.copyOf(floors));
    }

    private record LayoutSpec(List<FloorSpec> floors) {
    }

    private record FloorSpec(int number, String name, List<ZoneSpec> zones) {
        int capacity() {
            return zones.stream().mapToInt(ZoneSpec::slotCount).sum();
        }
    }

    private record ZoneSpec(String name, String description, int slotCount) {
    }

    private record BuildingSeed(
            String name,
            String address,
            String phone,
            String email,
            String description,
            double latitude,
            double longitude,
            String code,
            LayoutSpec layout
    ) {
    }
}
