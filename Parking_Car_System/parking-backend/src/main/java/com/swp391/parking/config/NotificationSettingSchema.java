package com.swp391.parking.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Tạo bảng user_notification_settings nếu DB chưa có (ddl-auto: none), để mọi máy dev không phải tự chạy
 * docs/notification-settings-migration.sql. Câu lệnh idempotent, giống hệt file migration.
 */
@Slf4j
@Component
@Profile("!test")
@RequiredArgsConstructor
public class NotificationSettingSchema implements ApplicationRunner {

    static final String DDL = """
            CREATE TABLE IF NOT EXISTS user_notification_settings (
              user_id INT NOT NULL PRIMARY KEY,
              email_booking BOOLEAN NOT NULL DEFAULT TRUE,
              email_receipt BOOLEAN NOT NULL DEFAULT TRUE,
              calendar_invite BOOLEAN NOT NULL DEFAULT TRUE,
              reminder_minutes INT NOT NULL DEFAULT 30,
              updated_at DATETIME NULL,
              CONSTRAINT fk_notification_settings_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
            )""";

    private final JdbcTemplate jdbc;

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbc.execute(DDL);
        } catch (RuntimeException ex) {
            log.warn("Cannot ensure table user_notification_settings; notification settings fall back to defaults", ex);
        }
    }
}
