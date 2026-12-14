package com.swp391.parking.service;

import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.GoogleCalendarLink;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.Vehicle;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.GoogleCalendarLinkRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/** Ghi lịch thẳng vào Google Calendar: phản hồi của Google được giả lập, không gọi mạng. */
class GoogleCalendarServiceTest {

    private static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final String EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
    private static final String SCOPE = "openid https://www.googleapis.com/auth/userinfo.email " + GoogleCalendarService.CALENDAR_SCOPE;

    private final Map<Integer, GoogleCalendarLink> db = new HashMap<>();
    private MockRestServiceServer google;
    private GoogleCalendarService service;

    @BeforeEach
    void setUp() {
        GoogleCalendarLinkRepository repo = mock(GoogleCalendarLinkRepository.class);
        when(repo.findById(any())).thenAnswer(i -> Optional.ofNullable(db.get((Integer) i.getArgument(0))));
        when(repo.save(any())).thenAnswer(i -> {
            GoogleCalendarLink l = i.getArgument(0);
            db.put(l.getUserId(), l);
            return l;
        });
        doAnswer(i -> db.remove(((GoogleCalendarLink) i.getArgument(0)).getUserId())).when(repo).delete(any());
        RestClient.Builder builder = RestClient.builder();
        google = MockRestServiceServer.bindTo(builder).build();
        service = new GoogleCalendarService(repo, builder, "client-id", "client-secret", "test-jwt-secret");
    }

    private static String idToken(String email) {
        String payload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(("{\"email\":\"" + email + "\"}").getBytes(StandardCharsets.UTF_8));
        return "h." + payload + ".s";
    }

    private static Booking booking() {
        ParkingSlot slot = new ParkingSlot();
        slot.setSlotCode("C-30");
        Vehicle vehicle = new Vehicle();
        vehicle.setLicensePlate("51K-976.89");
        Booking b = new Booking();
        b.setId(29L);
        b.setSlot(slot);
        b.setVehicle(vehicle);
        b.setReservedAt(LocalDateTime.of(2026, 12, 14, 20, 0));
        b.setBookingStartTime(LocalDateTime.of(2026, 12, 20, 8, 30));
        b.setBookingEndTime(LocalDateTime.of(2026, 12, 20, 10, 30));
        return b;
    }

    private void connectUser7() {
        google.expect(requestTo(TOKEN_URL)).andExpect(method(HttpMethod.POST))
                .andExpect(content().formDataContains(Map.of("code", "abc", "redirect_uri", "postmessage",
                        "grant_type", "authorization_code", "client_secret", "client-secret")))
                .andRespond(withSuccess("""
                        {"access_token":"at-1","expires_in":3599,"refresh_token":"rt-1","scope":"%s","id_token":"%s"}
                        """.formatted(SCOPE, idToken("khach@gmail.com")), MediaType.APPLICATION_JSON));
        service.connect(7, "abc");
        google.verify();
        google.reset();
    }

    @Test
    void connectStoresEncryptedRefreshTokenAndEmail() {
        connectUser7();
        GoogleCalendarService.Status s = service.status(7);
        assertThat(s.connected()).isTrue();
        assertThat(s.email()).isEqualTo("khach@gmail.com");
        assertThat(db.get(7).getRefreshTokenEnc()).doesNotContain("rt-1");
        assertThat(service.decrypt(db.get(7).getRefreshTokenEnc())).isEqualTo("rt-1");
        google.verify();
    }

