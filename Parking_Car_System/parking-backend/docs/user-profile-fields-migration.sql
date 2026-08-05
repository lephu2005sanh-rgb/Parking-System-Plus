-- Them cac truong ho so mo rong cho users: ngay sinh, tinh/thanh, dia chi,
-- va anh dai dien (URL, khong luu file trong DB) — phuc vu trang "Ho so"
-- cua Driver.
--
-- Chay 1 lan tren moi database truoc khi deploy code co doi User /
-- UpdateProfileRequest / UserProfileResponse / UserProfileServiceImpl.

ALTER TABLE users ADD COLUMN date_of_birth DATE NULL AFTER phone;
ALTER TABLE users ADD COLUMN city VARCHAR(100) NULL AFTER date_of_birth;
ALTER TABLE users ADD COLUMN address VARCHAR(255) NULL AFTER city;
ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500) NULL AFTER address;
