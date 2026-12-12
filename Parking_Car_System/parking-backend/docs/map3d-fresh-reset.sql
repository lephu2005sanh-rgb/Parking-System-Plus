-- ============================================================
-- FRESH RESET cho ban do 3D (SRS v3.5): DB "moi hoan toan" de lam tiep FR-30.
--
-- GIU:  users, role, user_role, vehicle, vehicle_type, system_config, shift,
--       staff_shift, pricing_policy (chung + cua bai dang hoat dong),
--       4 bai demo dang hoat dong cung tang/zone/o/cong dang hoat dong.
-- XOA:  toan bo du lieu giao dich (booking, phien gui xe, thanh toan, log cong,
--       OCR, yeu cau, su co, thong bao, nhat ky hoat dong) va moi bai/tang/zone/
--       o/cong da bi an (is_active = 0), vd cac o T1/T2 cu cua FPT HCM.
--
-- Truoc khi chay nen sao luu: mysqldump parking_db > backup.sql
-- Chay lai nhieu lan van an toan.
-- ============================================================

USE parking_db;
SET FOREIGN_KEY_CHECKS = 0;

-- 1. Du lieu giao dich
DELETE FROM exception_case;
DELETE FROM request;
DELETE FROM payment;
DELETE FROM gate_log;
DELETE FROM ocr_scan;
DELETE FROM parking_session;
DELETE FROM booking;
DELETE FROM notification;
DELETE FROM activity_log;

-- 2. Ha tang da an: o -> zone -> tang -> cong -> gia rieng -> bai
DELETE ps FROM parking_slot ps
JOIN zone z             ON z.zone_id = ps.zone_id
JOIN floor f            ON f.floor_id = z.floor_id
JOIN parking_building b ON b.building_id = f.building_id
WHERE ps.is_active = 0 OR z.is_active = 0 OR f.is_active = 0 OR b.is_active = 0;

DELETE z FROM zone z
JOIN floor f            ON f.floor_id = z.floor_id
JOIN parking_building b ON b.building_id = f.building_id
WHERE z.is_active = 0 OR f.is_active = 0 OR b.is_active = 0;

DELETE f FROM floor f
JOIN parking_building b ON b.building_id = f.building_id
WHERE f.is_active = 0 OR b.is_active = 0;

DELETE g FROM gate g
JOIN parking_building b ON b.building_id = g.building_id
WHERE g.is_active = 0 OR b.is_active = 0;

DELETE pp FROM pricing_policy pp
JOIN parking_building b ON b.building_id = pp.building_id
WHERE b.is_active = 0;

UPDATE users u
JOIN parking_building b ON b.building_id = u.assigned_building_id
SET u.assigned_building_id = NULL
WHERE b.is_active = 0;

DELETE FROM parking_building WHERE is_active = 0;

-- 3. Moi o con lai ve trong
UPDATE parking_slot SET status = 'AVAILABLE', updated_at = NOW();

-- 4. Danh lai so tu tang cho bang giao dich
ALTER TABLE exception_case  AUTO_INCREMENT = 1;
ALTER TABLE request         AUTO_INCREMENT = 1;
ALTER TABLE payment         AUTO_INCREMENT = 1;
ALTER TABLE gate_log        AUTO_INCREMENT = 1;
ALTER TABLE ocr_scan        AUTO_INCREMENT = 1;
ALTER TABLE parking_session AUTO_INCREMENT = 1;
ALTER TABLE booking         AUTO_INCREMENT = 1;
ALTER TABLE notification    AUTO_INCREMENT = 1;
ALTER TABLE activity_log    AUTO_INCREMENT = 1;

SET FOREIGN_KEY_CHECKS = 1;

-- 5. Kiem tra
SELECT b.building_id, b.name, COUNT(DISTINCT f.floor_id) floors, COUNT(DISTINCT z.zone_id) zones, COUNT(ps.slot_id) slots
FROM parking_building b
LEFT JOIN floor f ON f.building_id = b.building_id
LEFT JOIN zone z ON z.floor_id = f.floor_id
LEFT JOIN parking_slot ps ON ps.zone_id = z.zone_id
GROUP BY b.building_id, b.name ORDER BY b.building_id;
