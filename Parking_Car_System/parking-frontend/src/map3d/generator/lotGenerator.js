// Sinh mặt bằng bãi đỗ từ vài thông số (bản khảo — "sinh bãi từ mẫu").
// Đơn vị: mét. Khung toạ độ: x dọc chiều dài bãi, y theo chiều sâu, gốc ở góc dưới-trái; đường công cộng
// nằm phía y < 0 (cạnh dưới), cổng vào ở đầu trái, cổng ra ở đầu phải.
//
// Bố cục kinh điển của các bản vẽ bãi mặt đất: các "mô-đun" xếp chồng theo chiều sâu, mỗi mô-đun là
// một làn chạy giữa hai dãy ô (dãy sát hàng rào ở mép ngoài, dãy quay lưng vào nhau ở giữa). Hai đầu bãi là
// làn nối. Góc đỗ 90° chạy 2 chiều, vào/ra chung cổng trái. Góc chéo / song song chạy 1 chiều kiểu
// "răng lược": vào cổng trái → đi lên làn nối trái → rẽ vào làn nào cũng chạy sang phải → gom về làn nối
// phải → đi xuống cổng ra bên phải. Mọi ô chéo nghiêng cùng một phía nên rẽ vào luôn là góc nhọn.
//
// Ô mặc định 2,5 × 5 m thoả mức tối thiểu 2,3 × 5 m của QCVN 13:2018/BXD (điều 2.2.1.25); ô xe lăn rộng 3,5 m
// theo cùng điều. Bề rộng làn là thông lệ, chưa đối chiếu quy chuẩn (xem standards.js).

import { QCVN13 } from './standards';

export const LAYOUT_PRESETS = {
  perpendicular: { label: 'Vuông góc 90° (2 chiều)', angle: 90, stallW: 2.5, stallL: 5.0, aisle: 6.0 },
  angled60: { label: 'Chéo 60° (1 chiều)', angle: 60, stallW: 2.5, stallL: 5.0, aisle: 4.5 },
  angled45: { label: 'Chéo 45° (1 chiều)', angle: 45, stallW: 2.5, stallL: 5.0, aisle: 4.0 },
  parallel: { label: 'Song song (1 chiều)', angle: 0, stallW: 2.5, stallL: 6.0, aisle: 3.5 },
};

const ZONE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const rad = (d) => (d * Math.PI) / 180;
const round = (v, p = 100) => Math.round(v * p) / p;

/** Chiều sâu một dãy ô (vuông góc với làn) và bước giữa hai ô liền nhau dọc làn. */
export function stallGeometry({ angle, stallW, stallL }) {
  if (angle === 0) return { depth: stallW, pitch: stallL, reach: 0 };
  const a = rad(angle);
  return {
    depth: stallL * Math.sin(a) + stallW * Math.cos(a),
    pitch: stallW / Math.sin(a),
    // Phần ô chéo "lấn" dọc làn ở đầu dãy, phải chừa ra để ô đầu/cuối không chờm vào làn nối.
    reach: angle === 90 ? 0 : stallL * Math.cos(a),
  };
}

