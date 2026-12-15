package com.swp391.parking.permission;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.Objects;

/** Một quyền phụ đã đặt khác mặc định cho một nhân viên. Không có dòng = dùng mặc định. */
@Entity
@Table(name = "staff_permission")
@IdClass(StaffPermissionGrant.Key.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class StaffPermissionGrant {

    @Id
    @Column(name = "user_id")
    private Integer userId;

    @Id
    @Enumerated(EnumType.STRING)
    @Column(name = "permission", length = 40)
    private StaffPermission permission;

    @Column(name = "granted", nullable = false)
    private boolean granted;

    @Column(name = "updated_by")
    private Integer updatedBy;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Key implements Serializable {
        private Integer userId;
        private StaffPermission permission;

        @Override
        public boolean equals(Object o) {
            return o instanceof Key k && Objects.equals(userId, k.userId) && permission == k.permission;
        }

        @Override
        public int hashCode() {
            return Objects.hash(userId, permission);
        }
    }
}
