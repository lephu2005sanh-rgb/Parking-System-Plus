package com.swp391.parking.realtime;

import com.swp391.parking.repository.ParkingSlotRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;
import org.springframework.web.socket.messaging.SessionSubscribeEvent;
import org.springframework.web.socket.messaging.SessionUnsubscribeEvent;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Topic gop /topic/city/summary cho ban do 3 cap (FRS-30): so cho trong theo bai,
 * throttle 1 giay, chi gui bai co so lieu thay doi.
 *
 * Toi uu: khong ai dang xem ban do thi khong query DB; co thay doi moi query;
 * 30 giay lam moi 1 lan de bat ca thay doi ngoai JPA (sua DB tay, bat/tat zone).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CitySummaryBroadcaster {

    public static final String TOPIC = "/topic/city/summary";
    private static final long SAFETY_REFRESH_MS = 30_000;
    private static final AtomicBoolean DIRTY = new AtomicBoolean(true);

    private final ParkingSlotRepository slotRepository;
    private final SimpMessagingTemplate messagingTemplate;

    /** "sessionId|subscriptionId" dang nghe TOPIC. */
    private final Set<String> subscriptions = ConcurrentHashMap.newKeySet();
    /** buildingId -> {available, total} da gui lan cuoi. */
    private final Map<Long, int[]> lastSent = new ConcurrentHashMap<>();
    private volatile long lastQueryAt;

    public static void markDirty() {
        DIRTY.set(true);
    }

    @EventListener
    public void onSubscribe(SessionSubscribeEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        if (TOPIC.equals(accessor.getDestination())) {
            subscriptions.add(accessor.getSessionId() + "|" + accessor.getSubscriptionId());
        }
    }

    @EventListener
    public void onUnsubscribe(SessionUnsubscribeEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        subscriptions.remove(accessor.getSessionId() + "|" + accessor.getSubscriptionId());
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        String prefix = event.getSessionId() + "|";
        subscriptions.removeIf(key -> key.startsWith(prefix));
    }

    @Scheduled(fixedDelay = 1000, initialDelay = 5000)
    public void flush() {
        if (subscriptions.isEmpty()) {
            return; // DIRTY giu nguyen; client moi vao lay snapshot qua GET /api/v1/buildings/map
        }
        long now = System.currentTimeMillis();
        boolean dirty = DIRTY.getAndSet(false);
        if (!dirty && now - lastQueryAt < SAFETY_REFRESH_MS) {
            return;
        }
        lastQueryAt = now;

        List<CitySummaryMessage.Item> changed = new ArrayList<>();
        try {
            for (Object[] row : slotRepository.getBuildingOccupancy()) {
                long buildingId = ((Number) row[0]).longValue();
                int total = ((Number) row[1]).intValue();
                int available = row[2] == null ? 0 : ((Number) row[2]).intValue();
                int[] previous = lastSent.put(buildingId, new int[]{available, total});
                if (previous == null || previous[0] != available || previous[1] != total) {
                    changed.add(new CitySummaryMessage.Item(buildingId, available, total));
                }
            }
        } catch (RuntimeException e) {
            DIRTY.set(true); // thu lai o nhip sau
            log.warn("City summary query failed: {}", e.getMessage());
            return;
        }

        if (!changed.isEmpty()) {
            messagingTemplate.convertAndSend(TOPIC, new CitySummaryMessage("CITY_SUMMARY", changed, Instant.now()));
        }
    }
}
