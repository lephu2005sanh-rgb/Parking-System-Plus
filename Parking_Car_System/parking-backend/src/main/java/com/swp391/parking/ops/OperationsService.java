package com.swp391.parking.ops;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Bức tranh vận hành toàn hệ thống cho admin: mỗi bãi đang đầy bao nhiêu, xe ra vào hôm nay,
 * doanh thu, cổng, nhân viên trong ca, sự cố chưa xử lý, kèm danh sách cảnh báo cần chú ý.
 * Chỉ đọc; thao tác chi tiết từng bãi thuộc cổng quản lý.
 */
@Service
public class OperationsService {

    public record BuildingOps(long buildingId, String name, boolean active, LocalTime openTime, LocalTime closeTime,
                              boolean openNow, int totalSlots, int occupied, int reserved, int maintenance,
                              int available, double occupancyPercent, int activeSessions, int waitingPayment,
                              int waitingPaymentLong, int entriesToday, int exitsToday, BigDecimal revenueToday,
                              int paymentsToday, int upcomingBookings, int gatesTotal, int gatesActive,
                              int entryGatesActive, int staffScheduled, int staffCheckedIn, int openExceptions,
                              int ocrReviewToday, String status) {}

    public record Alert(String level, String code, Long buildingId, String buildingName, String message) {}

    public record OpenIssue(long id, String type, String status, String description, Long buildingId,
                            String buildingName, LocalDateTime createdAt, long ageMinutes) {}

    public record Totals(int buildings, int activeBuildings, int totalSlots, int occupied, double occupancyPercent,
                         int activeSessions, int entriesToday, int exitsToday, BigDecimal revenueToday,
                         int staffCheckedIn, int openExceptions, int critical, int warnings) {}

    public record Operations(LocalDateTime generatedAt, Totals totals, List<BuildingOps> buildings,
                             List<Alert> alerts, List<OpenIssue> openIssues) {}

    /** Ánh xạ phiên gửi xe → toà nhà (qua chỗ đỗ, nếu thiếu thì qua cổng vào). */
    private static final String SESSION_BUILDING = """
            FROM parking_session ps
            LEFT JOIN parking_slot s ON s.slot_id = ps.slot_id
            LEFT JOIN zone z ON z.zone_id = s.zone_id
            LEFT JOIN floor f ON f.floor_id = z.floor_id
            LEFT JOIN gate g ON g.gate_id = ps.entry_gate_id
            """;
    private static final String SB = "COALESCE(f.building_id, g.building_id)";

    private static final int WAITING_PAYMENT_ALERT_MIN = 15;
    private static final int ISSUE_CRITICAL_MIN = 120;

    private final JdbcTemplate jdbc;

    public OperationsService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public Operations snapshot() {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime today = LocalDate.now().atStartOfDay();
        Timestamp tsNow = Timestamp.valueOf(now);
        Timestamp tsToday = Timestamp.valueOf(today);

        Map<Long, Map<String, Object>> b = new LinkedHashMap<>();
        jdbc.query("SELECT building_id, name, is_active, open_time, close_time FROM parking_building ORDER BY building_id",
                rs -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("name", rs.getString("name"));
                    m.put("active", rs.getBoolean("is_active"));
                    Time o = rs.getTime("open_time");
                    Time c = rs.getTime("close_time");
                    m.put("open", o != null ? o.toLocalTime() : null);
                    m.put("close", c != null ? c.toLocalTime() : null);
                    b.put(rs.getLong("building_id"), m);
                });

        // Chỗ đỗ theo trạng thái
        jdbc.query("""
                SELECT f.building_id b, s.status st, COUNT(*) n FROM parking_slot s
                JOIN zone z ON z.zone_id = s.zone_id JOIN floor f ON f.floor_id = z.floor_id
                WHERE s.is_active = 1 GROUP BY f.building_id, s.status""",
                rs -> { add(b, rs.getLong("b"), "slot_" + rs.getString("st"), rs.getInt("n")); });

        // Phiên đang mở
        jdbc.query("SELECT " + SB + " b, ps.status st, COUNT(*) n " + SESSION_BUILDING
                        + " WHERE ps.status IN ('ACTIVE','WAITING_PAYMENT') GROUP BY " + SB + ", ps.status",
                rs -> { add(b, rs.getLong("b"), "sess_" + rs.getString("st"), rs.getInt("n")); });
        jdbc.query("SELECT " + SB + " b, COUNT(*) n " + SESSION_BUILDING
                        + " WHERE ps.status = 'WAITING_PAYMENT' AND COALESCE(ps.exit_time, ps.updated_at) < ? GROUP BY " + SB,
                rs -> { add(b, rs.getLong("b"), "waitLong", rs.getInt("n")); },
                Timestamp.valueOf(now.minusMinutes(WAITING_PAYMENT_ALERT_MIN)));

