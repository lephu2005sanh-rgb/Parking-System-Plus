package com.swp391.parking.integration;

import com.swp391.parking.entity.ParkingBuilding;
import com.swp391.parking.entity.Role;
import com.swp391.parking.entity.User;
import com.swp391.parking.permission.StaffPermission;
import com.swp391.parking.permission.StaffPermissionGrant;
import com.swp391.parking.permission.StaffPermissionRepository;
import com.swp391.parking.support.AbstractIntegrationTestSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.test.context.support.WithMockUser;

import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class StaffPermissionIntegrationTest extends AbstractIntegrationTestSupport {

    @Autowired
    private StaffPermissionRepository staffPermissionRepository;

    @Autowired
    private UserDetailsService userDetailsService;

    private User staff;

    @BeforeEach
    void setUp() {
        ParkingBuilding a = createBuilding("Perm Building A");
        ParkingBuilding b = createBuilding("Perm Building B");
        staff = assignBuilding(createUser("perm-staff", Role.RoleName.STAFF), a);
        assignBuilding(createUser("perm-manager-a", Role.RoleName.MANAGER), a);
        assignBuilding(createUser("perm-manager-b", Role.RoleName.MANAGER), b);
        createUser("perm-admin", Role.RoleName.ADMIN);
    }

    @Test
    void newStaffHasEveryPermissionByDefault() {
        assertThat(authorities("perm-staff")).contains(
                "ROLE_STAFF", "PERM_GATE_OPERATE", "PERM_COLLECT_PAYMENT", "PERM_REFUND",
                "PERM_HANDLE_EXCEPTION", "PERM_HANDLE_REQUEST");
    }

    @Test
    @WithMockUser(username = "perm-manager-a", roles = "MANAGER")
    void managerCanTurnOffPermissionForOwnStaff() throws Exception {
        mockMvc.perform(put("/api/v1/staff-permissions/{id}", staff.getUserId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("REFUND", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.REFUND").value(false))
                .andExpect(jsonPath("$.data.COLLECT_PAYMENT").value(true));

        assertThat(authorities("perm-staff")).doesNotContain("PERM_REFUND").contains("PERM_COLLECT_PAYMENT");

        mockMvc.perform(get("/api/v1/staff-permissions/{id}", staff.getUserId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.REFUND").value(false));
    }

    @Test
    @WithMockUser(username = "perm-manager-b", roles = "MANAGER")
    void managerCannotChangeStaffOfAnotherBuilding() throws Exception {
        mockMvc.perform(put("/api/v1/staff-permissions/{id}", staff.getUserId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("REFUND", false))))
                .andExpect(status().isForbidden());
        assertThat(staffPermissionRepository.findByUserId(staff.getUserId())).isEmpty();
    }

    @Test
    @WithMockUser(username = "perm-admin", roles = "ADMIN")
    void adminCanChangeAnyStaffAndDefaultValuesStoreNoRow() throws Exception {
        mockMvc.perform(put("/api/v1/staff-permissions/{id}", staff.getUserId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("GATE_OPERATE", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.GATE_OPERATE").value(false));
        assertThat(staffPermissionRepository.findByUserId(staff.getUserId())).hasSize(1);

        mockMvc.perform(put("/api/v1/staff-permissions/{id}", staff.getUserId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("GATE_OPERATE", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.GATE_OPERATE").value(true));
        assertThat(staffPermissionRepository.findByUserId(staff.getUserId())).isEmpty();
    }

    @Test
    @WithMockUser(username = "perm-admin", roles = "ADMIN")
    void permissionsOnlyApplyToStaffAccounts() throws Exception {
        User driver = createUser("perm-driver", Role.RoleName.DRIVER);
        mockMvc.perform(put("/api/v1/staff-permissions/{id}", driver.getUserId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("REFUND", false))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void staffWithoutPermissionIsBlockedAtTheEndpoint() throws Exception {
        staffPermissionRepository.save(new StaffPermissionGrant(staff.getUserId(), StaffPermission.REFUND, false, null, null));

        // Không có quyền hoàn tiền → 403 trước khi chạm tới nghiệp vụ.
        mockMvc.perform(put("/api/v1/payments/{id}/refund", 999999).with(user(userDetailsService.loadUserByUsername("perm-staff"))))
                .andExpect(status().isForbidden());

        // Vẫn còn quyền thu tiền → qua được lớp phân quyền (lỗi sau đó là do khoản thanh toán không tồn tại).
        mockMvc.perform(put("/api/v1/payments/{id}/fail", 999999).with(user(userDetailsService.loadUserByUsername("perm-staff"))))
                .andExpect(result -> assertThat(result.getResponse().getStatus()).isNotEqualTo(403));
    }

    @Test
    @WithMockUser(username = "perm-manager-a", roles = "MANAGER")
    void managerAlwaysHasEveryPermission() throws Exception {
        mockMvc.perform(get("/api/v1/staff-permissions/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.REFUND").value(true))
                .andExpect(jsonPath("$.data.HANDLE_REQUEST").value(true));
    }

    private Set<String> authorities(String username) {
        UserDetails details = userDetailsService.loadUserByUsername(username);
        return details.getAuthorities().stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet());
    }
}
