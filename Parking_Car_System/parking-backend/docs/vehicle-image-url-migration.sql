-- Them cot image_url cho vehicle: driver tu dan URL anh xe cua minh (khong
-- luu file/binary, chi luu duong dan) de trang "Xe cua toi" hien anh that
-- thay icon mac dinh, tang tinh xac thuc.
--
-- Chay 1 lan tren moi database truoc khi deploy code co doi Vehicle /
-- VehicleRequest / VehicleServiceImpl.

ALTER TABLE vehicle ADD COLUMN image_url VARCHAR(500) NULL AFTER color;
