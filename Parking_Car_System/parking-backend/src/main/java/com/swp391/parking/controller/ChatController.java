package com.swp391.parking.controller;

import com.swp391.parking.dto.request.ChatRequest;
import com.swp391.parking.dto.response.ApiResponse;
import com.swp391.parking.dto.response.ChatResponse;
import com.swp391.parking.service.ChatService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/chat")
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;

    @PostMapping
    public ResponseEntity<ApiResponse<ChatResponse>> chat(@Valid @RequestBody ChatRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Chatbot trả lời thành công", chatService.reply(request)));
    }
}
