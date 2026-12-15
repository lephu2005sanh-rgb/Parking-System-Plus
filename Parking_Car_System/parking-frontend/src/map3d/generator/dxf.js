// Đọc / ghi bản vẽ CAD dạng DXF (ASCII) cho bãi đỗ.
//
// DWG là định dạng nhị phân đóng của AutoCAD: không đọc trực tiếp; trong AutoCAD dùng "Save As → DXF".
//
// Đọc: lấy mọi đa tuyến khép kín (LWPOLYLINE / POLYLINE) và chữ (TEXT / MTEXT).
//   - Ranh giới bãi = đa tuyến khép kín có diện tích lớn nhất (hoặc nằm trên lớp tên chứa BOUNDARY / RANH).
//   - Ô đỗ = đa tuyến 4 đỉnh gần chữ nhật, cạnh ngắn 1,8–4,5 m, cạnh dài 4–7 m.
//   - Mã ô = chữ nằm trong ô; khu = tên lớp dạng KHU-A / ZONE_B…, hoặc phần trước dấu "-" cuối của mã ô.
//   - Ô rộng ≥ 3,4 m, hoặc lớp / mã có chữ XL, ACCESSIBLE, DISABLED → ô xe lăn.
//   - Cổng: chữ có "VÀO"/"VAO"/"IN" hoặc "RA"/"OUT" nằm ngoài các ô.
// Đơn vị lấy từ $INSUNITS (4 = mm, 5 = cm, 6 = m; không có thì đoán theo cỡ ô).
// Kết quả cùng dạng với generateLot() để dùng chung bộ vẽ 3D.

const UNIT_SCALE = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1 };

/** Tách DXF thành các cặp (mã nhóm, giá trị). */
function pairs(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  for (let i = 0; i + 1 < lines.length; i += 2) out.push([parseInt(lines[i].trim(), 10), lines[i + 1].trim()]);
  return out;
}

/** Đọc các thực thể cần dùng. */
export function parseDxf(text) {
  const ps = pairs(text);
  let insunits = null;
  const entities = [];
  let section = null;
  let cur = null;
  const flush = () => {
    if (cur) entities.push(cur);
    cur = null;
  };
  for (let i = 0; i < ps.length; i++) {
    const [code, val] = ps[i];
    if (code === 0) {
      flush();
      if (val === 'SECTION') {
        section = ps[i + 1]?.[1];
        continue;
      }
      if (val === 'ENDSEC') {
        section = null;
        continue;
      }
      if (section === 'ENTITIES' || section === 'BLOCKS') {
        if (val === 'LWPOLYLINE') cur = { type: 'poly', layer: '0', pts: [], closed: false };
        else if (val === 'POLYLINE') cur = { type: 'oldpoly', layer: '0', pts: [], closed: false };
        else if (val === 'VERTEX' && entities.length && entities[entities.length - 1].type === 'oldpoly') {
          cur = { type: 'vertex', target: entities[entities.length - 1] };
        } else if (val === 'SEQEND') cur = null;
        else if (val === 'TEXT' || val === 'MTEXT') cur = { type: 'text', layer: '0', x: 0, y: 0, text: '' };
        else cur = null;
      }
      continue;
    }
    if (section === 'HEADER' && code === 9 && val === '$INSUNITS') {
      insunits = parseInt(ps[i + 1]?.[1], 10);
      continue;
    }
    if (!cur) continue;
    if (cur.type === 'vertex') {
      if (code === 10) cur.target.pts.push([parseFloat(val), 0]);
      else if (code === 20) cur.target.pts[cur.target.pts.length - 1][1] = parseFloat(val);
      continue;
    }
    if (code === 8) cur.layer = val;
    if (cur.type === 'poly' || cur.type === 'oldpoly') {
      if (code === 70) cur.closed = (parseInt(val, 10) & 1) === 1;
      if (cur.type === 'poly' && code === 10) cur.pts.push([parseFloat(val), 0]);
      if (cur.type === 'poly' && code === 20) cur.pts[cur.pts.length - 1][1] = parseFloat(val);
    } else if (cur.type === 'text') {
      if (code === 10) cur.x = parseFloat(val);
      if (code === 20) cur.y = parseFloat(val);
      if (code === 1 || code === 3) cur.text += val.replace(/\\[A-Za-z][^;]*;|[{}]/g, '');
    }
  }
  flush();
  const polys = entities
    .filter((e) => e.type === 'poly' || e.type === 'oldpoly')
    .map((e) => {
      const pts = e.pts.slice();
      // đa tuyến "gần khép": điểm cuối trùng điểm đầu
      if (pts.length > 3) {
        const [a, b] = [pts[0], pts[pts.length - 1]];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) {
          pts.pop();
          return { layer: e.layer, pts, closed: true };
        }
      }
      return { layer: e.layer, pts, closed: e.closed };
    });
  const texts = entities.filter((e) => e.type === 'text' && e.text);
  return { insunits, polys, texts };
}

