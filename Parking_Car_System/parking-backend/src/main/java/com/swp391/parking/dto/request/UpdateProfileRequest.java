package com.swp391.parking.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDate;

@Data
public class UpdateProfileRequest {

    @NotBlank(message = "Họ tên không được để trống")
    private String fullName;

    @NotBlank(message = "Email không được để trống")
    @Email(message = "Email không hợp lệ")
    private String email;

    @Size(max = 20, message = "Số điện thoại tối đa 20 ký tự")
    private String phone;

    private LocalDate dateOfBirth;

    @Size(max = 100, message = "Tên tỉnh/thành tối đa 100 ký tự")
    private String city;

    @Size(max = 255, message = "Địa chỉ tối đa 255 ký tự")
    private String address;
}