/** Kiểm tra điểm trong đa giác (ray casting). */
export function pointInPolygon([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 4 góc của ô (tâm, trục dọc ô theo hướng heading, rộng w, dài l). */
export function slotCorners({ x, y, heading, w, l }) {
  const ux = Math.cos(heading);
  const uy = Math.sin(heading);
  const vx = -uy;
  const vy = ux;
  return [
    [x + ux * (l / 2) + vx * (w / 2), y + uy * (l / 2) + vy * (w / 2)],
    [x + ux * (l / 2) - vx * (w / 2), y + uy * (l / 2) - vy * (w / 2)],
    [x - ux * (l / 2) - vx * (w / 2), y - uy * (l / 2) - vy * (w / 2)],
    [x - ux * (l / 2) + vx * (w / 2), y - uy * (l / 2) + vy * (w / 2)],
  ];
}

/**
 * @param {object} p
 * @param {number} p.length   chiều dài bãi (m), dọc đường
 * @param {number} p.depth    chiều sâu bãi (m)
 * @param {number} p.angle    90 | 60 | 45 | 0 (song song)
 * @param {number} p.stallW   bề rộng ô (m)
 * @param {number} p.stallL   chiều dài ô (m)
 * @param {number} p.aisle    bề rộng làn (m)
 * @param {number} [p.endLane] bề rộng làn nối ở hai đầu (m), mặc định = max(làn, 6)
 * @param {Array<[number,number]>} [p.outline] ranh giới thật (m, cùng khung toạ độ); ô nào lọt ra ngoài thì bỏ
 * @param {number} [p.accessible=0] số ô cho xe lăn (rộng 3,5 m), đặt đầu dãy khu A gần cổng vào
 */
export function generateLot(p) {
  const { length, depth, angle, stallW, stallL, aisle } = p;
  const endLane = p.endLane ?? Math.max(aisle, 6);
  const outline = p.outline ?? [[0, 0], [length, 0], [length, depth], [0, depth]];
  const oneWay = angle !== 90;
  const g = stallGeometry({ angle, stallW, stallL });

  const moduleDepth = aisle + 2 * g.depth;
  const modules = Math.max(0, Math.floor(depth / moduleDepth));
  const spare = depth - modules * moduleDepth;

  const x0 = endLane + (oneWay ? g.reach : 0);
  const x1 = length - endLane;
  const perRow = Math.max(0, Math.floor((x1 - x0) / g.pitch));
  const used = perRow * g.pitch;
  const xStart = x0 + (x1 - x0 - used) / 2;

  const slots = [];
  const aisles = [];
  const zones = [];

  for (let m = 0; m < modules; m++) {
    const zone = ZONE_LETTERS[m] || `Z${m}`;
    const yBase = spare / 2 + m * moduleDepth;
    const yAisle0 = yBase + g.depth;
    const yAisle1 = yAisle0 + aisle;
    // Chiều chạy của làn: 1 chiều thì luôn sang phải (+x); 2 chiều để 0.
    const dir = oneWay ? 1 : 0;
    aisles.push({ zone, x0: endLane, x1: length - endLane, y0: yAisle0, y1: yAisle1, dir });

    let n = 0;
    const rows = [
      { edgeY: yAisle0, side: -1 }, // dãy phía dưới làn
      { edgeY: yAisle1, side: 1 }, // dãy phía trên làn
    ];
    rows.forEach((row, ri) => {
      // Dãy dưới của khu A (gần cổng vào) nhận các ô xe lăn: rộng hơn nên bước dọc làn lớn hơn.
      const nAcc = m === 0 && ri === 0 && angle !== 0 ? Math.max(0, p.accessible || 0) : 0;
      const sinA = angle === 0 ? 1 : Math.sin(rad(angle));
      let cursor = xStart;
      for (let k = 0; ; k++) {
        const isAcc = k < nAcc;
        const w = isAcc ? QCVN13.accessibleW : stallW;
        const pitch = angle === 0 ? stallL : w / sinA;
        if (cursor + pitch > xStart + used + 1e-6) break;
        const ax = cursor + pitch / 2; // điểm "miệng ô" dọc mép làn
        cursor += pitch;
        let heading;
        let cx;
        let cy;
        if (angle === 0) {
          heading = 0;
          cx = ax;
          cy = row.edgeY + row.side * (stallW / 2);
        } else {
          const a = rad(angle);
          const d = dir || 1;
          // Trục ô hướng từ làn vào trong, nghiêng thuận chiều xe chạy để rẽ vào góc nhọn.
          heading = Math.atan2(row.side * Math.sin(a), d * Math.cos(a));
          const ux = Math.cos(heading);
          const uy = Math.sin(heading);
          cx = ax + ux * (stallL / 2);
          cy = row.edgeY + uy * (stallL / 2);
          // Kéo tâm sao cho mép trong của ô chạm đúng mép làn (bù phần nửa bề rộng ô khi nghiêng).
          cy += row.side * (w / 2) * Math.cos(a);
        }
        const slot = { x: round(cx), y: round(cy), heading, w, l: stallL };
        if (!slotCorners(slot).every((c) => pointInPolygon(c, outline))) continue;
        n += 1;
        slots.push({ ...slot, zone, code: `${zone}-${String(n).padStart(2, '0')}`, ...(isAcc ? { accessible: true } : {}) });
      }
    });
    zones.push({ zone, count: n });
  }

  // Cổng ở cạnh dưới (giáp đường), giữa làn nối hai đầu. Bãi 90° 2 chiều thì cổng trái vừa vào vừa ra.
  const gates = [
    { kind: 'in', label: oneWay ? 'Cổng vào' : 'Cổng vào / ra', x: endLane / 2, y: 0 },
    ...(oneWay ? [{ kind: 'out', label: 'Cổng ra', x: length - endLane / 2, y: 0 }] : []),
  ];

  const area = length * depth;
  return {
    params: { ...p, endLane },
    outline,
    size: { length, depth },
    oneWay,
    aisles,
    // dir: chiều chạy dọc y (1 chiều: trái đi lên, phải đi xuống); 0 = 2 chiều.
    endLanes: [
      { x0: 0, x1: endLane, y0: 0, y1: depth, dir: oneWay ? 1 : 0 },
      { x0: length - endLane, x1: length, y0: 0, y1: depth, dir: oneWay ? -1 : 0 },
    ],
    slots,
    zones,
    gates,
    stats: {
      total: slots.length,
      zones: zones.length,
      areaPerSlot: slots.length ? round(area / slots.length, 10) : null,
      area: round(area, 1),
    },
  };
}
