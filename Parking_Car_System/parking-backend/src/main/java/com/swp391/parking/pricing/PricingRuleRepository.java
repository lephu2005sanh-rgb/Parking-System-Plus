package com.swp391.parking.pricing;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PricingRuleRepository extends JpaRepository<PricingRule, Long> {
    List<PricingRule> findByBuildingKey(Long buildingKey);

    Optional<PricingRule> findByBuildingKeyAndRuleKey(Long buildingKey, String ruleKey);
}
