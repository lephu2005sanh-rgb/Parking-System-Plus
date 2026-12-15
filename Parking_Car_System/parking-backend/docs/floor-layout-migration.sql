-- Bản vẽ mặt bằng tầng (nhập từ CAD DXF) để dựng 3D. Ô thật vẫn ở parking_slot, khớp theo mã ô.
-- Idempotent; backend cũng tự chạy lệnh này khi khởi động (FloorLayoutSchema).

CREATE TABLE IF NOT EXISTS floor_layout (
  floor_id INT NOT NULL,
  layout_json LONGTEXT NOT NULL,
  source_name VARCHAR(255) NULL,
  slot_count INT NOT NULL,
  updated_by INT NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (floor_id),
  CONSTRAINT fk_floor_layout_floor FOREIGN KEY (floor_id) REFERENCES floor (floor_id) ON DELETE CASCADE
);
