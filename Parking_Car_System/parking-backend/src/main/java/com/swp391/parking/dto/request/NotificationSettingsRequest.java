package com.swp391.parking.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class NotificationSettingsRequest {
    @NotNull
    private Boolean emailBooking;
    @NotNull
    private Boolean emailReceipt;
    @NotNull
    private Boolean calendarInvite;
    /** 0 (không nhắc), 15, 30, 60 hoặc 120. */
    @NotNull
    private Integer reminderMinutes;
}
