package com.swp391.parking.realtime;

import com.swp391.parking.entity.ParkingSlot;
import jakarta.persistence.PostPersist;
import jakarta.persistence.PostRemove;
import jakarta.persistence.PostUpdate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.ArrayList;
import java.util.List;

/**
 * Bat moi thay doi cua parking_slot (dat cho, check-in/out, het han, staff bao tri...)
 * ma khong phai sua tung service. Chi phat SAU KHI COMMIT:
 * - CitySummaryBroadcaster: danh dau "co thay doi", gom va phat toi da 1 lan/giay (ban do).
 * - SlotStatusBroadcaster: trang thai tung o, gom theo bai (mo hinh 3D cap bai).
 */
public class ParkingSlotChangeListener {

    /** Khoa resource cua transaction: danh sach o da doi trong transaction hien tai. */
    private static final Object PENDING_KEY = new Object();

    @PostPersist
    @PostUpdate
    @PostRemove
    public void onChange(ParkingSlot slot) {
        SlotStatusBroadcaster.Change change = toChange(slot);
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            CitySummaryBroadcaster.markDirty();
            if (change != null) {
                SlotStatusBroadcaster.enqueue(List.of(change));
            }
            return;
        }
        // Mot transaction sua nhieu slot chi dang ky 1 synchronization; o doi nhieu lan thi lay trang thai cuoi.
        @SuppressWarnings("unchecked")
        List<SlotStatusBroadcaster.Change> pending =
                (List<SlotStatusBroadcaster.Change>) TransactionSynchronizationManager.getResource(PENDING_KEY);
        if (pending == null) {
            List<SlotStatusBroadcaster.Change> list = new ArrayList<>();
            TransactionSynchronizationManager.bindResource(PENDING_KEY, list);
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    CitySummaryBroadcaster.markDirty();
                    SlotStatusBroadcaster.enqueue(list);
                }

                @Override
                public void afterCompletion(int status) {
                    TransactionSynchronizationManager.unbindResourceIfPossible(PENDING_KEY);
                }
            });
            pending = list;
        }
        if (change != null) {
            pending.add(change);
        }
    }

    /** Doc ngay trong transaction (zone/floor/building EAGER) de khong lazy-load sau commit. */
    private static SlotStatusBroadcaster.Change toChange(ParkingSlot slot) {
        try {
            if (slot.getId() == null || slot.getZone() == null) {
                return null;
            }
            long buildingId = slot.getZone().getFloor().getBuilding().getId();
            String status = Boolean.FALSE.equals(slot.getIsActive()) ? "INACTIVE" : String.valueOf(slot.getStatus());
            return new SlotStatusBroadcaster.Change(buildingId, slot.getId(), slot.getSlotCode(), status);
        } catch (RuntimeException e) {
            return null; // khong chan luong nghiep vu; lan lam moi 30 giay se bat lai
        }
    }
}
