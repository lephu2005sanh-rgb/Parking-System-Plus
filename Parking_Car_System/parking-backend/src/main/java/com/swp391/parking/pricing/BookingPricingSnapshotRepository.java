package com.swp391.parking.pricing;

import org.springframework.data.jpa.repository.JpaRepository;

public interface BookingPricingSnapshotRepository extends JpaRepository<BookingPricingSnapshot, Long> {
}