        // Ra vào hôm nay
        jdbc.query("SELECT " + SB + " b, COUNT(*) n " + SESSION_BUILDING + " WHERE ps.entry_time >= ? GROUP BY " + SB,
                rs -> { add(b, rs.getLong("b"), "entries", rs.getInt("n")); }, tsToday);
        jdbc.query("SELECT " + SB + " b, COUNT(*) n " + SESSION_BUILDING + " WHERE ps.exit_time >= ? GROUP BY " + SB,
                rs -> { add(b, rs.getLong("b"), "exits", rs.getInt("n")); }, tsToday);

        // Doanh thu hôm nay (phí gửi qua phiên, tiền trả trước qua booking)
        jdbc.query("""
                SELECT COALESCE(f1.building_id, g1.building_id, f2.building_id) b, SUM(p.total_amount) amt, COUNT(*) n
                FROM payment p
                LEFT JOIN parking_session ps ON ps.session_id = p.session_id
                LEFT JOIN parking_slot s1 ON s1.slot_id = ps.slot_id
                LEFT JOIN zone z1 ON z1.zone_id = s1.zone_id
                LEFT JOIN floor f1 ON f1.floor_id = z1.floor_id
                LEFT JOIN gate g1 ON g1.gate_id = ps.entry_gate_id
                LEFT JOIN booking bk ON bk.booking_id = p.booking_id
                LEFT JOIN parking_slot s2 ON s2.slot_id = bk.slot_id
                LEFT JOIN zone z2 ON z2.zone_id = s2.zone_id
                LEFT JOIN floor f2 ON f2.floor_id = z2.floor_id
                WHERE p.payment_status = 'PAID' AND p.paid_at >= ?
                GROUP BY COALESCE(f1.building_id, g1.building_id, f2.building_id)""",
                rs -> {
                    long id = rs.getLong("b");
                    BigDecimal amt = rs.getBigDecimal("amt");
                    b.computeIfAbsent(id, k -> new LinkedHashMap<>()).merge("revenue", amt != null ? amt : BigDecimal.ZERO,
                            (x, y) -> ((BigDecimal) x).add((BigDecimal) y));
                    add(b, id, "payments", rs.getInt("n"));
                }, tsToday);

        // Booking sắp tới trong 2 giờ
        jdbc.query("""
                SELECT f.building_id b, COUNT(*) n FROM booking bk
                JOIN parking_slot s ON s.slot_id = bk.slot_id JOIN zone z ON z.zone_id = s.zone_id
                JOIN floor f ON f.floor_id = z.floor_id
                WHERE bk.status = 'CONFIRMED' AND bk.booking_start_time BETWEEN ? AND ?
                GROUP BY f.building_id""",
                rs -> { add(b, rs.getLong("b"), "upcoming", rs.getInt("n")); }, tsNow, Timestamp.valueOf(now.plusHours(2)));

        // Cổng
        jdbc.query("SELECT building_id b, gate_type t, is_active a, COUNT(*) n FROM gate GROUP BY building_id, gate_type, is_active",
                rs -> {
                    long id = rs.getLong("b");
                    int n = rs.getInt("n");
                    add(b, id, "gates", n);
                    if (rs.getBoolean("a")) {
                        add(b, id, "gatesActive", n);
                        String t = rs.getString("t");
                        if ("ENTRY".equals(t) || "BOTH".equals(t)) add(b, id, "entryGates", n);
                    }
                });

        // Nhân viên có ca đang diễn ra (hỗ trợ ca qua đêm)
        LocalTime t = now.toLocalTime();
        jdbc.query("""
                SELECT u.assigned_building_id b, ss.check_in_time ci, ss.check_out_time co,
                       sh.start_time st, sh.end_time et, ss.working_date wd
                FROM staff_shift ss JOIN shift sh ON sh.shift_id = ss.shift_id
                JOIN users u ON u.user_id = ss.staff_user_id
                WHERE ss.is_active = 1 AND u.assigned_building_id IS NOT NULL AND ss.working_date IN (?, ?)""",
                rs -> {
                    LocalTime st = rs.getTime("st").toLocalTime();
                    LocalTime et = rs.getTime("et").toLocalTime();
                    LocalDate wd = rs.getDate("wd").toLocalDate();
                    boolean overnight = et.isBefore(st);
                    boolean onNow = wd.equals(LocalDate.now())
                            ? (overnight ? !t.isBefore(st) : !t.isBefore(st) && t.isBefore(et))
                            : overnight && t.isBefore(et);
                    if (!onNow) return;
                    long id = rs.getLong("b");
                    add(b, id, "staff", 1);
                    if (rs.getTimestamp("ci") != null && rs.getTimestamp("co") == null) add(b, id, "staffIn", 1);
                }, java.sql.Date.valueOf(LocalDate.now()), java.sql.Date.valueOf(LocalDate.now().minusDays(1)));

