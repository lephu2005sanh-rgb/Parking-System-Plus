package com.swp391.parking.util;

import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.Floor;
import com.swp391.parking.entity.ParkingBuilding;
import com.swp391.parking.entity.ParkingSlot;
import com.swp391.parking.entity.Vehicle;
import com.swp391.parking.entity.Zone;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;

class BookingCalendarUtilTest {

    private static Booking booking() {
        ParkingBuilding building = new ParkingBuilding();
        building.setName("FPT HCM");
        building.setAddress("Lô E2a-7, Đường D1, Khu Công nghệ cao, TP. Thủ Đức");
        Floor floor = new Floor();
        floor.setBuilding(building);
        Zone zone = new Zone();
        zone.setFloor(floor);
        ParkingSlot slot = new ParkingSlot();
        slot.setSlotCode("A-01");
        slot.setZone(zone);
        Vehicle vehicle = new Vehicle();
        vehicle.setLicensePlate("51A-123.45");

        Booking b = new Booking();
        b.setId(42L);
        b.setSlot(slot);
        b.setVehicle(vehicle);
        b.setBookingStartTime(LocalDateTime.of(2026, 12, 20, 8, 30));
        b.setBookingEndTime(LocalDateTime.of(2026, 12, 20, 11, 0));
        return b;
    }

    @Test
    void icsHasUtcTimesReminderAndEscapedText() {
        var e = BookingCalendarUtil.eventFor(booking(), "http://localhost:5173/account/trips");
        String ics = BookingCalendarUtil.toIcs(e, LocalDateTime.of(2026, 12, 14, 9, 0));
        String unfolded = ics.replace("\r\n ", "");

        assertThat(ics).startsWith("BEGIN:VCALENDAR\r\n").endsWith("END:VCALENDAR\r\n");
        // 08:30 giờ VN = 01:30 UTC
        assertThat(unfolded).contains("DTSTART:20261220T013000Z", "DTEND:20261220T040000Z",
                "UID:booking-42@parksmart", "TRIGGER:-PT30M", "SUMMARY:Gửi xe ParkSmart – ô A-01",
                "LOCATION:FPT HCM\\, Lô E2a-7\\, Đường D1");
        // Không dòng nào vượt 75 byte
        for (String line : ics.split("\r\n")) {
            assertThat(line.getBytes(StandardCharsets.UTF_8).length).isLessThanOrEqualTo(75);
        }
    }

    @Test
    void inviteUsesCustomerReminderOrNone() {
        var e = BookingCalendarUtil.eventFor(booking(), null);
        LocalDateTime now = LocalDateTime.of(2026, 12, 14, 9, 0);
        String hour = BookingCalendarUtil.toInvite(e, now, "noreply@x.test", "khach@x.test", "A", 60).replace("\r\n ", "");
        assertThat(hour).contains("METHOD:REQUEST", "TRIGGER:-PT60M", "mailto:khach@x.test");
        String none = BookingCalendarUtil.toInvite(e, now, "noreply@x.test", "khach@x.test", "A", 0);
        assertThat(none).doesNotContain("VALARM");
    }

    @Test
    void missingEndAndLocationFallBack() {
        Booking b = booking();
        b.setSlot(null);
        b.setBookingEndTime(null);
        var e = BookingCalendarUtil.eventFor(b, null);
        assertThat(e.location()).isEqualTo("ParkSmart");
        assertThat(e.end()).isEqualTo(b.getBookingStartTime().plusHours(1));
    }
}
