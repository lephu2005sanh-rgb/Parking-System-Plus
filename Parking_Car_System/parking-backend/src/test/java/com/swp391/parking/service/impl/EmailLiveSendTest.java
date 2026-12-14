package com.swp391.parking.service.impl;

import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.Floor;
import com.swp391.parking.entity.NotificationSetting;
import com.swp391.parking.entity.ParkingBuilding;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.User;
import com.swp391.parking.entity.Vehicle;
import com.swp391.parking.entity.Zone;
import com.swp391.parking.service.NotificationSettingService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Properties;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Gửi THẬT một email xác nhận booking (kèm lời mời lịch) qua SMTP để kiểm tra bằng hộp thư thật.
 * Chỉ chạy khi đặt MAIL_TEST_TO (cùng MAIL_USERNAME, MAIL_PASSWORD = Gmail App Password), ví dụ:
 *   MAIL_TEST_TO=ban@gmail.com ./mvnw test -Dtest=EmailLiveSendTest
 * Có thể đặt MAIL_TEST_REMINDER (phút, mặc định 30) và MAIL_TEST_CALENDAR=false để thử khi tắt lịch.
 */
@EnabledIfEnvironmentVariable(named = "MAIL_TEST_TO", matches = ".+@.+")
class EmailLiveSendTest {

    @Test
    void sendRealBookingEmail() throws Exception {
        String from = System.getenv("MAIL_USERNAME");
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(System.getenv().getOrDefault("MAIL_HOST", "smtp.gmail.com"));
        sender.setPort(Integer.parseInt(System.getenv().getOrDefault("MAIL_PORT", "587")));
        sender.setUsername(from);
        sender.setPassword(System.getenv("MAIL_PASSWORD"));
        Properties p = sender.getJavaMailProperties();
        p.put("mail.smtp.auth", "true");
        p.put("mail.smtp.starttls.enable", "true");
        // sendBookingQrEmail nuốt lỗi gửi (chỉ ghi log), nên kiểm tra đăng nhập SMTP trước để test báo lỗi rõ.
        sender.testConnection();

        NotificationSetting prefs = NotificationSetting.defaults(1);
        prefs.setReminderMinutes(Integer.parseInt(System.getenv().getOrDefault("MAIL_TEST_REMINDER", "30")));
        prefs.setCalendarInvite(!"false".equalsIgnoreCase(System.getenv("MAIL_TEST_CALENDAR")));
        NotificationSettingService settings = mock(NotificationSettingService.class);
        when(settings.forUser(any())).thenReturn(prefs);

        EmailService service = new EmailService(sender, settings);
        ReflectionTestUtils.setField(service, "mailUsername", from);
        ReflectionTestUtils.setField(service, "frontendBaseUrl", "http://localhost:5173");

        ParkingBuilding building = new ParkingBuilding();
        building.setName("FPT HCM");
        building.setAddress("Lô E2a-7, Đường D1, Khu Công nghệ cao, TP. Thủ Đức, TP. Hồ Chí Minh");
        Floor floor = new Floor();
        floor.setBuilding(building);
        Zone zone = new Zone();
        zone.setFloor(floor);
        ParkingSlot slot = new ParkingSlot();
        slot.setSlotCode("A-01");
        slot.setZone(zone);
        Vehicle vehicle = new Vehicle();
        vehicle.setLicensePlate("51A-123.45");

        LocalDateTime start = LocalDateTime.now().plusHours(2).withSecond(0).withNano(0);
        Booking booking = new Booking();
        booking.setId(900001L);
        booking.setSlot(slot);
        booking.setVehicle(vehicle);
        booking.setQrToken("TEST-QR-" + System.currentTimeMillis());
        booking.setBookingStartTime(start);
        booking.setBookingEndTime(start.plusHours(2));
        booking.setDepositAmount(new BigDecimal("15000"));

        User user = new User();
        user.setUserId(1);
        user.setEmail(System.getenv("MAIL_TEST_TO"));
        user.setFullName("Khách thử nghiệm");

        service.sendBookingQrEmail(user, booking);
    }
}
