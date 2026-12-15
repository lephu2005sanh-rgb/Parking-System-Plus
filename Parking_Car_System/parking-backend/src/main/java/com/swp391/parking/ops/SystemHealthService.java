package com.swp391.parking.ops;

import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.io.File;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryUsage;
import java.lang.management.RuntimeMXBean;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/**
 * Kiểm tra sức khoẻ hệ thống cho admin: CSDL, email, OCR, trợ lý AI, cổng thanh toán, lưu trữ,
 * tài nguyên JVM và các job chạy nền. Kết quả gọi ra ngoài (SMTP, HTTP) được cache ngắn để
 * trang tự làm mới không dội liên tục vào dịch vụ bên ngoài.
 */
@Service
public class SystemHealthService {

    public record Component(String key, String name, String group, String status, boolean critical,
                            Long latencyMs, String detail) {}

    public record Runtime(LocalDateTime startedAt, long uptimeSeconds, String javaVersion, int processors,
                          long heapUsed, long heapMax, long nonHeapUsed, int threads, Double systemLoad,
                          Double processCpu, Map<String, Object> dbPool, long diskFree, long diskTotal) {}

    public record Health(String status, LocalDateTime checkedAt, List<Component> components,
                         List<JobMonitor.JobView> jobs, Runtime runtime) {}

    private record Cached(Component value, long at) {}

    private static final long EXTERNAL_TTL_MS = 60_000;

    private final JdbcTemplate jdbc;
    private final DataSource dataSource;
    private final ObjectProvider<JavaMailSender> mailSender;
    private final JobMonitor jobMonitor;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    @Value("${spring.mail.host:}") private String mailHost;
    @Value("${spring.mail.username:}") private String mailUser;
    @Value("${ocr.engine-url:}") private String ocrUrl;
    @Value("${openai.provider:ollama}") private String chatProvider;
    @Value("${openai.base-url:}") private String chatBaseUrl;
    @Value("${openai.api-key:}") private String chatApiKey;
    @Value("${google.client-secret:}") private String googleSecret;
    @Value("${avatar.upload-dir:uploads/avatars}") private String uploadDir;

    private final org.springframework.core.env.Environment env;

    public SystemHealthService(JdbcTemplate jdbc, DataSource dataSource, ObjectProvider<JavaMailSender> mailSender,
                               JobMonitor jobMonitor, org.springframework.core.env.Environment env) {
        this.env = env;
        this.jdbc = jdbc;
        this.dataSource = dataSource;
        this.mailSender = mailSender;
        this.jobMonitor = jobMonitor;
    }

    public Health check(boolean force) {
        if (force) cache.clear();
        List<Component> components = new ArrayList<>();
        components.add(database());
        components.add(cached("mail", this::mail));
        components.add(cached("ocr", this::ocr));
        components.add(cached("chat", this::chat));
        components.add(vnpay());
        components.add(googleCalendar());
        components.add(storage());

        List<JobMonitor.JobView> jobs = jobMonitor.snapshot();
        return new Health(overall(components, jobs), LocalDateTime.now(), components, jobs, runtime());
    }

    // ── Thành phần ───────────────────────────────────────────────────────────

    private Component database() {
        long t0 = System.nanoTime();
        try {
            jdbc.queryForObject("SELECT 1", Integer.class);
            long ms = ms(t0);
            String version = jdbc.queryForObject("SELECT VERSION()", String.class);
            return new Component("database", "Cơ sở dữ liệu", "Lõi", ms > 500 ? "WARN" : "UP", true, ms,
                    "MySQL " + version + (ms > 500 ? " · phản hồi chậm" : ""));
        } catch (Exception e) {
            return new Component("database", "Cơ sở dữ liệu", "Lõi", "DOWN", true, ms(t0), short_(e));
        }
    }

