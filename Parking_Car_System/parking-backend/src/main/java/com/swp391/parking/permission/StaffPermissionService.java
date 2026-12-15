package com.swp391.parking.permission;

import com.swp391.parking.entity.Role;
import com.swp391.parking.entity.User;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.UserRepository;
import com.swp391.parking.service.ActivityLogService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Slf4j
@Service
@RequiredArgsConstructor
public class StaffPermissionService {

    private final StaffPermissionRepository repository;
    private final UserRepository userRepository;
    private final ActivityLogService activityLogService;

    /** Quyền hiệu lực của một user. MANAGER / ADMIN có tất cả; STAFF theo bảng (thiếu dòng = mặc định). */
    @Transactional(readOnly = true)
    public Map<StaffPermission, Boolean> effective(User user) {
        Map<StaffPermission, Boolean> result = new EnumMap<>(StaffPermission.class);
        boolean full = hasRole(user, Role.RoleName.ADMIN) || hasRole(user, Role.RoleName.MANAGER);
        boolean staff = hasRole(user, Role.RoleName.STAFF);
        for (StaffPermission p : StaffPermission.values()) {
            result.put(p, full || (staff && p.defaultGranted()));
        }
        if (!full && staff) {
            for (StaffPermissionGrant g : load(user.getUserId())) {
                result.put(g.getPermission(), g.isGranted());
            }
        }
        return result;
    }

    /** Authority PERM_* cho Spring Security (chỉ cần cho STAFF; MANAGER / ADMIN qua được nhờ role). */
    public List<String> authorities(User user) {
        if (!hasRole(user, Role.RoleName.STAFF)) return List.of();
        List<String> out = new ArrayList<>();
        effective(user).forEach((p, on) -> {
            if (Boolean.TRUE.equals(on)) out.add(p.authority());
        });
        return out;
    }

    @Transactional(readOnly = true)
    public Map<StaffPermission, Boolean> getFor(User actor, Integer staffId) {
        return effective(manageableStaff(actor, staffId));
    }

    @Transactional
    public Map<StaffPermission, Boolean> update(User actor, Integer staffId, Map<StaffPermission, Boolean> changes) {
        User staff = manageableStaff(actor, staffId);
        if (changes == null || changes.isEmpty()) return effective(staff);

        Map<StaffPermission, Boolean> before = effective(staff);
        List<String> diff = new ArrayList<>();
        changes.forEach((perm, value) -> {
            if (perm == null || value == null) return;
            if (value == perm.defaultGranted()) {
                repository.deleteById(new StaffPermissionGrant.Key(staff.getUserId(), perm));
            } else {
                repository.save(new StaffPermissionGrant(staff.getUserId(), perm, value, actor.getUserId(), LocalDateTime.now()));
            }
            if (!Objects.equals(before.get(perm), value)) {
                diff.add((value ? "bật " : "tắt ") + perm.name());
            }
        });
        if (!diff.isEmpty()) {
            activityLogService.log(actor.getUserId(), "STAFF_PERMISSION_CHANGE",
                    actor.getUsername() + " đổi quyền của " + staff.getUsername() + ": " + String.join(", ", diff));
        }
        return effective(staff);
    }

    /** ADMIN: mọi nhân viên. MANAGER: chỉ nhân viên thuộc toà mình quản lý. */
    private User manageableStaff(User actor, Integer staffId) {
        User staff = userRepository.findById(staffId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Không tìm thấy nhân viên"));
        if (!hasRole(staff, Role.RoleName.STAFF)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Chỉ phân quyền phụ cho tài khoản nhân viên");
        }
        if (hasRole(actor, Role.RoleName.ADMIN)) return staff;
        if (!hasRole(actor, Role.RoleName.MANAGER)) {
            throw new AppException(HttpStatus.FORBIDDEN, "Không có quyền phân quyền nhân viên");
        }
        Long own = actor.getAssignedBuilding() == null ? null : actor.getAssignedBuilding().getId();
        Long theirs = staff.getAssignedBuilding() == null ? null : staff.getAssignedBuilding().getId();
        if (own == null || !own.equals(theirs)) {
            throw new AppException(HttpStatus.FORBIDDEN, "Nhân viên này không thuộc bãi bạn quản lý");
        }
        return staff;
    }

    private List<StaffPermissionGrant> load(Integer userId) {
        try {
            return repository.findByUserId(userId);
        } catch (RuntimeException ex) {
            // Máy chưa có bảng: dùng mặc định thay vì chặn đăng nhập.
            log.warn("Cannot read staff_permission for user {}: {}", userId, ex.getMessage());
            return List.of();
        }
    }

    private static boolean hasRole(User user, Role.RoleName name) {
        return user.getRoles() != null && user.getRoles().stream().anyMatch(r -> r.getRoleName() == name);
    }
}
