package com.swp391.parking.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Data
@Component
@ConfigurationProperties(prefix = "openai")
public class OpenAiProperties {

    /**
     * Supported providers: ollama (local) and openai.
     */
    private String provider = "ollama";

    /**
     * Server-side API key. Keep this only on the backend.
     */
    private String apiKey = "";

    /**
     * Default model for lightweight parking assistant replies.
     */
    private String model = "qwen3:8b";

    /**
     * Allows overriding the endpoint if needed later.
     */
    private String baseUrl = "http://localhost:11434";

    /**
     * Small cap because this chatbot is only meant for short support answers.
     */
    private int maxOutputTokens = 300;
}
