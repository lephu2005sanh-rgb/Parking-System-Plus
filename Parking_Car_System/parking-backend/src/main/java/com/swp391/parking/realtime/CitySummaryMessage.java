package com.swp391.parking.realtime;

import java.time.Instant;
import java.util.List;

/** Payload /topic/city/summary: chi cac bai vua doi so cho trong/tong (SRS 8.2). */
public record CitySummaryMessage(String type, List<Item> items, Instant occurredAt) {

    public record Item(long buildingId, int available, int total) {
    }
}
