package com.swp391.parking.pricing;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Ghi đè 1 quy tắc giá: building_id null = áp dụng chung, có giá trị = riêng toà nhà đó. */
@Entity
@Table(name = "pricing_rule",
        uniqueConstraints = @UniqueConstraint(name = "uq_pricing_rule", columnNames = {"building_key", "rule_key"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PricingRule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private Long id;

    @Column(name = "building_id")
    private Long buildingId;

    /** buildingId hoặc 0 khi áp dụng chung — để ràng buộc unique hoạt động (MySQL cho phép nhiều NULL). */
    @Column(name = "building_key", nullable = false)
    private Long buildingKey;

    @Column(name = "rule_key", nullable = false, length = 40)
    private String ruleKey;

    @Column(name = "enabled", nullable = false)
    private Boolean enabled;

    @Column(name = "params_json", columnDefinition = "TEXT")
    private String paramsJson;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
