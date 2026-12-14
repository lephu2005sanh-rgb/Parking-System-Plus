package com.swp391.parking.dto.response;

import com.swp391.parking.entity.NotificationSetting;

public record NotificationSettingsResponse(boolean emailBooking, boolean emailReceipt,
                                           boolean calendarInvite, int reminderMinutes) {
    public static NotificationSettingsResponse of(NotificationSetting s) {
        return new NotificationSettingsResponse(s.isEmailBooking(), s.isEmailReceipt(),
                s.isCalendarInvite(), s.getReminderMinutes());
    }
}
