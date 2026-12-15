package com.swp391.parking.layout;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.swp391.parking.entity.Floor;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.User;
import com.swp391.parking.entity.VehicleType;
import com.swp391.parking.entity.Zone;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.FloorRepository;
import com.swp391.parking.repository.ParkingSlotRepository;
import com.swp391.parking.repository.UserRepository;
import com.swp391.parking.repository.VehicleTypeRepository;
import com.swp391.parking.repository.ZoneRepository;
import com.swp391.parking.service.ActivityLogService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Nhập bản vẽ CAD cho một tầng: tạo khu + ô trong một giao dịch và lưu hình học để dựng 3D.
 * Không ghi đè: khu hoặc mã ô đã có trong toà nhà thì từ chối cả lô.
 */
@Service
@RequiredArgsConstructor
public class FloorLayoutService {

    static final int MAX_SLOTS = 3000;
    static final int MAX_JSON_CHARS = 4_000_000;

    private final FloorLayoutRepository layoutRepo;
    private final FloorRepository floorRepo;
    private final ZoneRepository zoneRepo;
    private final ParkingSlotRepository slotRepo;
    private final VehicleTypeRepository vehicleTypeRepo;
    private final UserRepository userRepo;
    private final ActivityLogService activityLogService;
    private final ObjectMapper objectMapper;

    @Transactional(readOnly = true)
    public FloorLayoutResponse get(Long floorId) {
        Floor floor = findFloor(floorId);
        FloorLayout layout = layoutRepo.findById(floorId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Tầng này chưa có bản vẽ"));
        return toResponse(floor, layout);
    }

    @Transactional
    public FloorLayoutResponse importLayout(Long floorId, FloorLayoutImportRequest req, String username) {
        Floor floor = findFloor(floorId);
        VehicleType vehicleType = vehicleTypeRepo.findById(req.vehicleTypeId())
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Không tìm thấy loại xe ID: " + req.vehicleTypeId()));

        List<String> allCodes = req.zones().stream().flatMap(z -> z.slotCodes().stream()).map(String::trim).toList();
        if (allCodes.size() > MAX_SLOTS) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Bản vẽ có quá nhiều ô (tối đa " + MAX_SLOTS + ")");
        }
        Set<String> seen = new HashSet<>();
        List<String> dupInFile = allCodes.stream().filter(c -> !seen.add(c)).distinct().toList();
        if (!dupInFile.isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Mã ô bị trùng trong bản vẽ: " + preview(dupInFile));
        }
        Set<String> zoneNames = new HashSet<>();
        for (FloorLayoutImportRequest.ZoneItem z : req.zones()) {
            if (!zoneNames.add(z.name().trim())) {
                throw new AppException(HttpStatus.BAD_REQUEST, "Khu '" + z.name() + "' xuất hiện hai lần");
            }
        }

        List<String> zoneConflicts = zoneNames.stream()
                .filter(n -> zoneRepo.existsByFloorIdAndName(floorId, n)).sorted().toList();
        if (!zoneConflicts.isEmpty()) {
            throw new AppException(HttpStatus.CONFLICT, "Tầng đã có khu: " + preview(zoneConflicts));
        }
        // Mã ô dùng để khớp hình 3D và hiển thị cho tài xế: không trùng trong cả toà nhà.
        Long buildingId = floor.getBuilding().getId();
        Set<String> existingCodes = floorRepo.findByBuildingId(buildingId).stream()
                .flatMap(f -> zoneRepo.findByFloorId(f.getId()).stream())
                .flatMap(z -> slotRepo.findByZoneId(z.getId()).stream())
                .filter(s -> Boolean.TRUE.equals(s.getIsActive()))
                .map(ParkingSlot::getSlotCode)
                .collect(Collectors.toSet());
        List<String> codeConflicts = allCodes.stream().filter(existingCodes::contains).toList();
        if (!codeConflicts.isEmpty()) {
            throw new AppException(HttpStatus.CONFLICT, "Toà nhà đã có ô: " + preview(codeConflicts));
        }

        String json;
        try {
            json = objectMapper.writeValueAsString(req.layout());
        } catch (JsonProcessingException e) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Dữ liệu hình học không hợp lệ");
        }
        if (json.length() > MAX_JSON_CHARS) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Bản vẽ quá lớn");
        }

        for (FloorLayoutImportRequest.ZoneItem item : req.zones()) {
            Zone zone = zoneRepo.save(Zone.builder()
                    .floor(floor)
                    .vehicleType(vehicleType)
                    .name(item.name().trim())
                    .description("Nhập từ bản vẽ CAD" + (req.sourceName() != null ? ": " + req.sourceName() : ""))
                    .isActive(true)
                    .build());
            slotRepo.saveAll(item.slotCodes().stream().map(code -> ParkingSlot.builder()
                    .zone(zone)
                    .slotCode(code.trim())
                    .slotSize(ParkingSlot.SlotSize.valueOf(vehicleType.getSlotSize().name()))
                    .status(ParkingSlot.Status.AVAILABLE)
                    .isActive(true)
                    .build()).toList());
        }

        int activeOnFloor = (int) zoneRepo.findByFloorId(floorId).stream()
                .filter(z -> Boolean.TRUE.equals(z.getIsActive()))
                .flatMap(z -> slotRepo.findByZoneId(z.getId()).stream())
                .filter(s -> Boolean.TRUE.equals(s.getIsActive()))
                .count();
        floor.setCapacity(activeOnFloor);
        floorRepo.save(floor);

        User actor = username == null ? null : userRepo.findByUsername(username).orElse(null);
        FloorLayout layout = layoutRepo.findById(floorId).orElseGet(() -> FloorLayout.builder().floorId(floorId).build());
        layout.setLayoutJson(json);
        layout.setSourceName(req.sourceName());
        layout.setSlotCount(allCodes.size());
        layout.setUpdatedBy(actor != null ? actor.getUserId() : null);
        layout.setUpdatedAt(LocalDateTime.now());
        layoutRepo.save(layout);

        if (actor != null) {
            activityLogService.log(actor.getUserId(), "FLOOR_LAYOUT_IMPORT",
                    "Nhập bản vẽ CAD " + (req.sourceName() != null ? req.sourceName() : "") + " cho "
                            + floor.getBuilding().getName() + " / " + floor.getName()
                            + ": " + req.zones().size() + " khu, " + allCodes.size() + " ô");
        }
        return toResponse(floor, layout);
    }

    /** Gỡ bản vẽ (chỉ hình 3D); khu và ô đã tạo vẫn giữ. */
    @Transactional
    public void removeLayout(Long floorId) {
        findFloor(floorId);
        layoutRepo.deleteById(floorId);
    }

    private Floor findFloor(Long floorId) {
        return floorRepo.findById(floorId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Không tìm thấy tầng ID: " + floorId));
    }

    private FloorLayoutResponse toResponse(Floor floor, FloorLayout layout) {
        try {
            return new FloorLayoutResponse(floor.getId(), floor.getBuilding().getId(), floor.getFloorNumber(),
                    floor.getName(), layout.getSourceName(), layout.getSlotCount(), layout.getUpdatedAt(),
                    objectMapper.readTree(layout.getLayoutJson()));
        } catch (JsonProcessingException e) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "Bản vẽ lưu trong DB bị hỏng");
        }
    }

    private static String preview(List<String> items) {
        return items.size() <= 5 ? String.join(", ", items)
                : String.join(", ", items.subList(0, 5)) + " … (" + items.size() + ")";
    }
}
