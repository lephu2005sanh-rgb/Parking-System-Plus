-- Them check_in_time, check_out_time, attendance_status, is_active vao staff_shift
-- de ho tro check-in/check-out va StaffShiftAttendanceScheduler tu dong danh ABSENT
-- neu Staff khong check-in truoc khi het ca (xem StaffShift.AttendanceStatus).
--
-- Chay 1 lan tren moi database truoc khi deploy code co doi StaffShift /
-- StaffShiftServiceImpl / StaffShiftAttendanceScheduler.
-- An toan chay nhieu lan: tu bo qua neu cot da ton tai.

SET @db = DATABASE();

SET @sql = IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'staff_shift' AND COLUMN_NAME = 'check_in_time') = 0,
  'ALTER TABLE staff_shift ADD COLUMN check_in_time DATETIME NULL AFTER working_date',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql = IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'staff_shift' AND COLUMN_NAME = 'check_out_time') = 0,
  'ALTER TABLE staff_shift ADD COLUMN check_out_time DATETIME NULL AFTER check_in_time',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql = IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'staff_shift' AND COLUMN_NAME = 'attendance_status') = 0,
  'ALTER TABLE staff_shift ADD COLUMN attendance_status VARCHAR(20) NOT NULL DEFAULT ''NOT_STARTED'' AFTER check_out_time',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql = IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'staff_shift' AND COLUMN_NAME = 'is_active') = 0,
  'ALTER TABLE staff_shift ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER attendance_status',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
