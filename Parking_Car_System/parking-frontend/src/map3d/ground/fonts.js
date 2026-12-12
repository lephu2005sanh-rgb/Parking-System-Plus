// Plus Jakarta Sans 800 (font của mockup) cho chữ trên nền 3D – troika vẽ chữ SDF nên nét ở mọi mức zoom.
// troika chỉ nhận MỘT url font và chưa đọc được woff2, nên dùng file woff đã gộp sẵn bộ con latin +
// vietnamese (18 KB, tạo bằng tools/map3d/font/build.js).
import plusJakarta800 from '../assets/PlusJakartaSans-800-vi.woff?url';

export const MAP_FONT_800 = plusJakarta800;