const area = (pts) => Math.abs(pts.reduce((s, p, i) => {
  const q = pts[(i + 1) % pts.length];
  return s + p[0] * q[1] - q[0] * p[1];
}, 0)) / 2;

function inside([x, y], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Đa tuyến 4 đỉnh gần chữ nhật → { cx, cy, w, l, heading } (đơn vị bản vẽ). */
function asRect(pts) {
  if (pts.length !== 4) return null;
  const e = [0, 1, 2, 3].map((i) => {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    return { len: Math.hypot(b[0] - a[0], b[1] - a[1]), ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  });
  if (Math.abs(e[0].len - e[2].len) > 0.05 * e[0].len || Math.abs(e[1].len - e[3].len) > 0.05 * e[1].len) return null;
  const dot = Math.abs(Math.cos(e[0].ang - e[1].ang));
  if (dot > 0.08) return null; // không vuông góc
  const long = e[0].len >= e[1].len ? e[0] : e[1];
  const short = e[0].len >= e[1].len ? e[1] : e[0];
  const cx = pts.reduce((s, p) => s + p[0], 0) / 4;
  const cy = pts.reduce((s, p) => s + p[1], 0) / 4;
  return { cx, cy, w: short.len, l: long.len, heading: long.ang };
}

function zoneFromLayer(layer) {
  const m = /(?:KHU|ZONE)[\s_-]*([A-Z0-9]+(?:-[A-Z0-9]+)?)/i.exec((layer || '').replace(/[-_ ]?(XL|ACCESSIBLE|DISABLED)$/i, ''));
  return m ? m[1].toUpperCase() : null;
}

const isAccTag = (s) => /\b(XL|ACCESSIBLE|DISABLED|HANDICAP)\b/i.test(s || '');

/**
 * Bản vẽ DXF → mặt bằng bãi (mét, gốc ở góc dưới-trái ranh giới).
 * @returns {{ lot, report: { unit, scale, polys, stalls, skipped, texts } }}
 */
export function lotFromDxf(text) {
  const { insunits, polys, texts } = parseDxf(text);
  const closed = polys.filter((p) => p.closed && p.pts.length >= 3);
  if (!closed.length) throw new Error('Bản vẽ không có đa tuyến khép kín nào (ranh giới / ô đỗ).');

  // Đơn vị: theo $INSUNITS, không có thì đoán từ cỡ ô (cạnh ngắn ~2,5 → m; ~2500 → mm)
  let scale = UNIT_SCALE[insunits];
  if (!scale) {
    const shorts = closed.map((p) => asRect(p.pts)).filter(Boolean).map((r) => r.w).sort((a, b) => a - b);
    const med = shorts.length ? shorts[Math.floor(shorts.length / 2)] : 1;
    scale = med > 500 ? 0.001 : med > 50 ? 0.01 : 1;
  }
  const S = (pts) => pts.map(([x, y]) => [x * scale, y * scale]);

  const boundaryLayer = closed.filter((p) => /BOUNDARY|RANH|OUTLINE/i.test(p.layer));
  const outlineRaw = (boundaryLayer.length ? boundaryLayer : closed).reduce((a, b) => (area(b.pts) > area(a.pts) ? b : a));
  let outline = S(outlineRaw.pts);
  const minX = Math.min(...outline.map((p) => p[0]));
  const minY = Math.min(...outline.map((p) => p[1]));
  const T = ([x, y]) => [x * scale - minX, y * scale - minY];
  outline = outline.map(([x, y]) => [x - minX, y - minY]);

  const textsM = texts.map((t) => ({ ...t, p: T([t.x, t.y]) }));
  const stalls = [];
  let skipped = 0;
  for (const p of closed) {
    if (p === outlineRaw) continue;
    const r = asRect(S(p.pts));
    if (!r || r.w < 1.8 || r.w > 4.5 || r.l < 4 || r.l > 7) {
      skipped += 1;
      continue;
    }
    const poly = p.pts.map(T);
    const [cx, cy] = [r.cx - minX, r.cy - minY];
    const label = textsM.find((t) => inside(t.p, poly));
    stalls.push({
      x: cx, y: cy, w: r.w, l: r.l, heading: r.heading,
      code: label ? label.text.trim().toUpperCase() : null,
      layer: p.layer,
      accessible: r.w >= 3.4 || isAccTag(p.layer) || isAccTag(label?.text),
    });
  }
  if (!stalls.length) throw new Error('Không nhận ra ô đỗ nào (cần đa tuyến chữ nhật khép kín cỡ ô xe).');

  // Khu: theo lớp, hoặc theo mã ô; còn lại gom "A"
  for (const s of stalls) {
    const byCode = s.code && s.code.includes('-') ? s.code.slice(0, s.code.lastIndexOf('-')) : null;
    s.zone = zoneFromLayer(s.layer) || byCode || 'A';
  }
  // Ô chưa có mã: đánh số theo khu, trái → phải, dưới → trên
  const byZone = new Map();
  for (const s of stalls) {
    if (!byZone.has(s.zone)) byZone.set(s.zone, []);
    byZone.get(s.zone).push(s);
  }
  for (const [zone, list] of byZone) {
    const taken = new Set(list.filter((s) => s.code).map((s) => s.code));
    let n = 0;
    list.sort((a, b) => (Math.abs(a.y - b.y) > 1.5 ? a.y - b.y : a.x - b.x));
    for (const s of list) {
      if (s.code) continue;
      let code;
      do {
        n += 1;
        code = `${zone}-${String(n).padStart(2, '0')}`;
      } while (taken.has(code));
      s.code = code;
    }
  }

  // Cổng từ chữ nằm ngoài ô
  const gates = textsM
    .filter((t) => !stalls.some((s) => Math.hypot(s.x - t.p[0], s.y - t.p[1]) < s.l / 2))
    .map((t) => {
      const u = t.text.toUpperCase();
      if (/(^|[^A-ZÀ-Ỹ])(VÀO|VAO|IN|ENTRY|ENTRANCE)([^A-ZÀ-Ỹ]|$)/.test(u)) return { kind: 'in', label: 'Cổng vào', x: t.p[0], y: t.p[1] };
      if (/(^|[^A-ZÀ-Ỹ])(RA|OUT|EXIT)([^A-ZÀ-Ỹ]|$)/.test(u)) return { kind: 'out', label: 'Cổng ra', x: t.p[0], y: t.p[1] };
      return null;
    })
    .filter(Boolean);

  const length = Math.max(...outline.map((p) => p[0]));
  const depth = Math.max(...outline.map((p) => p[1]));
  const round = (v) => Math.round(v * 1000) / 1000;
  const slots = stalls.map((s) => ({
    x: round(s.x), y: round(s.y), w: round(s.w), l: round(s.l), heading: s.heading,
    zone: s.zone, code: s.code, ...(s.accessible ? { accessible: true } : {}),
  }));
  // Nhãn khu đặt ở tâm các ô của khu (thường rơi vào làn giữa hai dãy)
  const zones = [...byZone.entries()].map(([zone, list]) => ({
    zone,
    count: list.length,
    label: { x: list.reduce((a, s) => a + s.x, 0) / list.length, y: list.reduce((a, s) => a + s.y, 0) / list.length },
  }));
  const unit = { 1: 'inch', 2: 'feet', 4: 'mm', 5: 'cm', 6: 'm' }[insunits] || `đoán (×${scale})`;
  return {
    lot: {
      outline,
      size: { length, depth },
      oneWay: false,
      aisles: [],
      endLanes: [],
      slots,
      zones,
      gates,
      stats: { total: slots.length, zones: zones.length, area: round(area(outline)), areaPerSlot: round(area(outline) / slots.length) },
    },
    report: { unit, scale, polys: closed.length, stalls: slots.length, skipped, texts: texts.length, gates: gates.length },
  };
}

/* ───────────────────────── Ghi DXF ───────────────────────── */

const fmt = (v) => (Math.round(v * 1000) / 1000).toString();

function lw(layer, pts) {
  const out = ['0', 'LWPOLYLINE', '8', layer, '90', String(pts.length), '70', '1'];
  for (const [x, y] of pts) out.push('10', fmt(x), '20', fmt(y));
  return out;
}

function txt(layer, x, y, h, s) {
  return ['0', 'TEXT', '8', layer, '10', fmt(x), '20', fmt(y), '30', '0', '40', fmt(h), '1', s, '72', '1', '11', fmt(x), '21', fmt(y), '31', '0', '73', '2'];
}

/**
 * Mặt bằng bãi → DXF (ASCII, đơn vị mét). Lớp: RANH_GIOI, KHU-<khu>[-XL], MA_O, CONG.
 * Truyền mảng nhiều tầng thì các tầng được xếp chồng theo trục y, cách nhau 10 m.
 * Mở được bằng AutoCAD / LibreCAD / QCAD.
 */
export function lotToDxf(lots, corners) {
  const list = Array.isArray(lots) ? lots : [lots];
  const out = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  let dy = 0;
  for (const lot of list) {
    const sh = (pts) => pts.map(([x, y]) => [x, y + dy]);
    out.push(...lw('RANH_GIOI', sh(lot.outline)));
    for (const s of lot.slots) {
      out.push(...lw(`KHU-${s.zone}${s.accessible ? '-XL' : ''}`, sh(corners(s))));
      out.push(...txt('MA_O', s.x, s.y + dy, 0.45, s.code));
    }
    for (const g of lot.gates) {
      const label = { in: 'VAO', out: 'RA', ramp: 'RAMP' }[g.kind] || 'CONG';
      out.push(...txt('CONG', g.x, g.y + dy, 1, label));
    }
    dy += lot.size.depth + 10;
  }
  out.push('0', 'ENDSEC', '0', 'EOF');
  return `${out.join('\n')}\n`;
}
