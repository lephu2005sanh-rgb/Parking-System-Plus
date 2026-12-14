package com.swp391.parking.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.GoogleCalendarLink;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.GoogleCalendarLinkRepository;
import com.swp391.parking.util.BookingCalendarUtil;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Ghi lịch gửi xe thẳng vào Google Calendar của khách (khách kết nối một lần trong Tài khoản → Thông báo).
 * Sau khi khách thanh toán cọc, sự kiện được tạo đúng ngày giờ đặt chỗ, nhắc trước theo cài đặt của khách,
 * nên email không còn lời mời lịch hỏi "Có tham gia không".
 * Mọi lỗi phía Google chỉ ghi log: đặt chỗ và email không bao giờ hỏng vì lịch.
 */
@Slf4j
@Service
public class GoogleCalendarService {

    public static final String CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";
    private static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");
    private static final SecureRandom RANDOM = new SecureRandom();

    public record Status(boolean available, boolean connected, String email) {
    }

    private record AccessToken(String value, Instant expiresAt) {
    }

    private final GoogleCalendarLinkRepository links;
    private final RestClient http;
    private final ObjectMapper json = new ObjectMapper();
    private final Map<Integer, AccessToken> accessTokens = new ConcurrentHashMap<>();
    private final String clientId;
    private final String clientSecret;
    private final SecretKeySpec tokenKey;

    String tokenUrl = "https://oauth2.googleapis.com/token";
    String revokeUrl = "https://oauth2.googleapis.com/revoke";
    String eventsUrl = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

    public GoogleCalendarService(GoogleCalendarLinkRepository links,
                                 RestClient.Builder http,
                                 @Value("${google.client-id:}") String clientId,
                                 @Value("${google.client-secret:}") String clientSecret,
                                 @Value("${jwt.secret}") String encryptionSecret) {
        this.links = links;
        this.http = http.build();
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.tokenKey = new SecretKeySpec(sha256(("google-calendar:" + encryptionSecret).getBytes(StandardCharsets.UTF_8)), "AES");
    }

    /** Server đã cấu hình Client Secret của Google chưa; chưa thì chỉ dùng file lịch trong email. */
    public boolean isAvailable() {
        return StringUtils.hasText(clientId) && StringUtils.hasText(clientSecret);
    }

    public Status status(Integer userId) {
        GoogleCalendarLink link = findLink(userId);
        return new Status(isAvailable(), isAvailable() && link != null, link != null ? link.getGoogleEmail() : null);
    }

    public boolean isConnected(Integer userId) {
        return isAvailable() && findLink(userId) != null;
    }

