package com.swp391.parking.service;

import com.swp391.parking.dto.response.BuildingMapItem;
import com.swp391.parking.dto.response.BuildingSlotItem;
import com.swp391.parking.entity.ParkingBuilding;
import com.swp391.parking.entity.PricingPolicy;
import com.swp391.parking.entity.VehicleType;
import com.swp391.parking.repository.ParkingBuildingRepository;
import com.swp391.parking.repository.ParkingSlotRepository;
import com.swp391.parking.repository.PricingPolicyRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/**
 * Du lieu cho ban do 3 cap (FRS-30). 3 query gop cho moi bai (khong N+1):
 * danh sach bai, so cho theo tang, bang gia dang hieu luc.
 */
@Service
@RequiredArgsConstructor
public class BuildingMapService {

    /**
     * Bai da co mo hinh 3D chi tiet (twin) o frontend, khoa theo ten da bo dau.
     * Tam thoi cho toi khi co bang floor.twin_status = PUBLISHED (SRS 7.1) thi doc tu DB.
     */
    private static final Map<String, Twin> TWINS = Map.of(
            "bai xe fpt hcm", new Twin("fpt-hcm", "GROUND")
    );

    private final ParkingBuildingRepository buildingRepository;
    private final ParkingSlotRepository slotRepository;
    private final PricingPolicyRepository pricingPolicyRepository;

    @Transactional(readOnly = true)
    public List<BuildingMapItem> getMapBuildings() {
        Map<Long, int[]> slots = new HashMap<>();      // buildingId -> {available, total}
        for (Object[] row : slotRepository.getBuildingOccupancy()) {
            int total = ((Number) row[1]).intValue();
            int available = row[2] == null ? 0 : ((Number) row[2]).intValue();
            slots.put(((Number) row[0]).longValue(), new int[]{available, total});
        }

        Map<Long, Integer> floors = new HashMap<>();   // buildingId -> so tang co slot
        for (Object[] row : slotRepository.getFloorOccupancy(null)) {
            floors.merge(((Number) row[0]).longValue(), 1, Integer::sum);
        }

        List<PricingPolicy> carPolicies = pricingPolicyRepository.findByIsActiveTrue().stream()
                .filter(p -> isCar(p.getVehicleType()))
                .filter(p -> p.getEffectiveFrom() == null || !p.getEffectiveFrom().isAfter(LocalDateTime.now()))
                .filter(p -> p.getPricePerHour() != null)
                .toList();
        BigDecimal globalPrice = minPrice(carPolicies.stream().filter(p -> p.getBuilding() == null).toList());

        List<BuildingMapItem> items = new ArrayList<>();
        for (ParkingBuilding b : buildingRepository.findByIsActiveTrue()) {
            int[] s = slots.getOrDefault(b.getId(), new int[]{0, 0});
            int floorCount = floors.getOrDefault(b.getId(), 0);
            Twin twin = TWINS.get(normalize(b.getName()));
            BigDecimal price = minPrice(carPolicies.stream()
                    .filter(p -> p.getBuilding() != null && Objects.equals(p.getBuilding().getId(), b.getId()))
                    .toList());

            items.add(new BuildingMapItem(
                    b.getId(),
                    b.getName(),
                    shortName(b.getName()),
                    b.getAddress(),
                    b.getLatitude(),
                    b.getLongitude(),
                    b.getOpenTime(),
                    b.getCloseTime(),
                    s[0],
                    s[1],
                    floorCount,
                    twin != null ? twin.kind() : (floorCount > 1 ? "MULTI_LEVEL" : "GROUND"),
                    twin != null,
                    twin != null ? twin.key() : null,
                    price != null ? price : globalPrice
            ));
        }
        items.sort(Comparator.comparing(BuildingMapItem::id));
        return items;
    }

    /** Snapshot trang thai tung o cua 1 bai cho mo hinh 3D; cap nhat sau do qua /topic/buildings/{id}/slots. */
    @Transactional(readOnly = true)
    public List<BuildingSlotItem> getBuildingSlots(Long buildingId) {
        List<BuildingSlotItem> items = new ArrayList<>();
        for (Object[] row : slotRepository.getBuildingSlots(buildingId)) {
            items.add(new BuildingSlotItem(((Number) row[0]).longValue(), (String) row[1], (String) row[2], (String) row[3]));
        }
        return items;
    }

    private static boolean isCar(VehicleType type) {
        return type != null
                && ("CAR".equalsIgnoreCase(type.getName()) || type.getSlotSize() == VehicleType.SlotSize.LARGE);
    }

    private static BigDecimal minPrice(List<PricingPolicy> policies) {
        return policies.stream().map(PricingPolicy::getPricePerHour).min(BigDecimal::compareTo).orElse(null);
    }

    /** "Bai xe FPT HCM" (co dau) -> "FPT HCM" cho nhan noi tren ban do. */
    static String shortName(String name) {
        if (name == null) {
            return null;
        }
        return normalize(name).startsWith("bai xe ") ? name.substring(7).trim() : name;
    }

    static String normalize(String value) {
        if (value == null) {
            return "";
        }
        String noMarks = Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return noMarks.replace('đ', 'd').replace('Đ', 'D').trim().toLowerCase(Locale.ROOT);
    }

    private record Twin(String key, String kind) {
    }
}
