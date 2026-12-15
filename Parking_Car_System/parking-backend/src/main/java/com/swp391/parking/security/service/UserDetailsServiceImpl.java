package com.swp391.parking.security.service;

import com.swp391.parking.entity.User;
import com.swp391.parking.permission.StaffPermissionService;
import com.swp391.parking.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class UserDetailsServiceImpl implements UserDetailsService {

    private final UserRepository userRepository;
    private final StaffPermissionService staffPermissionService;

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        User user = userRepository.findByUsername(username)
                .or(() -> userRepository.findByEmail(username))
                .orElseThrow(() -> new UsernameNotFoundException("Không tìm thấy user: " + username));

        List<SimpleGrantedAuthority> authorities = new ArrayList<>();
        user.getRoles().forEach(role -> authorities.add(new SimpleGrantedAuthority("ROLE_" + role.getRoleName().name())));
        // Quyền phụ của nhân viên (PERM_*): đọc lại mỗi request nên bật/tắt có hiệu lực ngay, không cần đăng nhập lại.
        staffPermissionService.authorities(user).forEach(a -> authorities.add(new SimpleGrantedAuthority(a)));

        return new org.springframework.security.core.userdetails.User(
                user.getUsername(),
                user.getPasswordHash(),
                User.UserStatus.ACTIVE.equals(user.getStatus()),
                true,
                true,
                !User.UserStatus.LOCKED.equals(user.getStatus()),
                authorities
        );
    }
}
