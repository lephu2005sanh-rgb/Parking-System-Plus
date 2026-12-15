package com.swp391.parking.ops;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Ghi lại nhịp chạy của các job @Scheduled (lần chạy gần nhất, thời lượng, lỗi) để trang
 * "Tình trạng hệ thống" biết job nào đang chạy đều, job nào bị treo hoặc lỗi.
 */
@Component
public class JobMonitor {

    public record JobView(String key, String label, long intervalSeconds, LocalDateTime lastStart,
                          LocalDateTime lastFinish, Long lastDurationMs, String lastError,
                          LocalDateTime lastErrorAt, long runs, long failures, boolean running, String status) {}

    private static final Map<String, String> LABELS = Map.of(
            "BookingScheduler.expirePendingPayment", "Huỷ booking chưa thanh toán",
            "BookingScheduler.expireConfirmedNoShow", "Xử lý booking không đến",
            "BookingExpiryScheduler.expireStaleBookings", "Dọn booking hết hạn & hoàn tiền",
            "StaffShiftAttendanceScheduler.markAbsentShifts", "Đánh dấu vắng ca trực",
            "SlotStatusBroadcaster.flush", "Đẩy trạng thái chỗ đỗ realtime",
            "CitySummaryBroadcaster.flush", "Đẩy tổng quan bản đồ realtime");

    private static final class Stat {
        final String key;
        volatile long intervalSeconds;
        volatile LocalDateTime lastStart;
        volatile LocalDateTime lastFinish;
        volatile Long lastDurationMs;
        volatile String lastError;
        volatile LocalDateTime lastErrorAt;
        volatile long runs;
        volatile long failures;
        volatile boolean running;

        Stat(String key) { this.key = key; }
    }

    private final Map<String, Stat> stats = new ConcurrentHashMap<>();
    private final LocalDateTime startedAt = LocalDateTime.now();

    public void register(String key, Duration interval) {
        Stat s = stats.computeIfAbsent(key, Stat::new);
        if (interval != null) s.intervalSeconds = interval.toSeconds();
    }

    public Runnable wrap(String key, Runnable task) {
        stats.computeIfAbsent(key, Stat::new);
        return () -> {
            Stat s = stats.get(key);
            long t0 = System.nanoTime();
            s.running = true;
            s.lastStart = LocalDateTime.now();
            try {
                task.run();
            } catch (RuntimeException | Error e) {
                s.failures++;
                s.lastError = e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
                s.lastErrorAt = LocalDateTime.now();
                throw e;
            } finally {
                s.running = false;
                s.runs++;
                s.lastFinish = LocalDateTime.now();
                s.lastDurationMs = (System.nanoTime() - t0) / 1_000_000;
            }
        };
    }

    public List<JobView> snapshot() {
        LocalDateTime now = LocalDateTime.now();
        List<JobView> out = new ArrayList<>();
        for (Stat s : stats.values()) {
            out.add(new JobView(s.key, LABELS.getOrDefault(s.key, s.key), s.intervalSeconds, s.lastStart, s.lastFinish,
                    s.lastDurationMs, s.lastError, s.lastErrorAt, s.runs, s.failures, s.running, status(s, now)));
        }
        out.sort(Comparator.comparing(JobView::label));
        return out;
    }

    /** UP: chạy đều. WARN: lần gần nhất lỗi hoặc quá 2 chu kỳ chưa chạy. DOWN: quá 5 chu kỳ không chạy. */
    private String status(Stat s, LocalDateTime now) {
        long interval = Math.max(s.intervalSeconds, 60);
        LocalDateTime ref = s.lastFinish != null ? s.lastFinish : startedAt;
        long idle = Duration.between(ref, now).toSeconds();
        if (s.running && s.lastStart != null && Duration.between(s.lastStart, now).toSeconds() > interval * 5) return "DOWN";
        if (!s.running && idle > interval * 5 + 60) return "DOWN";
        if (s.lastErrorAt != null && (s.lastFinish == null || !s.lastErrorAt.isBefore(s.lastFinish.minusSeconds(1)))) return "WARN";
        if (!s.running && idle > interval * 2 + 60) return "WARN";
        return "UP";
    }
}