        // OCR cần duyệt tay hôm nay
        jdbc.query("""
                SELECT g.building_id b, COUNT(*) n FROM ocr_scan o JOIN gate g ON g.gate_id = o.gate_id
                WHERE o.process_status = 'MANUAL_REVIEW' AND o.scanned_at >= ? GROUP BY g.building_id""",
                rs -> { add(b, rs.getLong("b"), "ocrReview", rs.getInt("n")); }, tsToday);

        // Sự cố chưa xử lý
        List<OpenIssue> issues = new ArrayList<>();
        jdbc.query("""
                SELECT e.exception_id id, e.exception_type t, e.status st, e.description d, e.created_at c,
                       COALESCE(f1.building_id, g1.building_id, f2.building_id) b
                FROM exception_case e
                LEFT JOIN parking_session ps ON ps.session_id = e.session_id
                LEFT JOIN parking_slot s1 ON s1.slot_id = ps.slot_id
                LEFT JOIN zone z1 ON z1.zone_id = s1.zone_id
                LEFT JOIN floor f1 ON f1.floor_id = z1.floor_id
                LEFT JOIN gate g1 ON g1.gate_id = ps.entry_gate_id
                LEFT JOIN booking bk ON bk.booking_id = e.booking_id
                LEFT JOIN parking_slot s2 ON s2.slot_id = bk.slot_id
                LEFT JOIN zone z2 ON z2.zone_id = s2.zone_id
                LEFT JOIN floor f2 ON f2.floor_id = z2.floor_id
                WHERE e.status IN ('OPEN','IN_PROGRESS') ORDER BY e.created_at""",
                rs -> {
                    long bid = rs.getLong("b");
                    Long buildingId = rs.wasNull() ? null : bid;
                    Timestamp c = rs.getTimestamp("c");
                    LocalDateTime created = c != null ? c.toLocalDateTime() : null;
                    long age = created != null ? Math.max(0, Duration.between(created, now).toMinutes()) : 0;
                    String bname = buildingId != null && b.containsKey(buildingId) ? (String) b.get(buildingId).get("name") : null;
                    issues.add(new OpenIssue(rs.getLong("id"), rs.getString("t"), rs.getString("st"), rs.getString("d"),
                            buildingId, bname, created, age));
                    if (buildingId != null) add(b, buildingId, "issues", 1);
                });

        List<BuildingOps> buildings = new ArrayList<>();
        List<Alert> alerts = new ArrayList<>();
        for (Map.Entry<Long, Map<String, Object>> e : b.entrySet()) {
            Map<String, Object> m = e.getValue();
            if (m.get("name") == null) continue; // dữ liệu không gắn được với toà nào
            buildings.add(build(e.getKey(), m, t, alerts));
        }
        issues.stream().filter(i -> i.ageMinutes() >= ISSUE_CRITICAL_MIN).forEach(i -> alerts.add(new Alert("CRITICAL",
                "ISSUE_STALE", i.buildingId(), i.buildingName(),
                "Sự cố #" + i.id() + " (" + i.type() + ") chưa xử lý " + hours(i.ageMinutes()))));
        alerts.sort(Comparator.comparingInt((Alert a) -> rank(a.level())).thenComparing(a -> String.valueOf(a.buildingName())));

