-- Kết nối Google Calendar của khách (ParkSmart tự thêm lịch gửi xe sau khi thanh toán).
-- Backend tự chạy câu lệnh này lúc khởi động (GoogleCalendarSchema); file để chạy tay trên server nếu cần.
CREATE TABLE IF NOT EXISTS user_google_calendar (
  user_id INT NOT NULL PRIMARY KEY,
  google_email VARCHAR(255) NULL,
  refresh_token_enc VARCHAR(2048) NOT NULL,
  connected_at DATETIME NOT NULL,
  CONSTRAINT fk_google_calendar_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);
