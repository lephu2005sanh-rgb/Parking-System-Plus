package com.swp391.parking.realtime;

import com.swp391.parking.security.jwt.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.core.userdetails.UserDetailsService;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class StompAuthInterceptorTest {

    private final JwtUtil jwtUtil = mock(JwtUtil.class);
    private final StompAuthInterceptor interceptor =
            new StompAuthInterceptor(jwtUtil, mock(UserDetailsService.class));
    private final MessageChannel channel = mock(MessageChannel.class);

    @Test
    void guestMaySubscribePublicMapAndSlotTopics() {
        assertDoesNotThrow(() -> interceptor.preSend(subscribe("/topic/city/summary"), channel));
        assertDoesNotThrow(() -> interceptor.preSend(subscribe("/topic/floors/12/slots"), channel));
    }

    @Test
    void guestMayNotSubscribePrivateQueues() {
        assertThrows(MessageDeliveryException.class,
                () -> interceptor.preSend(subscribe("/user/queue/holds"), channel));
        assertThrows(MessageDeliveryException.class,
                () -> interceptor.preSend(subscribe("/topic/admin/anything"), channel));
    }

    @Test
    void invalidTokenOnConnectFallsBackToGuest() {
        when(jwtUtil.extractUsername("bad")).thenThrow(new RuntimeException("expired"));
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.addNativeHeader("Authorization", "Bearer bad");
        accessor.setLeaveMutable(true);
        Message<byte[]> connect = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
        assertDoesNotThrow(() -> interceptor.preSend(connect, channel));
    }

    private static Message<byte[]> subscribe(String destination) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        accessor.setDestination(destination);
        accessor.setSessionId("s1");
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }
}
