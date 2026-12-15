package com.swp391.parking.layout;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.LocalDateTime;

public record FloorLayoutResponse(
        Long floorId,
        Long buildingId,
        Integer floorNumber,
        String floorName,
        String sourceName,
        Integer slotCount,
        LocalDateTime updatedAt,
        JsonNode layout) {
}
