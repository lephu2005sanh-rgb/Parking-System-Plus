package com.swp391.parking.service.impl;

import com.swp391.parking.dto.request.ChangePasswordRequest;
import com.swp391.parking.dto.request.UpdateProfileRequest;
import com.swp391.parking.dto.response.UserProfileResponse;
import com.swp391.parking.entity.User;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.UserRepository;
import com.swp391.parking.service.UserProfileService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserProfileServiceImpl implements UserProfileService {

    private static final Set<String> ALLOWED_IMAGE_EXTENSIONS = Set.of(".jpg", ".jpeg", ".png", ".webp");

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${avatar.upload-dir:uploads/avatars}")
    private String uploadDir;

    @Override
    @Transactional(readOnly = true)
    public UserProfileResponse getMyProfile(String username) {
        return toResponse(findByUsername(username));
    }

    @Override
    @Transactional
    public UserProfileResponse updateMyProfile(String username, UpdateProfileRequest request) {
        User user = findByUsername(username);
        String normalizedEmail = request.getEmail().trim();

        userRepository.findByEmail(normalizedEmail)
                .filter(existing -> !existing.getUserId().equals(user.getUserId()))
                .ifPresent(existing -> {
                    throw new AppException(HttpStatus.CONFLICT, "Email đã được sử dụng");
                });

        user.setFullName(request.getFullName().trim());
        user.setEmail(normalizedEmail);
        user.setPhone(request.getPhone() == null ? null : request.getPhone().trim());
        user.setDateOfBirth(request.getDateOfBirth());
        user.setCity(request.getCity() == null ? null : request.getCity().trim());
        user.setAddress(request.getAddress() == null ? null : request.getAddress().trim());

        return toResponse(userRepository.save(user));
    }

    @Override
    @Transactional
    public void changeMyPassword(String username, ChangePasswordRequest request) {
        User user = findByUsername(username);

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Current password không đúng");
        }

        if (!request.getNewPassword().equals(request.getConfirmPassword())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Confirm password không khớp");
        }

        if (request.getCurrentPassword().equals(request.getNewPassword())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "New password phải khác password hiện tại");
        }

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
    }

    private User findByUsername(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "Không tìm thấy user: " + username));
    }

    private UserProfileResponse toResponse(User user) {
        Set<String> roles = user.getRoles().stream()
                .map(role -> "ROLE_" + role.getRoleName().name())
                .collect(Collectors.toSet());

        return UserProfileResponse.builder()
                .userId(user.getUserId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .phone(user.getPhone())
                .dateOfBirth(user.getDateOfBirth())
                .city(user.getCity())
                .address(user.getAddress())
                .avatarUrl(user.getAvatarUrl())
                .status(user.getStatus() == null ? null : user.getStatus().name())
                .roles(roles)
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .build();
    }

    @Override
    @Transactional
    public String updateMyAvatar(String username, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Vui lòng chọn ảnh để tải lên");
        }

        String originalName = file.getOriginalFilename() == null ? "avatar.jpg" : file.getOriginalFilename();
        String extension = "";
        int extensionStart = originalName.lastIndexOf('.');
        if (extensionStart >= 0 && extensionStart < originalName.length() - 1) {
            extension = originalName.substring(extensionStart).toLowerCase().replaceAll("[^a-z0-9.]", "");
        }
        if (!ALLOWED_IMAGE_EXTENSIONS.contains(extension)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP");
        }

        User user = findByUsername(username);
        String avatarUrl;
        try {
            Path targetDir = Path.of(uploadDir).toAbsolutePath().normalize();
            Files.createDirectories(targetDir);

            String filename = UUID.randomUUID() + extension;
            Path target = targetDir.resolve(filename).normalize();
            if (!target.startsWith(targetDir)) {
                throw new AppException(HttpStatus.BAD_REQUEST, "Tên file ảnh không hợp lệ");
            }

            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            avatarUrl = "/uploads/avatars/" + filename;
        } catch (IOException e) {
            log.error("Failed to store avatar image", e);
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "Không thể lưu ảnh đại diện");
        }

        user.setAvatarUrl(avatarUrl);
        userRepository.save(user);
        return avatarUrl;
    }

    @Override
    @Transactional
    public void clearMyAvatar(String username) {
        User user = findByUsername(username);
        user.setAvatarUrl(null);
        userRepository.save(user);
    }
}
