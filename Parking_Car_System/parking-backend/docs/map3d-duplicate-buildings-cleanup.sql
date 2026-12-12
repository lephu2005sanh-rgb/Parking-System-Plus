-- FRS-30 (SRS v3.5): don bai trung truoc khi dua len ban do 3 cap.
-- Ban do chi giu 4 bai demo da duyet: FPT HCM, Ben Bach Dang, Le Van Tam, Tan Son Nhat
-- (ten co dau, do DataInitializer seed). Cac ban ghi cu ten khong dau / Tao Dan bi an
-- (is_active = 0), KHONG xoa, de booking/session/payment cu van tra cuu duoc.
-- Chay lai nhieu lan van an toan.

UPDATE parking_building
SET is_active = 0
WHERE is_active = 1
  AND name IN (
      'Bai xe Ben Bach Dang',      -- trung voi 'Bãi xe Bến Bạch Đằng'
      'Bai xe Tao Dan',            -- khong nam trong 4 bai demo
      'Bai xe Cong vien Tao Dan'   -- trung Tao Dan, 0 o
  );

SELECT building_id, name, is_active FROM parking_building ORDER BY building_id;