    private Component mail() {
        String name = "Gửi email (OTP, biên lai)";
        JavaMailSender sender = mailSender.getIfAvailable();
        if (blank(mailHost) || !(sender instanceof JavaMailSenderImpl impl)) {
            return new Component("mail", name, "Tích hợp", "DISABLED", true, null, "Chưa cấu hình máy chủ SMTP");
        }
        long t0 = System.nanoTime();
        try {
            impl.testConnection();
            return new Component("mail", name, "Tích hợp", "UP", true, ms(t0), mailHost + " · " + mask(mailUser));
        } catch (Exception e) {
            return new Component("mail", name, "Tích hợp", "DOWN", true, ms(t0), mailHost + " · " + short_(e));
        }
    }

    private Component ocr() {
        String name = "Nhận diện biển số (OCR)";
        if (blank(ocrUrl)) return new Component("ocr", name, "Tích hợp", "DISABLED", false, null, "Chưa cấu hình");
        return probe("ocr", name, "Tích hợp", false, root(ocrUrl), "Cổng vào/ra sẽ phải nhập biển số tay");
    }

    private Component chat() {
        String name = "Trợ lý AI cho khách";
        if ("openai".equalsIgnoreCase(chatProvider)) {
            return blank(chatApiKey)
                    ? new Component("chat", name, "Tích hợp", "WARN", false, null, "OpenAI: thiếu API key")
                    : new Component("chat", name, "Tích hợp", "UP", false, null, "OpenAI · đã có API key");
        }
        if (blank(chatBaseUrl)) return new Component("chat", name, "Tích hợp", "DISABLED", false, null, "Chưa cấu hình");
        return probe("chat", name, "Tích hợp", false, chatBaseUrl, "Khách không dùng được trợ lý chat");
    }

    private Component vnpay() {
        boolean ok = !blank(prop("vnpay.tmn-code")) && !blank(prop("vnpay.hash-secret"));
        return new Component("vnpay", "Thanh toán VNPay", "Tích hợp", ok ? "UP" : "WARN", true, null,
                ok ? "Đã cấu hình mã merchant (sandbox)" : "Thiếu mã merchant / khoá bí mật");
    }

    private Component googleCalendar() {
        boolean ok = !blank(googleSecret);
        return new Component("google", "Google Calendar", "Tích hợp", ok ? "UP" : "DISABLED", false, null,
                ok ? "Tự thêm lịch cho khách đã bật" : "Tắt — chỉ gửi file lịch qua email");
    }

    private Component storage() {
        File dir = new File(uploadDir).getAbsoluteFile();
        File probeDir = dir.exists() ? dir : dir.getParentFile() != null ? dir.getParentFile() : new File(".");
        long free = probeDir.getUsableSpace();
        long total = probeDir.getTotalSpace();
        boolean writable = probeDir.canWrite();
        double pct = total > 0 ? free * 100.0 / total : 0;
        String status = !writable ? "DOWN" : pct < 5 ? "DOWN" : pct < 15 ? "WARN" : "UP";
        return new Component("storage", "Lưu trữ ảnh tải lên", "Lõi", status, true, null,
                String.format("Còn trống %s / %s (%.0f%%)%s", gb(free), gb(total), pct, writable ? "" : " · không ghi được"));
    }

