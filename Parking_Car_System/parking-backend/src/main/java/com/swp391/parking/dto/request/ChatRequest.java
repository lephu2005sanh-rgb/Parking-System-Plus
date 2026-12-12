package com.swp391.parking.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.ArrayList;
import java.util.List;

@Data
public class ChatRequest {

    @NotBlank(message = "Tin nhắn không được để trống")
    @Size(max = 2000, message = "Tin nhắn không được vượt quá 2000 ký tự")
    private String message;

    @Valid
    @Size(max = 10, message = "Chỉ hỗ trợ tối đa 10 tin nhắn lịch sử")
    private List<ChatMessageRequest> history = new ArrayList<>();
}
