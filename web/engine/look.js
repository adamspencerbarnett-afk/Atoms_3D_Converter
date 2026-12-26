// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Eyes for the AI Chat: a part of an object's picture and the same part as its dots show it, drawn without the glass, and how alike the two are, as numbers. Pure module.
import { sheetOf } from './detail.js';
import { turner } from './shape.js';
import { SPOT, VEIL } from './auto.js';

/** Fits an area to the picture's shape and keeps it on the sheet. */
function framed(sheet, area) {
  const { grid: G, mask, k: cells, x0: left, y0: top } = sheet, long = G / cells;      // long: the sheet's side in its units
  if (!area) {
    let x0 = G, x1 = 0, y0 = G, y1 = 0;
    for (let e = 0; e < G * G; e++) if (mask[e]) { const x = e % G, y = (e / G) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = 1 / cells;
    area = { x: (x0 - 12 - left) * k, y: (y0 - 12 - top) * k, w: (x1 - x0 + 25) * k, h: (y1 - y0 + 25) * k };
  }
  const w = Math.min(long, Math.max(20, area.w)), h = Math.min(long, Math.max(20, area.h)), into = (v, size, off) => Math.min(long - off / cells - size, Math.max(-off / cells, v));
  return { x: into(area.x, w, left), y: into(area.y, h, top), w, h };
}

/** set: an object of the worker; on: its dots that show. side: 'front' | 'back'; most: pixels on the long side. From any other side: view.js */
export function look({ dots: { xyz }, frame }, shape, on, machine, { side = 'front', area, most = 760 }) {
  const sheet = sheetOf(shape, side) ?? sheetOf(shape), { grid: G, light, mask, cx, cy, per, x0, y0 } = sheet, at = framed(sheet, area), px = most / Math.max(at.w, at.h), W = Math.round(at.w * px), H = Math.round(at.h * px);
  const solid = shape.kind === 'solid', tall = solid ? shape.extent[1] / Math.max(shape.extent[0], shape.extent[1]) : (shape.box[3] - shape.box[1]) * G / per, mm = frame.extent[1] / tall / per, wide = frame.extent[0] / (solid ? shape.extent[0] / Math.max(shape.extent[0], shape.extent[1]) : ((shape.box[2] - shape.box[0]) * G) / per) / per;
  const [c, s] = turner(frame.turn - (side === 'back' ? 180 : 0)), k = px / sheet.k, ux = k / wide, uy = k / mm, ox = (cx + 0.5 - x0) * k - at.x * px, oy = (cy + 0.5 - y0) * k - at.y * px;
  const sum = new Float32Array(W * H), size = Math.max(0.55, 0.42 * SPOT[machine.type] * uy), r = Math.ceil(2.6 * size), each = (VEIL * SPOT[machine.type] ** 2 * machine.strength * ux * uy) / (2 * Math.PI * size * size);
  const T = 256, most2 = (r + 1) ** 2 * 2, bell = Float32Array.from({ length: T + 1 }, (_, i) => Math.exp((-(i / T) * most2) / (2 * size * size))), per2 = T / most2;
  // the near side of the model, coarsely: what lies behind it shines through more weakly
  const N = 8, nw = Math.ceil(W / N) + 2, near = new Float32Array(nw * (Math.ceil(H / N) + 2)).fill(-Infinity), P = new Float32Array(on.length * 3);
  let n = 0;
  for (const i of on) {
    const x = xyz[i * 3], z = xyz[i * 3 + 2], u = (x * c - z * s) * ux + ox, v = oy - xyz[i * 3 + 1] * uy, d = z * c + x * s;
    if (u < -r || v < -r || u >= W + r || v >= H + r) continue;
    P[n++] = u; P[n++] = v; P[n++] = d;
    const q = (Math.floor(v / N) + 1) * nw + Math.floor(u / N) + 1;
    if (q >= 0 && q < near.length && d > near[q]) near[q] = d;
  }
  for (let e = 0; e < n; e += 3) {
    const u = P[e], v = P[e + 1], q = (Math.floor(v / N) + 1) * nw + Math.floor(u / N) + 1, a = each * (solid && near[q] > P[e + 2] + 2 ? 0.4 : 1);
    for (let j = Math.max(0, Math.floor(v - r)); j <= Math.min(H - 1, v + r); j++) for (let i = Math.max(0, Math.floor(u - r)); i <= Math.min(W - 1, u + r); i++) sum[j * W + i] += a * bell[(((i + 0.5 - u) ** 2 + (j + 0.5 - v) ** 2) * per2) | 0];
  }
  const crystal = new Uint8Array(W * H), picture = new Uint8Array(W * H), inside = new Uint8Array(W * H), full = 0.62;      // the eye takes the brightest part for white
  for (let e = 0; e < sum.length; e++) { const v = Math.min(1, (1 - Math.exp(-sum[e])) / full); crystal[e] = 255 * (v <= 0.0031 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = Math.min(G - 1, Math.max(0, (i + at.x * px) / k + x0 - 0.5)), v = Math.min(G - 1, Math.max(0, (j + at.y * px) / k + y0 - 0.5)), a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, e = b * G + a, x = a < G - 1 ? 1 : 0, y = b < G - 1 ? G : 0;
    picture[j * W + i] = (light[e] * (1 - p) + light[e + x] * p) * (1 - q) + (light[e + y] * (1 - p) + light[e + y + x] * p) * q;
    inside[j * W + i] = mask[Math.round(v) * G + Math.round(u)] ? 1 : 0;
  }
  return { area: at, W, H, crystal, picture, alike: alike(picture, crystal, inside, W, H, (0.05 * k) / mm) };
}

/** How alike picture and crystal are, 0-100: `fades`, the soft light and dark, and `lines`, the small detail that is left when the soft part is taken away; and of the crystal `full`, its light,
 *  and `empty`, the share of the figure without dots. px: 0.05 mm in pixels, what the eye melts together */
export function alike(a, b, inside, W, H, px) {
  const blur = (v, r) => {                                    // three box averages, inside the figure
    let now = Float32Array.from(v, (x, i) => (inside[i] ? x : 0)), all = Float32Array.from(inside);
    const k = Math.max(1, Math.round(r));
    for (let n = 0; n < 2; n++) [now, all] = [now, all].map((x) => {
      const t = new Float32Array(W * H), o = new Float32Array(W * H);
      for (let j = 0; j < H; j++) { let s = 0; for (let i = -k; i < W; i++) { if (i + k < W) s += x[j * W + i + k]; if (i - k - 1 >= 0) s -= x[j * W + i - k - 1]; if (i >= 0) t[j * W + i] = s; } }
      for (let i = 0; i < W; i++) { let s = 0; for (let j = -k; j < H; j++) { if (j + k < H) s += t[(j + k) * W + i]; if (j - k - 1 >= 0) s -= t[(j - k - 1) * W + i]; if (j >= 0) o[j * W + i] = s; } }
      return o;
    });
    return now.map((x, i) => (all[i] > 0 ? x / all[i] : 0));
  };
  const like = (x, y) => {
    let n = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < x.length; i++) if (inside[i]) { n++; mx += x[i]; my += y[i]; }
    mx /= n; my /= n;
    for (let i = 0; i < x.length; i++) if (inside[i]) { const p = x[i] - mx, q = y[i] - my; xx += p * p; yy += q * q; xy += p * q; }
    return n && xx && yy ? Math.round(Math.max(0, (100 * xy) / Math.sqrt(xx * yy))) : 0;
  };
  const fa = blur(a, px), fb = blur(b, px), sa = blur(a, 7 * px), sb = blur(b, 7 * px);
  // how much light there is, and how much of the figure is a hole: hardly a dot around
  const near = blur(b, 3 * px);
  let all = 0, light = 0, holes = 0;
  for (let i = 0; i < b.length; i++) if (inside[i]) { all++; light += b[i]; if (near[i] < 45) holes++; }
  return { full: Math.round((100 * light) / (255 * all || 1)), empty: Math.round((100 * holes) / (all || 1)), fades: like(blur(a, 3 * px), blur(b, 3 * px)), lines: like(fa.map((v, i) => v - sa[i]), fb.map((v, i) => v - sb[i])) };
}
