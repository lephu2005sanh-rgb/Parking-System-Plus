package com.swp391.parking.pricing;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Tạo các bảng của quy tắc giá nếu DB chưa có (ddl-auto: none). Giống hệt docs/pricing-rules-migration.sql. */
@Slf4j
@Component
@Profile("!test")
@RequiredArgsConstructor
public class PricingRuleSchema implements ApplicationRunner {

    static final String[] DDL = {
            """
            CREATE TABLE IF NOT EXISTS pricing_rule (
              id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
              building_id BIGINT NULL,
              building_key BIGINT NOT NULL DEFAULT 0,
              rule_key VARCHAR(40) NOT NULL,
              enabled BOOLEAN NOT NULL,
              params_json TEXT NULL,
              updated_by BIGINT NULL,
              updated_at DATETIME NULL,
              CONSTRAINT uq_pricing_rule UNIQUE (building_key, rule_key)
            )""",
            """
            CREATE TABLE IF NOT EXISTS booking_pricing_snapshot (
              booking_id BIGINT NOT NULL PRIMARY KEY,
              prepay_mode VARCHAR(20) NOT NULL,
              booked_fee DECIMAL(12,2) NULL,
              prepaid_amount DECIMAL(12,2) NULL,
              hourly_rate DECIMAL(12,2) NULL,
              rules_json TEXT NULL,
              created_at DATETIME NULL
            )""",
            """
            CREATE TABLE IF NOT EXISTS booking_settlement (
              id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
              booking_id BIGINT NOT NULL,
              kind VARCHAR(20) NOT NULL,
              paid_amount DECIMAL(12,2) NULL,
              refund_percent INT NULL,
              refund_amount DECIMAL(12,2) NULL,
              reason VARCHAR(255) NULL,
              created_at DATETIME NULL,
              INDEX idx_booking_settlement_booking (booking_id)
            )"""
    };

    private final JdbcTemplate jdbc;

    @Override
    public void run(ApplicationArguments args) {
        for (String ddl : DDL) {
            try {
                jdbc.execute(ddl);
            } catch (RuntimeException ex) {
                log.warn("Cannot ensure pricing rule table; pricing falls back to code defaults", ex);
            }
        }
    }
}
