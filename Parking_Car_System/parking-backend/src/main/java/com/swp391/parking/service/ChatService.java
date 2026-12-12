package com.swp391.parking.service;

import com.swp391.parking.dto.request.ChatRequest;
import com.swp391.parking.dto.response.ChatResponse;

public interface ChatService {
    ChatResponse reply(ChatRequest request);
}
