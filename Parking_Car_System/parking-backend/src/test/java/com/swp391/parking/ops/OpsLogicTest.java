package com.swp391.parking.ops;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.LocalTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class OpsLogicTest {

    @Test
    void openHoursSameDayAndOvernight() {
        assertTrue(OperationsService.isOpen(LocalTime.of(6, 0), LocalTime.of(22, 0), LocalTime.of(12, 0)));
        assertFalse(OperationsService.isOpen(LocalTime.of(6, 0), LocalTime.of(22, 0), LocalTime.of(23, 0)));
        assertTrue(OperationsService.isOpen(LocalTime.of(22, 0), LocalTime.of(6, 0), LocalTime.of(2, 0)));
        assertFalse(OperationsService.isOpen(LocalTime.of(22, 0), LocalTime.of(6, 0), LocalTime.of(12, 0)));
        assertTrue(OperationsService.isOpen(null, null, LocalTime.NOON));
        assertTrue(OperationsService.isOpen(LocalTime.MIDNIGHT, LocalTime.MIDNIGHT, LocalTime.NOON));
    }

    private static SystemHealthService.Component c(String key, String status, boolean critical) {
        return new SystemHealthService.Component(key, key, "g", status, critical, null, "");
    }

    @Test
    void overallStatus() {
        assertEquals("UP", SystemHealthService.overall(List.of(c("database", "UP", true), c("chat", "DISABLED", false)), List.of()));
        assertEquals("DOWN", SystemHealthService.overall(List.of(c("database", "DOWN", true)), List.of()));
        assertEquals("DEGRADED", SystemHealthService.overall(List.of(c("database", "UP", true), c("mail", "DOWN", true)), List.of()));
        assertEquals("DEGRADED", SystemHealthService.overall(List.of(c("database", "UP", true), c("ocr", "DOWN", false)), List.of()));
        assertEquals("UP", SystemHealthService.overall(List.of(c("database", "UP", true), c("chat", "WARN", false)), List.of()));
    }

    @Test
    void jobMonitorRecordsRunsAndFailures() {
        JobMonitor m = new JobMonitor();
        m.register("X.ok", Duration.ofMinutes(1));
        m.wrap("X.ok", () -> {}).run();
        Runnable bad = m.wrap("X.bad", () -> { throw new IllegalStateException("boom"); });
        assertThrows(IllegalStateException.class, bad::run);

        var ok = m.snapshot().stream().filter(j -> j.key().equals("X.ok")).findFirst().orElseThrow();
        assertEquals(1, ok.runs());
        assertEquals("UP", ok.status());
        var fail = m.snapshot().stream().filter(j -> j.key().equals("X.bad")).findFirst().orElseThrow();
        assertEquals(1, fail.failures());
        assertEquals("WARN", fail.status());
        assertTrue(fail.lastError().contains("boom"));
    }
}
