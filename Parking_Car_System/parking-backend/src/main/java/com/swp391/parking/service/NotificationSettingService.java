package com.swp391.parking.service;

import com.swp391.parking.dto.request.NotificationSettingsRequest;
import com.swp391.parking.entity.NotificationSetting;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.NotificationSettingRepository;
import com.swp391.parking.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Set;

/** Cài đặt thông báo của khách; chưa lưu lần nào (hoặc DB chưa có bảng) thì dùng mặc định: bật hết, nhắc trước 30 phút. */
@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationSettingService {

    public static final Set<Integer> REMINDER_CHOICES = Set.of(0, 15, 30, 60, 120);

    private final NotificationSettingRepository repository;
    private final UserRepository userRepository;

    /** Dùng khi gửi email: không bao giờ ném lỗi, lỗi đọc DB thì theo mặc định. */
    public NotificationSetting forUser(Integer userId) {
        if (userId == null) {
            return NotificationSetting.defaults(null);
        }
        try {
            return repository.findById(userId).orElseGet(() -> NotificationSetting.defaults(userId));
        } catch (RuntimeException ex) {
            log.warn("Cannot read notification settings of user {}, using defaults", userId, ex);
            return NotificationSetting.defaults(userId);
        }
    }

    public NotificationSetting getMine(String username) {
        return forUser(userIdOf(username));
    }

    public NotificationSetting updateMine(String username, NotificationSettingsRequest req) {
        if (!REMINDER_CHOICES.contains(req.getReminderMinutes())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "Thời gian nhắc chỉ được 0, 15, 30, 60 hoặc 120 phút");
        }
        Integer userId = userIdOf(username);
        NotificationSetting s = repository.findById(userId).orElseGet(() -> NotificationSetting.defaults(userId));
        s.setEmailBooking(req.getEmailBooking());
        s.setEmailReceipt(req.getEmailReceipt());
        s.setCalendarInvite(req.getCalendarInvite());
        s.setReminderMinutes(req.getReminderMinutes());
        s.setUpdatedAt(LocalDateTime.now());
        return repository.save(s);
    }

    private Integer userIdOf(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản"))
                .getUserId();
    }
}
