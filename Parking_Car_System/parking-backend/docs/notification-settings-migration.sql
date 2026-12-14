-- Cai dat thong bao cua khach (Tai khoan -> Thong bao): bat/tat email xac nhan,
-- email bien lai, tu them lich hen (loi moi lich trong email), nhac truoc bao lau.
-- Backend tu chay cau lenh nay luc khoi dong (config/NotificationSettingSchema.java);
-- file nay de chay tay neu can. Chua co dong nao cho user = dung mac dinh (bat het, nhac 30 phut).

CREATE TABLE IF NOT EXISTS user_notification_settings (
  user_id INT NOT NULL PRIMARY KEY,
  email_booking BOOLEAN NOT NULL DEFAULT TRUE,
  email_receipt BOOLEAN NOT NULL DEFAULT TRUE,
  calendar_invite BOOLEAN NOT NULL DEFAULT TRUE,
  reminder_minutes INT NOT NULL DEFAULT 30,
  updated_at DATETIME NULL,
  CONSTRAINT fk_notification_settings_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);
