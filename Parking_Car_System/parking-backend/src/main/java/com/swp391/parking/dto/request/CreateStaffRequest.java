package com.swp391.parking.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CreateStaffRequest {

    @NotBlank(message = "Username không được để trống")
    @Size(min = 3, max = 50, message = "Username phải từ 3-50 ký tự")
    private String username;

    @NotBlank(message = "Họ tên không được để trống")
    private String fullName;

    @NotBlank(message = "Email không được để trống")
    @Email(message = "Email không hợp lệ")
    private String email;

    @Size(max = 20)
    private String phone;

    @NotBlank(message = "Password không được để trống")
    @Size(min = 6, message = "Password tối thiểu 6 ký tự")
    private String password;

    /** Chỉ Admin dùng được field này. Manager tạo Staff sẽ luôn bị ép về toà nhà mình quản lý, bỏ qua field này. */
    private Long buildingId;

    /** STAFF (mặc định) hoặc MANAGER. Chỉ ADMIN được tạo MANAGER; Manager gọi thì luôn là STAFF. */
    private String roleName;
}
