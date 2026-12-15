package com.swp391.parking.pricing;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BookingSettlementRepository extends JpaRepository<BookingSettlement, Long> {
    List<BookingSettlement> findByBookingIdOrderByIdDesc(Long bookingId);

    boolean existsByBookingIdAndKind(Long bookingId, BookingSettlement.Kind kind);
}
