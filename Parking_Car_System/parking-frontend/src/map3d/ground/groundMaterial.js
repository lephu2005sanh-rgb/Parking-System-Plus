import { DoubleSide, LessDepth, LessEqualDepth, ShaderMaterial, Vector2, Vector4 } from 'three';

/**
 * Vật liệu nền bản đồ: màu theo đỉnh (giá trị sRGB xuất thẳng – đúng mã màu của mockup) và,
 * với lớp "masked", độ trong suốt theo gradient elip của mask SVG.
 * Lớp masked ghi depth với phép so "less": tam giác vẽ trước (lớp trên cùng) giữ điểm ảnh,
 * nên cả nhóm mờ như một khối thay vì cộng dồn các lớp chồng nhau.
 */
export function createGroundMaterial(fade, masked) {
  const stops = fade?.stops ?? [[0, 1]];
  const off = new Vector4(1, 1, 1, 1), val = new Vector4(1, 1, 1, 1);
  stops.slice(0, 4).forEach(([o, v], i) => { off.setComponent(i, o); val.setComponent(i, v); });
  return new ShaderMaterial({
    uniforms: {
      uC: { value: new Vector2(fade?.cx ?? 0, fade?.cy ?? 0) },
      uR: { value: new Vector2(fade?.rx ?? 1, fade?.ry ?? 1) },
      uOff: { value: off },
      uVal: { value: val },
      uN: { value: Math.min(4, stops.length) },
      uMasked: { value: masked && fade ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      varying vec3 vColor;
      varying vec2 vP;
      void main() {
        vColor = aColor;
        vP = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec2 uC;
      uniform vec2 uR;
      uniform vec4 uOff;
      uniform vec4 uVal;
      uniform int uN;
      uniform float uMasked;
      varying vec3 vColor;
      varying vec2 vP;
      float fadeAt(vec2 p) {
        float r = length((p - uC) / uR);
        float po = uOff[0];
        float pv = uVal[0];
        if (r <= po) return pv;
        for (int i = 1; i < 4; i++) {
          if (i >= uN) break;
          float o = uOff[i];
          float v = uVal[i];
          if (r <= o) return mix(pv, v, (r - po) / max(o - po, 1e-5));
          po = o;
          pv = v;
        }
        return pv;
      }
      void main() {
        float a = uMasked > 0.5 ? fadeAt(vP) : 1.0;
        if (a <= 0.002) discard;
        gl_FragColor = vec4(vColor, a);
      }`,
    transparent: true,
    // Lật trục y của SVG sang trục z làm đảo chiều tam giác → vẽ cả hai mặt.
    side: DoubleSide,
    depthWrite: masked,
    depthFunc: masked ? LessDepth : LessEqualDepth,
  });
}