        issues.sort(Comparator.comparingLong(OpenIssue::ageMinutes).reversed());
        return new Operations(now, totals(buildings, issues.size(), alerts), buildings, alerts,
                issues.size() > 20 ? issues.subList(0, 20) : issues);
    }

    private BuildingOps build(long id, Map<String, Object> m, LocalTime now, List<Alert> alerts) {
        String name = (String) m.get("name");
        boolean active = Boolean.TRUE.equals(m.get("active"));
        LocalTime open = (LocalTime) m.get("open");
        LocalTime close = (LocalTime) m.get("close");
        boolean openNow = active && isOpen(open, close, now);

        int available = i(m, "slot_AVAILABLE");
        int occupied = i(m, "slot_OCCUPIED");
        int reserved = i(m, "slot_RESERVED");
        int maintenance = i(m, "slot_MAINTENANCE");
        int total = available + occupied + reserved + maintenance;
        int usable = total - maintenance;
        double occ = usable > 0 ? Math.round((occupied + reserved) * 1000.0 / usable) / 10.0 : 0;

        int waitLong = i(m, "waitLong");
        int staff = i(m, "staff");
        int staffIn = i(m, "staffIn");
        int entryGates = i(m, "entryGates");
        int issues = i(m, "issues");
        int ocr = i(m, "ocrReview");

        int before = alerts.size();
        if (active) {
            if (usable > 0 && occ >= 100) alerts.add(new Alert("CRITICAL", "FULL", id, name, "Đã kín chỗ (" + (occupied + reserved) + "/" + usable + ")"));
            else if (usable > 0 && occ >= 90) alerts.add(new Alert("WARNING", "NEAR_FULL", id, name, "Gần đầy: " + occ + "% chỗ đã dùng"));
            if (entryGates == 0) alerts.add(new Alert("CRITICAL", "NO_ENTRY_GATE", id, name, "Không có cổng vào nào hoạt động"));
            if (openNow && staff == 0) alerts.add(new Alert("WARNING", "NO_STAFF", id, name, "Đang giờ mở cửa nhưng không có nhân viên trong ca"));
            else if (openNow && staffIn == 0) alerts.add(new Alert("WARNING", "STAFF_NOT_CHECKED_IN", id, name, "Có " + staff + " nhân viên trong ca nhưng chưa ai check-in"));
            if (waitLong > 0) alerts.add(new Alert("WARNING", "WAITING_PAYMENT", id, name, waitLong + " xe chờ thanh toán quá " + WAITING_PAYMENT_ALERT_MIN + " phút"));
            if (issues > 0) alerts.add(new Alert("WARNING", "OPEN_ISSUES", id, name, issues + " sự cố chưa xử lý"));
            if (ocr > 0) alerts.add(new Alert("INFO", "OCR_REVIEW", id, name, ocr + " lượt quét biển số cần duyệt tay hôm nay"));
        }
        List<Alert> mine = alerts.subList(before, alerts.size());
        String status = !active ? "INACTIVE"
                : mine.stream().anyMatch(a -> a.level().equals("CRITICAL")) ? "CRITICAL"
                : mine.stream().anyMatch(a -> a.level().equals("WARNING")) ? "WARNING"
                : openNow ? "OK" : "CLOSED";

        BigDecimal revenue = m.get("revenue") instanceof BigDecimal r ? r : BigDecimal.ZERO;
        return new BuildingOps(id, name, active, open, close, openNow, total, occupied, reserved, maintenance, available,
                occ, i(m, "sess_ACTIVE"), i(m, "sess_WAITING_PAYMENT"), waitLong, i(m, "entries"), i(m, "exits"),
                revenue, i(m, "payments"), i(m, "upcoming"), i(m, "gates"), i(m, "gatesActive"), entryGates,
                staff, staffIn, issues, ocr, status);
    }

    private static Totals totals(List<BuildingOps> list, int openIssues, List<Alert> alerts) {
        int slots = 0, occupied = 0, usable = 0, sessions = 0, entries = 0, exits = 0, staffIn = 0, active = 0;
        BigDecimal revenue = BigDecimal.ZERO;
        for (BuildingOps o : list) {
            if (o.active()) active++;
            slots += o.totalSlots();
            usable += o.totalSlots() - o.maintenance();
            occupied += o.occupied() + o.reserved();
            sessions += o.activeSessions() + o.waitingPayment();
            entries += o.entriesToday();
            exits += o.exitsToday();
            staffIn += o.staffCheckedIn();
            revenue = revenue.add(o.revenueToday());
        }
        double occ = usable > 0 ? Math.round(occupied * 1000.0 / usable) / 10.0 : 0;
        int crit = (int) alerts.stream().filter(a -> a.level().equals("CRITICAL")).count();
        int warn = (int) alerts.stream().filter(a -> a.level().equals("WARNING")).count();
        return new Totals(list.size(), active, slots, occupied, occ, sessions, entries, exits, revenue, staffIn,
                openIssues, crit, warn);
    }

    static boolean isOpen(LocalTime open, LocalTime close, LocalTime now) {
        if (open == null || close == null || open.equals(close)) return true; // 24/7
        return close.isAfter(open)
                ? !now.isBefore(open) && now.isBefore(close)
                : !now.isBefore(open) || now.isBefore(close);
    }

    private static void add(Map<Long, Map<String, Object>> b, long id, String key, int n) {
        b.computeIfAbsent(id, k -> new LinkedHashMap<>()).merge(key, n, (x, y) -> (Integer) x + (Integer) y);
    }

    private static int i(Map<String, Object> m, String key) {
        return m.get(key) instanceof Integer v ? v : 0;
    }

    private static int rank(String level) {
        return switch (level) { case "CRITICAL" -> 0; case "WARNING" -> 1; default -> 2; };
    }

    private static String hours(long minutes) {
        return minutes >= 60 ? (minutes / 60) + " giờ " + (minutes % 60) + " phút" : minutes + " phút";
    }
}
