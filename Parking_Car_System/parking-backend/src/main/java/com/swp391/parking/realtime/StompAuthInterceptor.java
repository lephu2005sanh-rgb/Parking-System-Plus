package com.swp391.parking.realtime;

import com.swp391.parking.security.jwt.JwtUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Xac thuc STOMP (FR-1: "Them xac thuc JWT cho WebSocket").
 *
 * CONNECT co header "Authorization: Bearer <jwt>" hop le -> gan user cho phien.
 * Khong co token (guest) hoac token het han -> van ket noi duoc nhung chi
 * subscribe cac topic cong khai; kenh /user/** va lenh SEND bi tu choi.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class StompAuthInterceptor implements ChannelInterceptor {

    /** Topic guest duoc nghe: ban do (FRS-30), slot theo tang va tong theo toa (FRS-21). */
    private static final List<String> PUBLIC_TOPIC_PREFIXES = List.of(
            "/topic/city/",
            "/topic/floors/",
            "/topic/buildings/"
    );

    private final JwtUtil jwtUtil;
    private final UserDetailsService userDetailsService;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        StompCommand command = accessor.getCommand();
        if (command == StompCommand.CONNECT) {
            authenticate(accessor);
        } else if (command == StompCommand.SUBSCRIBE) {
            String destination = accessor.getDestination();
            boolean isPublic = destination != null
                    && PUBLIC_TOPIC_PREFIXES.stream().anyMatch(destination::startsWith);
            if (!isPublic && accessor.getUser() == null) {
                throw new MessageDeliveryException("Unauthorized subscription: " + destination);
            }
        } else if (command == StompCommand.SEND && accessor.getUser() == null) {
            throw new MessageDeliveryException("Unauthorized send");
        }
        return message;
    }

    private void authenticate(StompHeaderAccessor accessor) {
        String header = accessor.getFirstNativeHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            return; // guest
        }
        String token = header.substring(7);
        try {
            String username = jwtUtil.extractUsername(token);
            if (username == null) {
                return;
            }
            UserDetails userDetails = userDetailsService.loadUserByUsername(username);
            if (jwtUtil.isValid(token, userDetails)) {
                accessor.setUser(new UsernamePasswordAuthenticationToken(
                        userDetails, null, userDetails.getAuthorities()));
            }
        } catch (Exception e) {
            // Token hong/het han: ha xuong guest thay vi cat ket noi, de ban do cong khai van realtime.
            log.debug("STOMP CONNECT with invalid token, continuing as guest: {}", e.getMessage());
        }
    }
}
