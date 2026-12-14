// Đọc khu xung quanh bãi FPT (data/fpt-context.html – đoạn CSS 3D xuất từ mockup) thành dữ liệu WebGL:
// - svg: nền (đất, kênh rạch, đường, tên đường) – vẽ bằng SvgGround, có mask mờ dần.
// - walls: mỗi <div rotateZ(a) rotateX(90deg)> là một bức tường đứng: từ (left, top) dài `width` theo góc a,
//   cao `height`, màu rgba (độ mờ đã tính sẵn theo khoảng cách như mockup).
// - roofs: mỗi <div translateZ(h)> chứa <polygon> là mái ở độ cao h (toạ độ cục bộ + left/top).
// - labels: nhãn địa điểm (tên toà nhà / trường / khu) – <div translateZ(h) {{bb}}> chứa chữ, như nhãn trên bản đồ.

const NUM = '(-?[\\d.]+)';

/** 'rgba(r,g,b,a)' | '#rrggbb' → [r, g, b, a] (0..1). */
export function parseRgba(s) {
  const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+))?\s*\)/);
  if (m) return [m[1] / 255, m[2] / 255, m[3] / 255, m[4] != null ? Number(m[4]) : 1];
  const v = parseInt(s.replace('#', ''), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
}

function styleNum(style, key) {
  const m = style.match(new RegExp(`${key}:\\s*${NUM}px`));
  return m ? Number(m[1]) : 0;
}

export function parseLotContext(html) {
  const svgStart = html.indexOf('<svg');
  const svgEnd = html.indexOf('</svg>', svgStart) + 6;
  const svg = html.slice(svgStart, svgEnd);
  const rest = html.slice(svgEnd);

  const walls = [];
  const roofs = [];
  const labels = [];
  const labelRe = /<div style="position: absolute; left: (-?[\d.]+)px; top: (-?[\d.]+)px; width: 0; height: 0; transform: translateZ\((-?[\d.]+)px\) \{\{bb\}\}"><div[^>]*>([^<]+)<\/div><\/div>/g;
  for (const m of html.matchAll(labelRe)) labels.push({ x: Number(m[1]), y: Number(m[2]), z: Number(m[3]), name: m[4] });
  const divRe = /<div style="([^"]*)">(?:([\s\S]*?)<\/div>)?/g;
  for (const m of rest.matchAll(divRe)) {
    const style = m[1];
    const left = styleNum(style, 'left');
    const top = styleNum(style, 'top');
    const rot = style.match(new RegExp(`rotateZ\\(${NUM}deg\\)\\s*rotateX\\(90deg\\)`));
    if (rot) {
      const bg = style.match(/background:\s*(rgba?\([^)]*\)|#[0-9A-Fa-f]{6})/);
      const a = (Number(rot[1]) * Math.PI) / 180;
      const len = styleNum(style, 'width');
      walls.push({
        x0: left, y0: top, x1: left + len * Math.cos(a), y1: top + len * Math.sin(a),
        h: styleNum(style, 'height'), color: parseRgba(bg ? bg[1] : '#C7D2FE'),
      });
      continue;
    }
    const lift = style.match(new RegExp(`translateZ\\(${NUM}px\\)`));
    const poly = m[2] && m[2].match(/<polygon points="([^"]*)" fill="([^"]*)" stroke="([^"]*)" stroke-width="([\d.]+)"/);
    if (lift && poly) {
      const n = poly[1].trim().split(/[\s,]+/).map(Number);
      const pts = [];
      for (let i = 0; i + 1 < n.length; i += 2) pts.push([left + n[i], top + n[i + 1]]);
      roofs.push({ pts, h: Number(lift[1]), fill: parseRgba(poly[2]), stroke: parseRgba(poly[3]), width: Number(poly[4]) });
    }
  }
  /** Cả khối nằm ở translateZ(-6px) dưới mặt bằng bãi. */
  const base = Number(html.match(new RegExp(`translateZ\\(${NUM}px\\);\\s*transform-style`))?.[1] ?? 0);
  return { svg, walls, roofs, labels, base };
}
