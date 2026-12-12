package com.swp391.parking.realtime;

import com.swp391.parking.repository.ParkingSlotRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;
import org.springframework.web.socket.messaging.SessionSubscribeEvent;
import org.springframework.web.socket.CloseStatus;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CitySummaryBroadcasterTest {

    private ParkingSlotRepository repository;
    private SimpMessagingTemplate template;
    private CitySummaryBroadcaster broadcaster;
    private List<Object[]> rows;

    @BeforeEach
    void setUp() {
        repository = mock(ParkingSlotRepository.class);
        template = mock(SimpMessagingTemplate.class);
        broadcaster = new CitySummaryBroadcaster(repository, template);
        rows = new ArrayList<>();
        rows.add(new Object[]{1L, 10, 4, 6, 0});
        rows.add(new Object[]{2L, 80, 18, 60, 2});
        when(repository.getBuildingOccupancy()).thenAnswer(inv -> rows);
        CitySummaryBroadcaster.markDirty();
    }

    @Test
    void shouldNotQueryWhenNobodyIsListening() {
        broadcaster.flush();
        verify(repository, never()).getBuildingOccupancy();
        verify(template, never()).convertAndSend(any(String.class), any(Object.class));
    }

    @Test
    void shouldSendOnlyChangedBuildingsAndSkipWhenClean() {
        broadcaster.onSubscribe(new SessionSubscribeEvent(this, subscribe("s1", "sub-0", CitySummaryBroadcaster.TOPIC)));

        broadcaster.flush(); // lan dau: gui ca 2 bai
        CitySummaryMessage first = captureSent();
        assertEquals(2, first.items().size());

        clearInvocations(repository, template);
        broadcaster.flush(); // khong co thay doi -> khong query
        verify(repository, never()).getBuildingOccupancy();

        rows.set(0, new Object[]{1L, 10, 3, 7, 0});
        CitySummaryBroadcaster.markDirty();
        broadcaster.flush();
        CitySummaryMessage second = captureSent();
        assertEquals(1, second.items().size());
        assertEquals(1L, second.items().get(0).buildingId());
        assertEquals(3, second.items().get(0).available());
    }

    @Test
    void shouldStopAfterLastSubscriberDisconnects() {
        broadcaster.onSubscribe(new SessionSubscribeEvent(this, subscribe("s1", "sub-0", CitySummaryBroadcaster.TOPIC)));
        broadcaster.onSubscribe(new SessionSubscribeEvent(this, subscribe("s1", "sub-1", "/topic/floors/9/slots")));
        Message<byte[]> close = MessageBuilder.createMessage(new byte[0],
                StompHeaderAccessor.create(StompCommand.DISCONNECT).getMessageHeaders());
        broadcaster.onDisconnect(new SessionDisconnectEvent(this, close, "s1", CloseStatus.NORMAL));

        broadcaster.flush();
        verify(repository, never()).getBuildingOccupancy();
    }

    private CitySummaryMessage captureSent() {
        ArgumentCaptor<Object> payload = ArgumentCaptor.forClass(Object.class);
        verify(template, times(1)).convertAndSend(eq(CitySummaryBroadcaster.TOPIC), payload.capture());
        return (CitySummaryMessage) payload.getValue();
    }

    static Message<byte[]> subscribe(String sessionId, String subscriptionId, String destination) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        accessor.setSessionId(sessionId);
        accessor.setSubscriptionId(subscriptionId);
        accessor.setDestination(destination);
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }
}
