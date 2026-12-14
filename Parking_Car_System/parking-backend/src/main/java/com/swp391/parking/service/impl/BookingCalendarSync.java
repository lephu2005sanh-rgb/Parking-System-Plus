package com.swp391.parking.service.impl;

import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.NotificationSetting;
import com.swp391.parking.entity.User;
import com.swp391.parking.service.GoogleCalendarService;
import com.swp391.parking.service.NotificationSettingService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Lịch gửi xe theo cài đặt của khách (web/app): đã bật "Tự thêm vào lịch" và đã kết nối Google Calendar
 * thì khách thanh toán xong là sự kiện có ngay trong lịch, không hỏi gì. Độc lập với email xác nhận.
 */
@Component
@RequiredArgsConstructor
public class BookingCalendarSync {

    private final NotificationSettingService notificationSettings;
    private final GoogleCalendarService googleCalendar;

    @Value("${app.frontend-base-url:http://localhost:5173}")
    private String frontendBaseUrl;

    /** true khi lịch đã nằm trong Google Calendar của khách (email không cần kèm file lịch nữa). */
    public boolean addPaidBooking(User user, Booking booking) {
        if (user == null || booking == null) {
            return false;
        }
        NotificationSetting prefs = notificationSettings.forUser(user.getUserId());
        if (!prefs.isCalendarInvite()) {
            return false;
        }
        return googleCalendar.upsertBookingEvent(user.getUserId(), booking, prefs.getReminderMinutes(), tripsUrl());
    }

    public void removeCancelledBooking(Booking booking) {
        if (booking == null || booking.getUserId() == null) {
            return;
        }
        googleCalendar.removeBookingEvent(booking.getUserId().intValue(), booking);
    }

    private String tripsUrl() {
        String base = frontendBaseUrl == null ? "" : frontendBaseUrl.replaceAll("/+$", "");
        return base + "/account/trips";
    }
}
