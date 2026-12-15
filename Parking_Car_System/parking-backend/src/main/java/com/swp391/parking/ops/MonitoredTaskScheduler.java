package com.swp391.parking.ops;

import org.springframework.scheduling.Trigger;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.scheduling.support.ScheduledMethodRunnable;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ScheduledFuture;

/**
 * TaskScheduler bọc mỗi job @Scheduled qua {@link JobMonitor}. Runnable gốc vẫn gọi qua proxy
 * của bean nên @Transactional trên method job giữ nguyên tác dụng.
 */
public class MonitoredTaskScheduler extends ThreadPoolTaskScheduler {

    private final transient JobMonitor monitor;

    public MonitoredTaskScheduler(JobMonitor monitor) {
        this.monitor = monitor;
    }

    private Runnable track(Runnable task, Duration interval) {
        if (!(task instanceof ScheduledMethodRunnable smr)) return task;
        String key = smr.getMethod().getDeclaringClass().getSimpleName() + "." + smr.getMethod().getName();
        monitor.register(key, interval);
        return monitor.wrap(key, task);
    }

    @Override
    public ScheduledFuture<?> schedule(Runnable task, Trigger trigger) {
        return super.schedule(track(task, null), trigger);
    }

    @Override
    public ScheduledFuture<?> scheduleAtFixedRate(Runnable task, Duration period) {
        return super.scheduleAtFixedRate(track(task, period), period);
    }

    @Override
    public ScheduledFuture<?> scheduleAtFixedRate(Runnable task, Instant startTime, Duration period) {
        return super.scheduleAtFixedRate(track(task, period), startTime, period);
    }

    @Override
    public ScheduledFuture<?> scheduleWithFixedDelay(Runnable task, Duration delay) {
        return super.scheduleWithFixedDelay(track(task, delay), delay);
    }

    @Override
    public ScheduledFuture<?> scheduleWithFixedDelay(Runnable task, Instant startTime, Duration delay) {
        return super.scheduleWithFixedDelay(track(task, delay), startTime, delay);
    }
}
