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
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Topic /topic/buildings/{id}/slots cho mo hinh 3D cap bai (FRS-21, FRS-30):
 * trang thai tung o vua doi, gom 250 ms, chi gui bai dang co nguoi xem va o thuc su doi trang thai.
 *
 * Thay doi qua JPA den ngay sau commit (ParkingSlotChangeListener). Thay doi ngoai JPA (sua DB tay)
 * duoc bat bang lan lam moi 30 giay cho cac bai dang co nguoi xem.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SlotStatusBroadcaster {

    public static final String TOPIC_FORMAT = "/topic/buildings/%d/slots";
    private static final Pattern TOPIC_PATTERN = Pattern.compile("^/topic/buildings/(\\d+)/slots$");
    private static final long SAFETY_REFRESH_MS = 30_000;
    private static final ConcurrentLinkedQueue<Change> QUEUE = new ConcurrentLinkedQueue<>();

    private final ParkingSlotRepository slotRepository;
    private final SimpMessagingTemplate messagingTemplate;

    /** "sessionId|subscriptionId" -> buildingId dang xem. */
    private final Map<String, Long> subscriptions = new ConcurrentHashMap<>();
    /** buildingId -> (slotId -> trang thai da gui lan cuoi). */
    private final Map<Long, Map<Long, String>> lastSent = new ConcurrentHashMap<>();
    private volatile long lastRefreshAt;

    public record Change(long buildingId, long slotId, String code, String status) {
    }

    public static void enqueue(Collection<Change> changes) {
        QUEUE.addAll(changes);
    }

    @EventListener
    public void onSubscribe(SessionSubscribeEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        String destination = accessor.getDestination();
        if (destination == null) {
            return;
        }
        Matcher m = TOPIC_PATTERN.matcher(destination);
        if (m.matches()) {
            subscriptions.put(accessor.getSessionId() + "|" + accessor.getSubscriptionId(), Long.parseLong(m.group(1)));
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
        subscriptions.keySet().removeIf(key -> key.startsWith(prefix));
    }

    @Scheduled(fixedDelay = 250, initialDelay = 5000)
    public void flush() {
        Set<Long> watched = new HashSet<>(subscriptions.values());
        lastSent.keySet().retainAll(watched); // bai khong con ai xem: bo moc, lan sau lay lai tu DB

        // Gom hang doi: moi o chi giu trang thai cuoi.
        Map<Long, Map<Long, Change>> byBuilding = new HashMap<>();
        for (Change c; (c = QUEUE.poll()) != null; ) {
            if (watched.contains(c.buildingId())) {
                byBuilding.computeIfAbsent(c.buildingId(), k -> new LinkedHashMap<>()).put(c.slotId(), c);
            }
        }
        byBuilding.forEach((buildingId, changes) -> send(buildingId, changes.values(), false));

        long now = System.currentTimeMillis();
        if (!watched.isEmpty() && now - lastRefreshAt >= SAFETY_REFRESH_MS) {
            lastRefreshAt = now;
            for (Long buildingId : watched) {
                refresh(buildingId);
            }
        }
    }

    private void refresh(long buildingId) {
        try {
            List<Change> rows = new ArrayList<>();
            for (Object[] row : slotRepository.getBuildingSlots(buildingId)) {
                rows.add(new Change(buildingId, ((Number) row[0]).longValue(), (String) row[1], (String) row[2]));
            }
            send(buildingId, rows, true);
        } catch (RuntimeException e) {
            log.warn("Slot refresh for building {} failed: {}", buildingId, e.getMessage());
        }
    }

    /**
     * Chi gui o co trang thai khac lan truoc. Su kien JPA luon la thay doi that nen gui ca khi o chua co moc;
     * lan lam moi toan bai ma chua co moc thi chi ghi moc (client da co snapshot REST).
     */
    private void send(long buildingId, Collection<Change> changes, boolean fullRefresh) {
        Map<Long, String> last = lastSent.computeIfAbsent(buildingId, k -> new ConcurrentHashMap<>());
        List<SlotDeltaMessage.Item> items = new ArrayList<>();
        for (Change c : changes) {
            String previous = last.put(c.slotId(), c.status());
            boolean changed = previous == null ? !fullRefresh : !previous.equals(c.status());
            if (changed) {
                items.add(new SlotDeltaMessage.Item(c.slotId(), c.code(), c.status()));
            }
        }
        if (!items.isEmpty()) {
            messagingTemplate.convertAndSend(String.format(TOPIC_FORMAT, buildingId),
                    new SlotDeltaMessage("SLOT_DELTA", buildingId, items, Instant.now()));
        }
    }
}
