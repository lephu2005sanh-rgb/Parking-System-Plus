package com.swp391.parking.service.impl;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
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

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Ảnh QR trong email phải được tạo trên server và nhúng vào email, không lấy từ dịch vụ ngoài. */
class EmailServiceQrImageTest {

    private static final String TOKEN = "eyJhbGciOiJIUzI1NiJ9.eyJib29raW5nSWQiOjQyLCJwbGF0ZSI6IjUxQS0xMjMuNDUiLCJleHAiOjE3OTk5OTk5OTl9.abcDEF123_-xyz";


    private String sendBookingEmail(boolean calendar) throws Exception {
        JavaMailSender sender = mock(JavaMailSender.class);
        NotificationSettingService settings = mock(NotificationSettingService.class);
        NotificationSetting prefs = NotificationSetting.defaults(7);
        prefs.setCalendarInvite(calendar);
        when(sender.createMimeMessage()).thenAnswer(i -> new MimeMessage(Session.getInstance(new Properties())));
        when(settings.forUser(any())).thenReturn(prefs);
        EmailService service = new EmailService(sender, settings);
        ReflectionTestUtils.setField(service, "mailUsername", "noreply@parksmart.test");
        ReflectionTestUtils.setField(service, "frontendBaseUrl", "http://localhost:5173");

        User user = new User();
        user.setUserId(7);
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
        booking.setQrToken(TOKEN);
        booking.setBookingStartTime(LocalDateTime.of(2026, 12, 20, 8, 30));
        booking.setBookingEndTime(LocalDateTime.of(2026, 12, 20, 11, 0));

        service.sendBookingQrEmail(user, booking);

        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(sent.capture());
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        sent.getValue().writeTo(out);
        return out.toString(StandardCharsets.UTF_8);
    }

    @Test
    void qrIsEmbeddedNotFetchedFromThirdParty() throws Exception {
        for (boolean calendar : new boolean[]{true, false}) {
            String raw = sendBookingEmail(calendar);
            assertThat(raw).as("calendar=" + calendar)
                    .contains("multipart/related", "Content-ID: <booking-qr>", "image/png")
                    .doesNotContain("qrserver", "https://api.");
            assertThat(raw.replace("=\r\n", "")).contains("cid:booking-qr");
        }
    }

    @Test
    void qrImageDecodesBackToToken() throws Exception {
        byte[] png = EmailService.qrPng(TOKEN);
        assertThat(png).isNotNull();
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(png));
        int[] pixels = img.getRGB(0, 0, img.getWidth(), img.getHeight(), null, 0, img.getWidth());
        RGBLuminanceSource source = new RGBLuminanceSource(img.getWidth(), img.getHeight(), pixels);
        String decoded = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(source))).getText();
        assertThat(decoded).isEqualTo(TOKEN);
    }
}
