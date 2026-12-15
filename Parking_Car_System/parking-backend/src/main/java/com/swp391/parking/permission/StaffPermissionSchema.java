package com.swp391.parking.permission;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Tạo bảng staff_permission nếu DB chưa có (ddl-auto: none). Giống hệt docs/staff-permission-migration.sql. */
@Slf4j
@Component
@Profile("!test")
@RequiredArgsConstructor
public class StaffPermissionSchema implements ApplicationRunner {

    static final String DDL = """
            CREATE TABLE IF NOT EXISTS staff_permission (
              user_id INT NOT NULL,
              permission VARCHAR(40) NOT NULL,
              granted BOOLEAN NOT NULL,
              updated_by INT NULL,
              updated_at DATETIME NULL,
              PRIMARY KEY (user_id, permission),
              CONSTRAINT fk_staff_permission_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
            )""";

    private final JdbcTemplate jdbc;

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbc.execute(DDL);
        } catch (RuntimeException ex) {
            log.warn("Cannot ensure table staff_permission; staff permissions fall back to defaults", ex);
        }
    }
}
