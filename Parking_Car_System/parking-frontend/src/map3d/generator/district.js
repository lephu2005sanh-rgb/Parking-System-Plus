// Sinh khu phố quanh bãi cho trang xem thử: chia vùng quanh bãi thành ô phố (lưới đường), mỗi ô phố chia lô
// thành nhà cao tầng hoặc vườn nhỏ, phủ kín tới rìa khu vực. Không đặt gì lên bãi và các dải cảnh đã có
// (đường chính, sông, công viên, nhà ga). Toạ độ mét cùng khung với lotGenerator. Thuần JS để test được.

const rand = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Khu vực mô phỏng: bãi + `radius` m mỗi phía. */
export function districtArea(L, D, radius = 140) {
  return { x0: -radius, x1: L + radius, y0: -radius, y1: D + radius };
}

/** Đường chính / sông được kéo dài tới rìa khu vực theo chiều x. */
export function extendContext(context, area) {
  return context.map((c) => (c.kind === 'road' || c.kind === 'water' ? { ...c, x0: area.x0, x1: area.x1 } : c));
}

/**
 * @param {object} p
 * @param {number} p.L, p.D     kích thước bãi (m)
 * @param {Array}  p.context     dải cảnh (đã kéo dài)
 * @param {object} p.area        vùng mô phỏng
 * @param {number} [p.cell=56]   cạnh ô phố (gồm nửa lòng đường mỗi bên)
 * @param {number} [p.road=9]    bề rộng đường phố
 */
export function districtLayout({ L, D, context, area, cell = 56, road = 9, seed = 7 }) {
  const r = rand(seed + Math.round(L * 13 + D * 7));
  const reserved = [
    { x0: -10, x1: L + 10, y0: -4, y1: D + 4 },
    ...context.map((c) => ({ x0: c.x0 - 2, x1: c.x1 + 2, y0: Math.min(c.y0, c.y1) - 2, y1: Math.max(c.y0, c.y1) + 2 })),
  ];
  const roads = [];
  const sidewalks = [];
  const buildings = [];
  const trees = [];
  const plazas = [];

  const cx0 = Math.floor(area.x0 / cell) * cell;
  const cy0 = Math.floor(area.y0 / cell) * cell;
  for (let x = cx0; x + cell <= area.x1 + 1e-6; x += cell) {
    for (let y = cy0; y + cell <= area.y1 + 1e-6; y += cell) {
      const c = { x0: x, x1: x + cell, y0: y, y1: y + cell };
      if (x < area.x0 - 1e-6 || y < area.y0 - 1e-6) continue;
      // Cắt bớt phần ô phố chồng lên dải đã dùng (đường chính, sông…) thay vì bỏ cả ô, để không hở đất trống.
      const cut = { x0: false, x1: false, y0: false, y1: false };
      let ok = true;
      for (const q of reserved) {
        if (!overlaps(c, q)) continue;
        // giữ phần còn lại lớn nhất khi cắt theo một trong bốn cạnh của dải chồng lên
        const opts = [
          { r: { ...c, x1: q.x0 }, side: 'x1' }, { r: { ...c, x0: q.x1 }, side: 'x0' },
          { r: { ...c, y1: q.y0 }, side: 'y1' }, { r: { ...c, y0: q.y1 }, side: 'y0' },
        ].filter((o) => o.r.x1 - o.r.x0 >= 22 && o.r.y1 - o.r.y0 >= 22);
        if (!opts.length) { ok = false; break; }
        const best = opts.reduce((m, o) => ((o.r.x1 - o.r.x0) * (o.r.y1 - o.r.y0) > (m.r.x1 - m.r.x0) * (m.r.y1 - m.r.y0) ? o : m));
        Object.assign(c, best.r);
        cut[best.side] = true;
      }
      if (!ok) continue;
      const h = road / 2;
      // nửa lòng đường quanh ô – ghép với ô bên cạnh thành đường đầy đủ; cạnh bị cắt giáp dải sẵn có nên bỏ
      if (!cut.y0) roads.push({ x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y0 + h });
      if (!cut.y1) roads.push({ x0: c.x0, x1: c.x1, y0: c.y1 - h, y1: c.y1 });
      if (!cut.x0) roads.push({ x0: c.x0, x1: c.x0 + h, y0: c.y0, y1: c.y1 });
      if (!cut.x1) roads.push({ x0: c.x1 - h, x1: c.x1, y0: c.y0, y1: c.y1 });
      const blk = {
        x0: c.x0 + (cut.x0 ? 0 : h), x1: c.x1 - (cut.x1 ? 0 : h), y0: c.y0 + (cut.y0 ? 0 : h), y1: c.y1 - (cut.y1 ? 0 : h),
      };
      sidewalks.push(blk);
      const inner = { x0: blk.x0 + 2.5, x1: blk.x1 - 2.5, y0: blk.y0 + 2.5, y1: blk.y1 - 2.5 };
      // cây dọc vỉa hè
      for (let t = blk.x0 + 4; t < blk.x1 - 3; t += 10) {
        trees.push({ x: t, y: blk.y0 + 1.2 }, { x: t, y: blk.y1 - 1.2 });
      }
      // chia lô 2×2, đôi khi 3×2
      const nx = r() < 0.35 ? 3 : 2;
      const ny = 2;
      const pw = (inner.x1 - inner.x0) / nx;
      const pd = (inner.y1 - inner.y0) / ny;
      const dist = Math.hypot((c.x0 + c.x1) / 2 - L / 2, (c.y0 + c.y1) / 2 - D / 2);
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < ny; j++) {
          const p = { x0: inner.x0 + i * pw + 1, x1: inner.x0 + (i + 1) * pw - 1, y0: inner.y0 + j * pd + 1, y1: inner.y0 + (j + 1) * pd - 1 };
          if (r() < 0.12) {
            plazas.push(p);
            for (let k = 0; k < 4; k++) {
              trees.push({ x: p.x0 + 2 + r() * (p.x1 - p.x0 - 4), y: p.y0 + 2 + r() * (p.y1 - p.y0 - 4) });
            }
            continue;
          }
          const w = (p.x1 - p.x0) * (0.75 + r() * 0.25);
          const d = (p.y1 - p.y0) * (0.75 + r() * 0.25);
          const tall = r() < 0.15 ? 2.2 : 1;
          const py = (p.y0 + p.y1) / 2;
          let h = Math.round((7 + r() * 22 + dist * 0.05) * tall);
          // Phía trước bãi (hướng nhìn mặc định) chỉ là nhà phố thấp, cao dần khi xa ra, để không che bãi.
          if (py < 0) h = Math.min(h, Math.round(5 + r() * 3 + Math.max(0, -py - 20) * 0.18));
          buildings.push({ x: (p.x0 + p.x1) / 2, y: py, w, d, h, pal: Math.floor(r() * 5) });
        }
      }
    }
  }
  return { roads, sidewalks, buildings, trees, plazas, reserved };
}
