package com.swp391.parking.service;

import com.swp391.parking.dto.request.ChangePasswordRequest;
import com.swp391.parking.dto.request.UpdateProfileRequest;
import com.swp391.parking.dto.response.UserProfileResponse;
import org.springframework.web.multipart.MultipartFile;

public interface UserProfileService {

    UserProfileResponse getMyProfile(String username);

    UserProfileResponse updateMyProfile(String username, UpdateProfileRequest request);

    void changeMyPassword(String username, ChangePasswordRequest request);

    /** Luu anh dai dien driver upload tu thiet bi, gan vao user, tra ve URL cong khai. */
    String updateMyAvatar(String username, MultipartFile file);

    /** Xoa anh dai dien (tra ve chu viet tat o frontend). */
    void clearMyAvatar(String username);
}