    private Component probe(String key, String name, String group, boolean critical, String url, String impact) {
        long t0 = System.nanoTime();
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(3)).GET().build();
            HttpResponse<Void> res = http.send(req, HttpResponse.BodyHandlers.discarding());
            long ms = ms(t0);
            String status = res.statusCode() >= 500 ? "WARN" : ms > 1500 ? "WARN" : "UP";
            return new Component(key, name, group, status, critical, ms, hostOf(url) + " · HTTP " + res.statusCode());
        } catch (Exception e) {
            return new Component(key, name, group, "DOWN", critical, ms(t0), hostOf(url) + " không phản hồi · " + impact);
        }
    }

    private Component cached(String key, Supplier<Component> check) {
        Cached c = cache.get(key);
        long now = System.currentTimeMillis();
        if (c != null && now - c.at() < EXTERNAL_TTL_MS) return c.value();
        Component fresh = check.get();
        cache.put(key, new Cached(fresh, now));
        return fresh;
    }

    // ── Tổng hợp ─────────────────────────────────────────────────────────────

    static String overall(List<Component> components, List<JobMonitor.JobView> jobs) {
        boolean dbDown = components.stream().anyMatch(c -> c.key().equals("database") && c.status().equals("DOWN"));
        if (dbDown) return "DOWN";
        boolean degraded = components.stream().anyMatch(c ->
                (c.critical() && (c.status().equals("DOWN") || c.status().equals("WARN")))
                        || (!c.critical() && c.status().equals("DOWN")))
                || jobs.stream().anyMatch(j -> !j.status().equals("UP"));
        return degraded ? "DEGRADED" : "UP";
    }

    private Runtime runtime() {
        RuntimeMXBean rt = ManagementFactory.getRuntimeMXBean();
        MemoryUsage heap = ManagementFactory.getMemoryMXBean().getHeapMemoryUsage();
        MemoryUsage nonHeap = ManagementFactory.getMemoryMXBean().getNonHeapMemoryUsage();
        var os = ManagementFactory.getOperatingSystemMXBean();
        Double load = os.getSystemLoadAverage() >= 0 ? os.getSystemLoadAverage() : null;
        Double cpu = null;
        if (os instanceof com.sun.management.OperatingSystemMXBean sun) {
            double v = sun.getProcessCpuLoad();
            if (v >= 0) cpu = Math.round(v * 1000) / 10.0;
        }
        Map<String, Object> pool = new LinkedHashMap<>();
        if (dataSource instanceof HikariDataSource hikari) {
            HikariPoolMXBean mx = hikari.getHikariPoolMXBean();
            pool.put("max", hikari.getMaximumPoolSize());
            if (mx != null) {
                pool.put("active", mx.getActiveConnections());
                pool.put("idle", mx.getIdleConnections());
                pool.put("waiting", mx.getThreadsAwaitingConnection());
            }
        }
        File root = new File(".").getAbsoluteFile();
        return new Runtime(
                LocalDateTime.ofInstant(Instant.ofEpochMilli(rt.getStartTime()), ZoneId.systemDefault()),
                rt.getUptime() / 1000, System.getProperty("java.version"), os.getAvailableProcessors(),
                heap.getUsed(), heap.getMax(), nonHeap.getUsed(), ManagementFactory.getThreadMXBean().getThreadCount(),
                load, cpu, pool, root.getUsableSpace(), root.getTotalSpace());
    }

    // ── Tiện ích ─────────────────────────────────────────────────────────────

    /** Đọc cấu hình không bắt buộc; placeholder thiếu biến môi trường thì coi như trống. */
    private String prop(String key) {
        try {
            return env.getProperty(key);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static long ms(long t0) { return (System.nanoTime() - t0) / 1_000_000; }
    private static boolean blank(String s) { return s == null || s.isBlank(); }

    private static String short_(Exception e) {
        Throwable root = e;
        while (root.getCause() != null && root.getCause() != root) root = root.getCause();
        String msg = root.getMessage() != null ? root.getMessage() : root.getClass().getSimpleName();
        return msg.length() > 140 ? msg.substring(0, 140) + "…" : msg;
    }

    private static String mask(String user) {
        if (blank(user)) return "chưa có tài khoản gửi";
        int at = user.indexOf('@');
        if (at <= 1) return "***";
        return user.charAt(0) + "***" + user.substring(at);
    }

    private static String root(String url) {
        try {
            URI u = URI.create(url);
            return u.getScheme() + "://" + u.getAuthority() + "/";
        } catch (Exception e) {
            return url;
        }
    }

    private static String hostOf(String url) {
        try {
            return URI.create(url).getAuthority();
        } catch (Exception e) {
            return url;
        }
    }

    private static String gb(long bytes) {
        return String.format("%.1f GB", bytes / 1024.0 / 1024 / 1024);
    }
}
