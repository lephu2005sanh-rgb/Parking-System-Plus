package com.swp391.parking.service.impl;

import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.NotificationSetting;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.User;
import com.swp391.parking.entity.Vehicle;
import com.swp391.parking.service.NotificationSettingService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.Properties;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Email xác nhận booking phải là lời mời lịch để Gmail/Outlook tự thêm vào lịch của khách. */
class EmailServiceCalendarInviteTest {

    private final JavaMailSender sender = mock(JavaMailSender.class);
    private final NotificationSettingService settings = mock(NotificationSettingService.class);

    private EmailService service(NotificationSetting prefs) {
        when(sender.createMimeMessage()).thenAnswer(i -> new MimeMessage(Session.getInstance(new Properties())));
        when(settings.forUser(any())).thenReturn(prefs);
        EmailService service = new EmailService(sender, settings);
        ReflectionTestUtils.setField(service, "mailUsername", "noreply@parksmart.test");
        ReflectionTestUtils.setField(service, "frontendBaseUrl", "http://localhost:5173");
        return service;
    }

    private static User user() {
        User user = new User();
        user.setUserId(7);
        user.setEmail("khach@example.com");
        user.setFullName("Nguyễn Văn A");
        return user;
    }

    private static Booking booking() {
        ParkingSlot slot = new ParkingSlot();
        slot.setSlotCode("A-01");
        Vehicle vehicle = new Vehicle();
        vehicle.setLicensePlate("51A-123.45");
        Booking booking = new Booking();
        booking.setId(42L);
        booking.setSlot(slot);
        booking.setVehicle(vehicle);
        booking.setQrToken("qr-token");
        booking.setBookingStartTime(LocalDateTime.of(2026, 12, 20, 8, 30));
        booking.setBookingEndTime(LocalDateTime.of(2026, 12, 20, 11, 0));
        return booking;
    }

    private String sentRaw() throws Exception {
        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(sent.capture());
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        sent.getValue().writeTo(out);
        return out.toString(StandardCharsets.US_ASCII);
    }

    @Test
    void calendarOffSendsPlainEmail() throws Exception {
        NotificationSetting prefs = NotificationSetting.defaults(7);
        prefs.setCalendarInvite(false);
        service(prefs).sendBookingQrEmail(user(), booking());
        assertThat(sentRaw()).doesNotContain("text/calendar", "parksmart-booking.ics");
    }

    @Test
    void bookingEmailOffSendsNothing() {
        NotificationSetting prefs = NotificationSetting.defaults(7);
        prefs.setEmailBooking(false);
        service(prefs).sendBookingQrEmail(user(), booking());
        verify(sender, never()).send(any(MimeMessage.class));
    }

    /** Chưa kết nối Google Calendar: kèm tệp lịch thường, không phải lời mời nên không hỏi "có tham gia không". */
    @Test
    void notConnectedAttachesCalendarFileWithoutInvitation() throws Exception {
        NotificationSetting prefs = NotificationSetting.defaults(7);
        prefs.setReminderMinutes(60);
        service(prefs).sendBookingQrEmail(user(), booking(), false);

        String raw = sentRaw();
        assertThat(raw).contains("multipart/mixed", "parksmart-booking.ics")
                .doesNotContain("method=REQUEST", "text/calendar");

        Matcher m = Pattern.compile("filename=parksmart-booking\\.ics\\r\\n\\r\\n([A-Za-z0-9+/=\\r\\n]+?)\\r\\n--")
                .matcher(raw);
        assertThat(m.find()).as("calendar file").isTrue();
        String ics = new String(Base64.getMimeDecoder().decode(m.group(1)), StandardCharsets.UTF_8).replace("\r\n ", "");
        assertThat(ics).contains("METHOD:PUBLISH", "DTSTART:20261220T013000Z", "TRIGGER:-PT60M")
                .doesNotContain("ATTENDEE", "ORGANIZER", "RSVP");
    }

    /** Đã ghi thẳng vào Google Calendar: email chỉ báo lại, không kèm lịch. */
    @Test
    void alreadyOnGoogleCalendarSendsNoCalendar() throws Exception {
        NotificationSetting prefs = NotificationSetting.defaults(7);
        service(prefs).sendBookingQrEmail(user(), booking(), true);
        String raw = sentRaw();
        assertThat(raw).doesNotContain("parksmart-booking.ics", "text/calendar", "method=REQUEST");
    }
}
