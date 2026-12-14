package com.swp391.parking.util;

import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.ParkingBuilding;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/**
 * Lịch hẹn gửi xe cho khách: file .ics (đính kèm email, mở được bằng Google/Outlook/Apple Calendar)
 * và link "Thêm vào Google Calendar". Có nhắc trước 30 phút (FRS-07).
 * Giờ booking lưu theo giờ Việt Nam (DATETIME không mang múi giờ) nên đổi sang UTC khi ghi ra lịch.
 */
public final class BookingCalendarUtil {

    public static final ZoneId PARKING_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final int REMINDER_MINUTES = 30;
    private static final DateTimeFormatter UTC_STAMP = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'");

    private BookingCalendarUtil() {
    }

    /** Nội dung sự kiện, dùng chung cho .ics và link Google. */
    public record Event(String uid, String title, String location, String details,
                        LocalDateTime start, LocalDateTime end) {
    }

    public static Event eventFor(Booking booking, String bookingsUrl) {
        String slot = booking.getSlot() != null ? booking.getSlot().getSlotCode() : null;
        ParkingBuilding building = buildingOf(booking);
        String plate = booking.getVehicle() != null ? booking.getVehicle().getLicensePlate() : null;

        String title = "Gửi xe ParkSmart" + (slot != null ? " – ô " + slot : "");
        String location = building == null ? "ParkSmart"
                : join(", ", building.getName(), building.getAddress());
        StringBuilder details = new StringBuilder("Booking #").append(booking.getId());
        if (plate != null) details.append(" · Biển số ").append(plate);
        if (slot != null) details.append(" · Ô ").append(slot);
        details.append("\nĐưa mã QR trong email xác nhận cho cổng khi vào bãi.");
        if (bookingsUrl != null) details.append("\nXem booking: ").append(bookingsUrl);

        LocalDateTime start = booking.getBookingStartTime();
        LocalDateTime end = booking.getBookingEndTime() != null ? booking.getBookingEndTime()
                : (start != null ? start.plusHours(1) : null);
        return new Event("booking-" + booking.getId() + "@parksmart", title, location, details.toString(), start, end);
    }

    /** File iCalendar (RFC 5545) một sự kiện, có nhắc trước {@link #REMINDER_MINUTES} phút. */
    public static String toIcs(Event e, LocalDateTime now) {
        return build(e, now, null, null, null);
    }

    /**
     * Lời mời lịch (iMIP, METHOD:REQUEST) gửi kèm email: Gmail/Outlook tự thêm sự kiện vào lịch của khách
     * khi nhận mail, khách không phải bấm gì. Khách đã thanh toán nên ghi sẵn PARTSTAT=ACCEPTED, không hỏi RSVP.
     */
    public static String toInvite(Event e, LocalDateTime now, String organizerEmail,
                                  String attendeeEmail, String attendeeName) {
        return build(e, now, organizerEmail, attendeeEmail, attendeeName);
    }

    private static String build(Event e, LocalDateTime now, String organizerEmail,
                                String attendeeEmail, String attendeeName) {
        boolean invite = organizerEmail != null && attendeeEmail != null;
        StringBuilder sb = new StringBuilder();
        line(sb, "BEGIN:VCALENDAR");
        line(sb, "VERSION:2.0");
        line(sb, "PRODID:-//ParkSmart//Booking//VI");
        line(sb, "CALSCALE:GREGORIAN");
        line(sb, invite ? "METHOD:REQUEST" : "METHOD:PUBLISH");
        line(sb, "BEGIN:VEVENT");
        line(sb, "UID:" + e.uid());
        line(sb, "DTSTAMP:" + utc(now));
        line(sb, "DTSTART:" + utc(e.start()));
        line(sb, "DTEND:" + utc(e.end()));
        line(sb, "SUMMARY:" + text(e.title()));
        line(sb, "LOCATION:" + text(e.location()));
        line(sb, "DESCRIPTION:" + text(e.details()));
        if (invite) {
            line(sb, "SEQUENCE:0");
            line(sb, "STATUS:CONFIRMED");
            line(sb, "TRANSP:OPAQUE");
            line(sb, "ORGANIZER;CN=ParkSmart:mailto:" + organizerEmail);
            line(sb, "ATTENDEE;CN=" + param(attendeeName != null ? attendeeName : attendeeEmail)
                    + ";ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:" + attendeeEmail);
        }
        line(sb, "BEGIN:VALARM");
        line(sb, "ACTION:DISPLAY");
        line(sb, "DESCRIPTION:" + text(e.title()));
        line(sb, "TRIGGER:-PT" + REMINDER_MINUTES + "M");
        line(sb, "END:VALARM");
        line(sb, "END:VEVENT");
        line(sb, "END:VCALENDAR");
        return sb.toString();
    }

    /** Link mở Google Calendar với sự kiện điền sẵn (khách bấm Lưu là xong). */
    public static String googleCalendarUrl(Event e) {
        return "https://calendar.google.com/calendar/render?action=TEMPLATE"
                + "&text=" + enc(e.title())
                + "&dates=" + utc(e.start()) + "/" + utc(e.end())
                + "&details=" + enc(e.details())
                + "&location=" + enc(e.location())
                + "&ctz=" + enc(PARKING_ZONE.getId());
    }

    private static ParkingBuilding buildingOf(Booking b) {
        if (b.getSlot() == null || b.getSlot().getZone() == null || b.getSlot().getZone().getFloor() == null) {
            return null;
        }
        return b.getSlot().getZone().getFloor().getBuilding();
    }

    private static String utc(LocalDateTime t) {
        return t.atZone(PARKING_ZONE).withZoneSameInstant(ZoneOffset.UTC).format(UTC_STAMP);
    }

    /** Giá trị tham số (CN=...): bỏ ký tự phá cú pháp, bọc ngoặc kép. */
    private static String param(String s) {
        return "\"" + (s == null ? "" : s.replaceAll("[\"\\r\\n;:,]", " ").trim()) + "\"";
    }

    /** Escape kiểu TEXT của iCalendar. */
    private static String text(String s) {
        return (s == null ? "" : s)
                .replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
                .replace("\r\n", "\\n").replace("\n", "\\n");
    }

    /** Dòng kết thúc CRLF, gập ở 75 byte UTF-8 (không cắt giữa một ký tự). */
    private static void line(StringBuilder sb, String content) {
        int bytes = 0;
        int limit = 75;
        for (int i = 0; i < content.length(); ) {
            int cp = content.codePointAt(i);
            int len = new String(Character.toChars(cp)).getBytes(StandardCharsets.UTF_8).length;
            if (bytes + len > limit) {
                sb.append("\r\n ");
                bytes = 1;
                limit = 75;
            }
            sb.appendCodePoint(cp);
            bytes += len;
            i += Character.charCount(cp);
        }
        sb.append("\r\n");
    }

    private static String enc(String s) {
        return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
    }

    private static String join(String sep, String... parts) {
        StringBuilder sb = new StringBuilder();
        for (String p : parts) {
            if (p == null || p.isBlank()) continue;
            if (!sb.isEmpty()) sb.append(sep);
            sb.append(p.trim());
        }
        return sb.isEmpty() ? "ParkSmart" : sb.toString();
    }
}
