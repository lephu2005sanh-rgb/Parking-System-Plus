package com.swp391.parking.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.swp391.parking.config.OpenAiProperties;
import com.swp391.parking.dto.request.ChatMessageRequest;
import com.swp391.parking.dto.request.ChatRequest;
import com.swp391.parking.dto.response.ChatResponse;
import com.swp391.parking.entity.Booking;
import com.swp391.parking.entity.ParkingSession;
import com.swp391.parking.entity.User;
import com.swp391.parking.exception.AppException;
import com.swp391.parking.repository.BookingRepository;
import com.swp391.parking.repository.ParkingSessionRepository;
import com.swp391.parking.repository.UserRepository;
import com.swp391.parking.repository.VehicleRepository;
import com.swp391.parking.service.ChatService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class OpenAiChatServiceImpl implements ChatService {

    private static final String SYSTEM_PROMPT = """
            You are ParkSmart Assistant for a parking management system.
            Your job is to answer short, practical questions about parking, booking, QR check-in, check-out, payments, parking sessions, vehicles, notifications, and account flows.
            Keep answers concise, clear, and helpful.
            Do not invent prices, policies, or user-specific data that you do not actually know.
            If the question requires live account data or a backend action, say that the user should check the relevant screen in ParkSmart or contact staff.
            If the question is outside the parking system domain, politely say you only support ParkSmart-related questions.
            Always answer in Vietnamese unless the user clearly asks for another language.
            """;

    private final OpenAiProperties openAiProperties;
    private final ObjectMapper objectMapper;
    private final UserRepository userRepository;
    private final BookingRepository bookingRepository;
    private final ParkingSessionRepository parkingSessionRepository;
    private final VehicleRepository vehicleRepository;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    @Override
    @Transactional(readOnly = true)
    public ChatResponse reply(ChatRequest request) {
        if (isOpenAi() && (openAiProperties.getApiKey() == null || openAiProperties.getApiKey().isBlank())) {
            throw new AppException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Chatbot chưa được cấu hình API key. Hãy đặt biến môi trường OPENAI_API_KEY trên backend."
            );
        }

        try {
            String accountContext = buildAccountContext(request.getMessage());
            String responseBody = isOpenAi()
                    ? callOpenAi(buildOpenAiPayload(request, accountContext))
                    : callOllama(buildOllamaPayload(request, accountContext));
            String replyText = extractReplyText(objectMapper.readTree(responseBody));

            if (replyText == null || replyText.isBlank()) {
                throw new AppException(HttpStatus.BAD_GATEWAY, "OpenAI không trả về nội dung trả lời hợp lệ.");
            }

            return ChatResponse.builder()
                    .reply(replyText.trim())
                    .model(openAiProperties.getModel())
                    .build();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AppException(HttpStatus.BAD_GATEWAY, "Không thể kết nối dịch vụ chatbot lúc này.");
        } catch (AppException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new AppException(HttpStatus.BAD_GATEWAY, "Không thể kết nối dịch vụ chatbot lúc này.");
        }
    }

    private boolean isOpenAi() {
        return "openai".equalsIgnoreCase(openAiProperties.getProvider());
    }

    private Map<String, Object> buildOpenAiPayload(ChatRequest request, String accountContext) {
        List<Map<String, Object>> input = buildMessages(request, accountContext);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("model", openAiProperties.getModel());
        payload.put("input", input);
        payload.put("max_output_tokens", openAiProperties.getMaxOutputTokens());
        return payload;
    }

    private Map<String, Object> buildOllamaPayload(ChatRequest request, String accountContext) {
        List<Map<String, Object>> messages = buildMessages(request, accountContext);

        Map<String, Object> options = new LinkedHashMap<>();
        options.put("num_predict", openAiProperties.getMaxOutputTokens());

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("model", openAiProperties.getModel());
        payload.put("messages", messages);
        payload.put("stream", false);
        // Qwen3 otherwise spends the small response budget on hidden reasoning.
        payload.put("think", false);
        payload.put("options", options);
        return payload;
    }

    private List<Map<String, Object>> buildMessages(ChatRequest request, String accountContext) {
        List<Map<String, Object>> messages = new ArrayList<>();
        messages.add(buildMessage("system", SYSTEM_PROMPT));
        if (!accountContext.isBlank()) {
            messages.add(buildMessage("system", accountContext));
        }

        List<ChatMessageRequest> history = request.getHistory() == null ? List.of() : request.getHistory();
        for (ChatMessageRequest item : history) {
            messages.add(buildMessage(item.getRole(), item.getContent()));
        }
        messages.add(buildMessage("user", request.getMessage()));
        return messages;
    }

    private String buildAccountContext(String message) {
        if (!asksForAccountData(message)) {
            return "";
        }

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getName())) {
            return "";
        }

        User user = userRepository.findByUsername(authentication.getName()).orElse(null);
        if (user == null) {
            return "";
        }

        Long userId = user.getUserId().longValue();
        StringBuilder context = new StringBuilder(
                "Verified ParkSmart account data. Use only these facts and never invent missing account data. ");
        context.append("User: ").append(user.getFullName()).append(". ");

        List<Booking> bookings = bookingRepository.findByUserIdOrderByCreatedAtDesc(userId);
        context.append("Recent bookings: ");
        if (bookings.isEmpty()) {
            context.append("none. ");
        } else {
            bookings.stream().limit(3).forEach(booking -> context.append(String.format(
                    Locale.ROOT,
                    "[id=%d, status=%s, plate=%s, slot=%s, start=%s, end=%s] ",
                    booking.getId(), booking.getStatus(), booking.getVehicle().getLicensePlate(),
                    booking.getSlot().getSlotCode(), booking.getBookingStartTime(), booking.getBookingEndTime())));
        }

        List<ParkingSession> sessions = parkingSessionRepository.findByUserIdOrderByCreatedAtDesc(userId);
        context.append("Current parking sessions: ");
        List<ParkingSession> currentSessions = sessions.stream()
                .filter(session -> session.getStatus() != ParkingSession.SessionStatus.COMPLETED)
                .limit(2)
                .toList();
        if (currentSessions.isEmpty()) {
            context.append("none. ");
        } else {
            currentSessions.forEach(session -> context.append(String.format(
                        Locale.ROOT,
                        "[id=%d, status=%s, plate=%s, slot=%s, entry=%s] ",
                        session.getId(), session.getStatus(), session.getVehicle().getLicensePlate(),
                        session.getSlot().getSlotCode(), session.getEntryTime())));
        }

        context.append("Registered vehicles: ");
        vehicleRepository.findByUserIdAndIsActiveTrue(user.getUserId()).stream().limit(5)
                .forEach(vehicle -> context.append("[").append(vehicle.getLicensePlate()).append("] "));
        return context.toString();
    }

    private boolean asksForAccountData(String message) {
        String normalized = message.toLowerCase(Locale.ROOT);
        return normalized.contains("booking") || normalized.contains("dat cho") || normalized.contains("đặt chỗ")
                || normalized.contains("xe") || normalized.contains("bien so") || normalized.contains("biển số")
                || normalized.contains("phien") || normalized.contains("phiên") || normalized.contains("check-in")
                || normalized.contains("check in") || normalized.contains("thanh toan") || normalized.contains("thanh toán");
    }

    private Map<String, Object> buildMessage(String role, String content) {
        Map<String, Object> message = new LinkedHashMap<>();
        message.put("role", role);
        message.put("content", content);
        return message;
    }

    private String callOpenAi(Map<String, Object> payload) throws IOException, InterruptedException {
        String body = objectMapper.writeValueAsString(payload);
        String baseUrl = openAiProperties.getBaseUrl().replaceAll("/+$", "");

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/responses"))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + openAiProperties.getApiKey())
                .timeout(Duration.ofSeconds(40))
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() >= 200 && response.statusCode() < 300) {
            return response.body();
        }

        throw new AppException(
                HttpStatus.BAD_GATEWAY,
                "OpenAI trả về lỗi " + response.statusCode() + ". Vui lòng kiểm tra API key, model, hoặc billing API."
        );
    }

    private String callOllama(Map<String, Object> payload) throws IOException, InterruptedException {
        String body = objectMapper.writeValueAsString(payload);
        String baseUrl = openAiProperties.getBaseUrl().replaceAll("/+$", "");

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/chat"))
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(90))
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() >= 200 && response.statusCode() < 300) {
            return response.body();
        }

        throw new AppException(
                HttpStatus.BAD_GATEWAY,
                "Ollama trả về lỗi " + response.statusCode() + ". Hãy kiểm tra Ollama đang chạy và model "
                        + openAiProperties.getModel() + " đã được tải."
        );
    }

    private String extractReplyText(JsonNode root) {
        String ollamaText = root.path("message").path("content").asText("");
        if (!ollamaText.isBlank()) {
            return ollamaText;
        }

        String outputText = root.path("output_text").asText("");
        if (!outputText.isBlank()) {
            return outputText;
        }

        JsonNode output = root.path("output");
        if (output.isArray()) {
            for (JsonNode item : output) {
                JsonNode content = item.path("content");
                if (!content.isArray()) {
                    continue;
                }

                for (JsonNode part : content) {
                    String text = part.path("text").asText("");
                    if (!text.isBlank()) {
                        return text;
                    }
                }
            }
        }

        JsonNode choices = root.path("choices");
        if (choices.isArray() && !choices.isEmpty()) {
            JsonNode content = choices.get(0).path("message").path("content");
            if (content.isTextual() && !content.asText().isBlank()) {
                return content.asText();
            }
        }

        return null;
    }
}
