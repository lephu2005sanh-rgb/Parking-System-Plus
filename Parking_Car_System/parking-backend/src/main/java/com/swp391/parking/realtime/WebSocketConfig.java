package com.swp391.parking.realtime;

import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * STOMP qua WebSocket tai /ws (SRS 8.2).
 *
 * - /topic/**  : kenh cong khai (ban do, trang thai slot) - guest cung subscribe duoc.
 * - /user/**   : kenh rieng tung user - bat buoc CONNECT kem JWT (StompAuthInterceptor).
 *
 * Dung simple broker trong bo nho: du cho 1 instance. Khi scale nhieu instance
 * thi thay bang Redis relay theo SRS 4.1 ma khong doi topic.
 */
@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    // Trung voi CORS trong SecurityConfig de web dev (Vite), LAN va ngrok deu ket noi duoc.
    static final String[] ALLOWED_ORIGIN_PATTERNS = {
            "http://localhost:*",
            "https://localhost:*",
            "http://192.168.*.*:*",
            "https://*.ngrok-free.app",
            "https://*.ngrok-free.dev"
    };

    private final StompAuthInterceptor stompAuthInterceptor;

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws").setAllowedOriginPatterns(ALLOWED_ORIGIN_PATTERNS);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        ThreadPoolTaskScheduler heartbeat = new ThreadPoolTaskScheduler();
        heartbeat.setPoolSize(1);
        heartbeat.setThreadNamePrefix("ws-heartbeat-");
        heartbeat.initialize();

        registry.enableSimpleBroker("/topic", "/queue")
                // 10 giay: client biet mat ket noi nhanh de reconnect + lay lai snapshot (FRS-21)
                .setHeartbeatValue(new long[]{10_000, 10_000})
                .setTaskScheduler(heartbeat);
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(stompAuthInterceptor);
    }

    /**
     * Khi co WebSocket, Spring tao them bean messageBrokerTaskScheduler. Khai bao ro
     * "taskScheduler" de cac @Scheduled (booking, ca truc, ban do) chay tren pool rieng,
     * khong dung chung luong voi broker.
     */
    @Bean(name = "taskScheduler")
    public ThreadPoolTaskScheduler taskScheduler(com.swp391.parking.ops.JobMonitor jobMonitor) {
        // Bọc từng job để trang "Tình trạng hệ thống" theo dõi được lần chạy gần nhất / lỗi.
        ThreadPoolTaskScheduler scheduler = new com.swp391.parking.ops.MonitoredTaskScheduler(jobMonitor);
        scheduler.setPoolSize(2);
        scheduler.setThreadNamePrefix("scheduling-");
        return scheduler;
    }
}
