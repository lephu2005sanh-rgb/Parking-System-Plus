package com.swp391.parking.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class ChatMessageRequest {

    @NotBlank(message = "Vai trò tin nhắn không được để trống")
    @Pattern(regexp = "user|assistant", message = "Vai trò tin nhắn chỉ hỗ trợ user hoặc assistant")
    private String role;

    @NotBlank(message = "Nội dung lịch sử chat không được để trống")
    @Size(max = 2000, message = "Nội dung lịch sử chat không được vượt quá 2000 ký tự")
    private String content;
}
