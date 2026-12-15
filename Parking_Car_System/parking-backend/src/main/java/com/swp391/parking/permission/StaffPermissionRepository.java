package com.swp391.parking.permission;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StaffPermissionRepository extends JpaRepository<StaffPermissionGrant, StaffPermissionGrant.Key> {
    List<StaffPermissionGrant> findByUserId(Integer userId);
}
