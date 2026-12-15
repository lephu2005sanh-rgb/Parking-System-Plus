package com.swp391.parking.layout;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Tạo bảng floor_layout nếu DB chưa có (ddl-auto: none). Giống hệt docs/floor-layout-migration.sql. */
@Slf4j
@Component
@Profile("!test")
@RequiredArgsConstructor
public class FloorLayoutSchema implements ApplicationRunner {

    static final String DDL = """
            CREATE TABLE IF NOT EXISTS floor_layout (
              floor_id INT NOT NULL,
              layout_json LONGTEXT NOT NULL,
              source_name VARCHAR(255) NULL,
              slot_count INT NOT NULL,
              updated_by INT NULL,
              updated_at DATETIME NULL,
              PRIMARY KEY (floor_id),
              CONSTRAINT fk_floor_layout_floor FOREIGN KEY (floor_id) REFERENCES floor (floor_id) ON DELETE CASCADE
            )""";

    private final JdbcTemplate jdbc;

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbc.execute(DDL);
        } catch (RuntimeException ex) {
            log.warn("Cannot ensure table floor_layout; CAD layout import is unavailable", ex);
        }
    }
}