    /** Đổi mã uỷ quyền (Google Identity Services, popup) lấy refresh token rồi lưu lại. */
    public Status connect(Integer userId, String code) {
        if (!isAvailable()) {
            throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, "Máy chủ chưa bật kết nối Google Calendar");
        }
        if (!StringUtils.hasText(code)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Thiếu mã uỷ quyền Google");
        }
        JsonNode token;
        try {
            token = postForm(tokenUrl, form(
                    "code", code,
                    "client_id", clientId,
                    "client_secret", clientSecret,
                    "redirect_uri", "postmessage",
                    "grant_type", "authorization_code"));
        } catch (HttpClientErrorException ex) {
            log.warn("Google token exchange failed for user {}: {}", userId, ex.getResponseBodyAsString());
            throw new AppException(HttpStatus.BAD_REQUEST, "Google từ chối kết nối, vui lòng thử lại");
        }
        if (!token.path("scope").asText("").contains(CALENDAR_SCOPE)) {
            throw new AppException(HttpStatus.BAD_REQUEST,
                    "Bạn cần tích chọn quyền \"Xem và chỉnh sửa sự kiện\" để ParkSmart thêm lịch gửi xe");
        }
        String refresh = token.path("refresh_token").asText(null);
        GoogleCalendarLink existing = findLink(userId);
        if (!StringUtils.hasText(refresh) && existing == null) {
            // Google chỉ cấp refresh token ở lần đồng ý đầu tiên; quyền cũ còn sót thì thu hồi để lần sau cấp lại.
            revokeQuietly(token.path("access_token").asText(null));
            throw new AppException(HttpStatus.CONFLICT, "Google chưa cấp quyền lâu dài, vui lòng bấm kết nối lại một lần nữa");
        }
        GoogleCalendarLink link = existing != null ? existing : GoogleCalendarLink.builder().userId(userId).build();
        if (StringUtils.hasText(refresh)) {
            link.setRefreshTokenEnc(encrypt(refresh));
        }
        link.setGoogleEmail(emailFromIdToken(token.path("id_token").asText(null)));
        link.setConnectedAt(LocalDateTime.now());
        links.save(link);
        String access = token.path("access_token").asText(null);
        if (access != null) {
            accessTokens.put(userId, new AccessToken(access, Instant.now().plusSeconds(token.path("expires_in").asLong(3000) - 60)));
        }
        return status(userId);
    }

    /** Ngắt kết nối: thu hồi quyền phía Google rồi xoá token. Các lịch đã tạo vẫn nằm trong lịch của khách. */
    public Status disconnect(Integer userId) {
        GoogleCalendarLink link = findLink(userId);
        if (link != null) {
            String refresh = decrypt(link.getRefreshTokenEnc());
            revokeQuietly(refresh);
            links.delete(link);
        }
        accessTokens.remove(userId);
        return status(userId);
    }

    /**
     * Tạo (hoặc cập nhật) sự kiện gửi xe trong lịch chính của khách. Mã sự kiện cố định theo booking
     * nên gọi lại (gửi lại QR) không tạo trùng. Trả về true khi lịch đã có trên Google Calendar.
     */
    public boolean upsertBookingEvent(Integer userId, Booking booking, int reminderMinutes, String bookingsUrl) {
        if (!isAvailable() || booking == null || booking.getBookingStartTime() == null) {
            return false;
        }
        try {
            String access = accessToken(userId);
            if (access == null) {
                return false;
            }
            Map<String, Object> body = eventBody(booking, reminderMinutes, bookingsUrl);
            String id = eventId(booking);
            try {
                http.post().uri(eventsUrl)
                        .header("Authorization", "Bearer " + access)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve().toBodilessEntity();
            } catch (HttpClientErrorException.Conflict exists) {
                http.put().uri(eventsUrl + "/" + id)
                        .header("Authorization", "Bearer " + access)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve().toBodilessEntity();
            }
            log.info("Booking #{} added to Google Calendar of user {}", booking.getId(), userId);
            return true;
        } catch (RestClientException | IllegalStateException ex) {
            log.warn("Cannot add booking #{} to Google Calendar of user {}", booking.getId(), userId, ex);
            return false;
        }
    }

    /** Khách huỷ chỗ: xoá sự kiện khỏi lịch (không có hoặc đã xoá thì bỏ qua). */
    public void removeBookingEvent(Integer userId, Booking booking) {
        if (!isAvailable() || booking == null) {
            return;
        }
        try {
            String access = accessToken(userId);
            if (access == null) {
                return;
            }
            http.delete().uri(eventsUrl + "/" + eventId(booking))
                    .header("Authorization", "Bearer " + access)
                    .retrieve().toBodilessEntity();
            log.info("Booking #{} removed from Google Calendar of user {}", booking.getId(), userId);
        } catch (HttpClientErrorException.NotFound | HttpClientErrorException.Gone ignored) {
            // khách đã tự xoá trong lịch
        } catch (RestClientException | IllegalStateException ex) {
            log.warn("Cannot remove booking #{} from Google Calendar of user {}", booking.getId(), userId, ex);
        }
    }

    /** Mã sự kiện Google (base32hex: 0-9, a-v), cố định theo booking, kèm thời điểm tạo để DB khác không đè nhau. */
    public static String eventId(Booking booking) {
        StringBuilder id = new StringBuilder("parksmart").append(booking.getId());
        if (booking.getReservedAt() != null) {
            id.append('c').append(booking.getReservedAt().toEpochSecond(ZoneOffset.UTC));
        }
        return id.toString();
    }

    static Map<String, Object> eventBody(Booking booking, int reminderMinutes, String bookingsUrl) {
        BookingCalendarUtil.Event e = BookingCalendarUtil.eventFor(booking, bookingsUrl);
        String zone = BookingCalendarUtil.PARKING_ZONE.getId();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", eventId(booking));
        body.put("status", "confirmed");
        body.put("summary", e.title());
        body.put("location", e.location());
        body.put("description", e.details());
        body.put("start", Map.of("dateTime", e.start().format(LOCAL), "timeZone", zone));
        body.put("end", Map.of("dateTime", e.end().format(LOCAL), "timeZone", zone));
        body.put("reminders", Map.of(
                "useDefault", false,
                "overrides", reminderMinutes > 0 ? List.of(Map.of("method", "popup", "minutes", reminderMinutes)) : List.of()));
        if (StringUtils.hasText(bookingsUrl)) {
            body.put("source", Map.of("title", "ParkSmart", "url", bookingsUrl));
        }
        return body;
    }

    private String accessToken(Integer userId) {
        AccessToken cached = accessTokens.get(userId);
        if (cached != null && cached.expiresAt().isAfter(Instant.now())) {
            return cached.value();
        }
        GoogleCalendarLink link = findLink(userId);
        if (link == null) {
            return null;
        }
        String refresh = decrypt(link.getRefreshTokenEnc());
        if (refresh == null) {
            links.delete(link);
            return null;
        }
        try {
            JsonNode token = postForm(tokenUrl, form(
                    "refresh_token", refresh,
                    "client_id", clientId,
                    "client_secret", clientSecret,
                    "grant_type", "refresh_token"));
            String access = token.path("access_token").asText(null);
            accessTokens.put(userId, new AccessToken(access, Instant.now().plusSeconds(token.path("expires_in").asLong(3000) - 60)));
            return access;
        } catch (HttpClientErrorException ex) {
            if (ex.getResponseBodyAsString().contains("invalid_grant")) {
                // Khách đã gỡ quyền ParkSmart trong tài khoản Google: coi như ngắt kết nối.
                log.info("Google Calendar access revoked by user {}, unlinking", userId);
                links.delete(link);
                return null;
            }
            throw ex;
        }
    }

    private JsonNode postForm(String url, MultiValueMap<String, String> form) {
        String raw = http.post().uri(url)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve().body(String.class);
        try {
            return json.readTree(raw == null ? "{}" : raw);
        } catch (Exception ex) {
            throw new IllegalStateException("Unexpected Google response", ex);
        }
    }

    private void revokeQuietly(String token) {
        if (!StringUtils.hasText(token)) {
            return;
        }
        try {
            http.post().uri(revokeUrl)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form("token", token))
                    .retrieve().toBodilessEntity();
        } catch (RestClientException ex) {
            log.info("Google token revoke failed (ignored): {}", ex.getMessage());
        }
    }

    private GoogleCalendarLink findLink(Integer userId) {
        if (userId == null) {
            return null;
        }
        try {
            return links.findById(userId).orElse(null);
        } catch (RuntimeException ex) {
            log.warn("Cannot read Google Calendar link of user {}", userId, ex);
            return null;
        }
    }

    /** id_token đến thẳng từ Google qua HTTPS trong phản hồi đổi mã, nên chỉ cần đọc email trong đó. */
    private String emailFromIdToken(String idToken) {
        if (!StringUtils.hasText(idToken) || idToken.split("\\.").length < 2) {
            return null;
        }
        try {
            byte[] payload = Base64.getUrlDecoder().decode(idToken.split("\\.")[1]);
            return json.readTree(payload).path("email").asText(null);
        } catch (Exception ex) {
            return null;
        }
    }

    private static MultiValueMap<String, String> form(String... kv) {
        MultiValueMap<String, String> map = new LinkedMultiValueMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            map.add(kv[i], kv[i + 1]);
        }
        return map;
    }

    String encrypt(String plain) {
        try {
            byte[] iv = new byte[12];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, tokenKey, new GCMParameterSpec(128, iv));
            byte[] ct = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(iv.length + ct.length).put(iv).put(ct).array());
        } catch (Exception ex) {
            throw new IllegalStateException("Cannot encrypt token", ex);
        }
    }

    /** null khi không giải mã được (ví dụ đã đổi JWT secret): khách chỉ cần kết nối lại. */
    String decrypt(String stored) {
        try {
            byte[] all = Base64.getDecoder().decode(stored);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, tokenKey, new GCMParameterSpec(128, all, 0, 12));
            return new String(cipher.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            log.warn("Cannot decrypt Google Calendar token, user must reconnect");
            return null;
        }
    }

    private static byte[] sha256(byte[] in) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(in);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
