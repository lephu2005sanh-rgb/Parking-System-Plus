-- Quyền phụ của nhân viên (bật/tắt từng việc). Không có dòng = dùng mặc định (bật).
-- Idempotent; backend cũng tự chạy lệnh này khi khởi động (StaffPermissionSchema).

CREATE TABLE IF NOT EXISTS staff_permission (
  user_id INT NOT NULL,
  permission VARCHAR(40) NOT NULL,
  granted BOOLEAN NOT NULL,
  updated_by INT NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (user_id, permission),
  CONSTRAINT fk_staff_permission_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);
