package com.swp391.parking.service.impl;

import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.User;
import com.swp391.parking.entity.Vehicle;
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
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Email xác nhận booking phải là lời mời lịch để Gmail/Outlook tự thêm vào lịch của khách. */
class EmailServiceCalendarInviteTest {

    @Test
    void confirmedBookingEmailCarriesCalendarInvitation() throws Exception {
        JavaMailSender sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenAnswer(i -> new MimeMessage(Session.getInstance(new Properties())));
        EmailService service = new EmailService(sender);
        ReflectionTestUtils.setField(service, "mailUsername", "noreply@parksmart.test");
        ReflectionTestUtils.setField(service, "frontendBaseUrl", "http://localhost:5173");

        User user = new User();
        user.setEmail("khach@example.com");
        user.setFullName("Nguyễn Văn A");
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

        service.sendBookingQrEmail(user, booking);

        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(sent.capture());
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        sent.getValue().writeTo(out);
        String raw = out.toString(StandardCharsets.US_ASCII);

        assertThat(raw).contains("multipart/mixed", "multipart/alternative",
                "text/calendar; charset=UTF-8; method=REQUEST", "parksmart-booking.ics");

        // Giải mã phần lịch (base64) và kiểm tra nội dung lời mời
        Matcher m = Pattern.compile("method=REQUEST\\r\\nContent-Transfer-Encoding: base64\\r\\n\\r\\n([A-Za-z0-9+/=\\r\\n]+?)\\r\\n--")
                .matcher(raw);
        assertThat(m.find()).as("calendar part").isTrue();
        String ics = new String(Base64.getMimeDecoder().decode(m.group(1)), StandardCharsets.UTF_8).replace("\r\n ", "");
        assertThat(ics).contains("METHOD:REQUEST", "DTSTART:20261220T013000Z",
                "ORGANIZER;CN=ParkSmart:mailto:noreply@parksmart.test",
                "PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:khach@example.com", "TRIGGER:-PT30M");
    }
}
