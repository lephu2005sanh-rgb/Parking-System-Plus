package com.swp391.parking.realtime;

import java.time.Instant;
import java.util.List;

/** Payload /topic/buildings/{id}/slots: chi cac o vua doi trang thai (FRS-21). */
public record SlotDeltaMessage(String type, long buildingId, List<Item> items, Instant occurredAt) {

    public record Item(long id, String code, String status) {
    }
}
