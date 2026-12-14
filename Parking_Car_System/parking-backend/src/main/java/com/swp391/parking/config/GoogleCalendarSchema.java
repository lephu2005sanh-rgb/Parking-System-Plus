package com.swp391.parking.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Tạo bảng user_google_calendar nếu DB chưa có (ddl-auto: none), giống hệt
 * docs/google-calendar-migration.sql, để máy dev nào cũng chạy được ngay.
 */
@Slf4j
@Component
@Profile("!test")
@RequiredArgsConstructor
public class GoogleCalendarSchema implements ApplicationRunner {

    static final String DDL = """
            CREATE TABLE IF NOT EXISTS user_google_calendar (
              user_id INT NOT NULL PRIMARY KEY,
              google_email VARCHAR(255) NULL,
              refresh_token_enc VARCHAR(2048) NOT NULL,
              connected_at DATETIME NOT NULL,
              CONSTRAINT fk_google_calendar_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
            )""";

    private final JdbcTemplate jdbc;

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbc.execute(DDL);
        } catch (RuntimeException ex) {
            log.warn("Cannot ensure table user_google_calendar; Google Calendar sync stays off", ex);
        }
    }
}