    @Test
    void connectRejectsWhenCalendarPermissionUnticked() {
        google.expect(requestTo(TOKEN_URL)).andRespond(withSuccess(
                "{\"access_token\":\"at\",\"refresh_token\":\"rt\",\"scope\":\"openid email\"}", MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> service.connect(7, "abc")).isInstanceOf(AppException.class)
                .hasMessageContaining("quyền");
        assertThat(db).isEmpty();
    }

    @Test
    void paidBookingIsAddedWithReminderAndVietnamTime() {
        connectUser7();
        google.expect(requestTo(EVENTS_URL)).andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer at-1"))
                .andExpect(jsonPath("$.id").value(GoogleCalendarService.eventId(booking())))
                .andExpect(jsonPath("$.start.dateTime").value("2026-12-20T08:30:00"))
                .andExpect(jsonPath("$.start.timeZone").value("Asia/Ho_Chi_Minh"))
                .andExpect(jsonPath("$.end.dateTime").value("2026-12-20T10:30:00"))
                .andExpect(jsonPath("$.reminders.useDefault").value(false))
                .andExpect(jsonPath("$.reminders.overrides[0].minutes").value(15))
                .andExpect(jsonPath("$.attendees").doesNotExist())
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        assertThat(service.upsertBookingEvent(7, booking(), 15, "http://localhost:5173/account/trips")).isTrue();
        google.verify();
    }

    @Test
    void sendingAgainUpdatesInsteadOfDuplicating() {
        connectUser7();
        String id = GoogleCalendarService.eventId(booking());
        google.expect(requestTo(EVENTS_URL)).andRespond(withStatus(HttpStatus.CONFLICT));
        google.expect(requestTo(EVENTS_URL + "/" + id)).andExpect(method(HttpMethod.PUT))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        assertThat(service.upsertBookingEvent(7, booking(), 30, null)).isTrue();
        google.verify();
    }

    @Test
    void notConnectedDoesNothing() {
        assertThat(service.upsertBookingEvent(8, booking(), 30, null)).isFalse();
        google.verify();
    }

    @Test
    void revokedAccessUnlinksAndFallsBack() {
        connectUser7();
        // hết hạn access token trong bộ nhớ: tạo service mới dùng chung DB
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer google2 = MockRestServiceServer.bindTo(builder).build();
        GoogleCalendarLinkRepository repo = mock(GoogleCalendarLinkRepository.class);
        when(repo.findById(any())).thenAnswer(i -> Optional.ofNullable(db.get((Integer) i.getArgument(0))));
        doAnswer(i -> db.remove(((GoogleCalendarLink) i.getArgument(0)).getUserId())).when(repo).delete(any());
        GoogleCalendarService fresh = new GoogleCalendarService(repo, builder, "client-id", "client-secret", "test-jwt-secret");
        google2.expect(requestTo(TOKEN_URL))
                .andExpect(content().formDataContains(Map.of("grant_type", "refresh_token", "refresh_token", "rt-1")))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST).body("{\"error\":\"invalid_grant\"}").contentType(MediaType.APPLICATION_JSON));

        assertThat(fresh.upsertBookingEvent(7, booking(), 30, null)).isFalse();
        assertThat(db).doesNotContainKey(7);
        google2.verify();
    }

    @Test
    void cancelRemovesEventAndIgnoresMissingOne() {
        connectUser7();
        google.expect(requestTo(EVENTS_URL + "/" + GoogleCalendarService.eventId(booking())))
                .andExpect(method(HttpMethod.DELETE)).andRespond(withStatus(HttpStatus.NOT_FOUND));
        service.removeBookingEvent(7, booking());
        google.verify();
    }

    @Test
    void eventIdUsesOnlyGoogleAllowedCharacters() {
        assertThat(GoogleCalendarService.eventId(booking())).matches("[0-9a-v]{5,1024}");
    }

    @Test
    void featureOffWithoutClientSecret() {
        GoogleCalendarService off = new GoogleCalendarService(mock(GoogleCalendarLinkRepository.class),
                RestClient.builder(), "client-id", "", "test-jwt-secret");
        assertThat(off.isAvailable()).isFalse();
        assertThat(off.status(7).available()).isFalse();
        assertThat(off.upsertBookingEvent(7, booking(), 30, null)).isFalse();
    }
}
