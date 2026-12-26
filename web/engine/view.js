// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Eyes for building (build.js): a figure from any side, as a shaded surface or as its dots, with the numbers for its rulers. Pure module.
import { partsOf, lies, boxOf, outer } from './build.js';
import { normals, turner } from './shape.js';
import { SPOT, VEIL } from './auto.js';

const SIDES = { front: [0, 0], back: [180, 0], right: [90, 0], left: [-90, 0], top: [0, 90], bottom: [0, -90] }, AT = 500, ROOM = 15;
const mul = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/**
 * The picture plane of one view. from: a side, or [turn, tilt] in degrees: seen from further to the right, from above. area: { x, y, z: [from, to] }, only this box; most: pixels on the long side.
 * across, down: what the rulers say, { name, from, to }, or null in a view between the sides
 */
function plane(parts, from, area, most) {
  const [turn, tilt] = Array.isArray(from) && from.length === 2 && from.every(Number.isFinite) ? from : SIDES[from] ?? SIDES.front, [ca, sa] = turner(turn), [cb, sb] = turner(tilt), U = [ca, 0, -sa], V = [-sa * sb, cb, -ca * sb], D = [sa * cb, sb, ca * cb];
  const boxes = parts.map((p) => outer(boxOf(p))), box = Object.fromEntries(['x', 'y', 'z'].map((k) => {
    const all = [Math.min(...boxes.map((b) => b[k][0])) - ROOM, Math.max(...boxes.map((b) => b[k][1])) + ROOM], a = area?.[k];
    if (!Array.isArray(a) || a.length !== 2 || !a.every(Number.isFinite)) return [k, all];
    const cut = [Math.max(all[0], Math.min(...a)), Math.min(all[1], Math.max(...a))];
    return [k, cut[1] > cut[0] ? cut : all];
  }));
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const x of box.x) for (const y of box.y) for (const z of box.z) { const p = [x - AT, AT - y, z], u = mul(p, U), v = mul(p, V); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  if (u1 - u0 < 30) { u0 -= 15; u1 += 15; }
  if (v1 - v0 < 30) { v0 -= 15; v1 += 15; }
  const k = most / Math.max(u1 - u0, v1 - v0), ruler = (A, a, b) => { const e = A.findIndex((v) => Math.abs(v) > 0.9999), of = (w) => (e === 0 ? w * A[0] + AT : e === 1 ? AT - w * A[1] : w * A[2]); return e < 0 ? null : { name: 'xyz'[e], from: of(a), to: of(b) }; };
  return { U, V, D, u0, v1, k, W: Math.max(8, Math.round((u1 - u0) * k)), H: Math.max(8, Math.round((v1 - v0) * k)), box: area && box, across: ruler(U, u0, u1), down: ruler(V, v1, v0) };
}
const answer = ({ W, H, across, down }, rgb) => ({ W, H, across, down, rgb });
const surfaces = new WeakMap(), smooth = (p) => { if (!surfaces.has(p.position)) surfaces.set(p.position, normals(p.position, p.index)); return surfaces.get(p.position); };

/** The surface: the figure bluish, added parts orange. depth: of a relief, share of its size */
export function clay(shape, depth, { from = 'front', area, most = 560 }) {
  const parts = partsOf(shape, depth), f = plane(parts, from, area, most), { U, V, D, W, H, k } = f, near = new Float32Array(W * H).fill(-Infinity), rgb = new Uint8Array(W * H * 3).fill(24), lamp = [0, 1, 2].map((e) => -0.45 * U[e] + 0.6 * V[e] + 0.66 * D[e]);
  parts.forEach((p, n) => {
    const { position: P, index: T, light } = p, N = smooth(p), Q = new Float32Array(P.length), tint = n ? [1, 0.72, 0.38] : [0.86, 0.92, 1], b = f.box;
    for (let i = 0; i < P.length; i += 3) { const v = [P[i], P[i + 1], P[i + 2]]; Q[i] = (mul(v, U) - f.u0) * k - 0.5; Q[i + 1] = (f.v1 - mul(v, V)) * k - 0.5; Q[i + 2] = mul(v, D); }
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t] * 3, c = T[t + 1] * 3, d = T[t + 2] * 3, ax = Q[a], ay = Q[a + 1], cx = Q[c], cy = Q[c + 1], dx = Q[d], dy = Q[d + 1], all = (cx - ax) * (dy - ay) - (cy - ay) * (dx - ax);
      if (!all) continue;
      if (b) { const x = P[a] + AT, y = AT - P[a + 1], z = P[a + 2]; if (x < b.x[0] || x > b.x[1] || y < b.y[0] || y > b.y[1] || z < b.z[0] || z > b.z[1]) continue; }
      for (let j = Math.max(0, Math.ceil(Math.min(ay, cy, dy))), j1 = Math.min(H - 1, Math.max(ay, cy, dy)); j <= j1; j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, cx, dx))), i1 = Math.min(W - 1, Math.max(ax, cx, dx)); i <= i1; i++) {
        const u = ((cx - i) * (dy - j) - (cy - j) * (dx - i)) / all, v = ((dx - i) * (ay - j) - (dy - j) * (ax - i)) / all, w = 1 - u - v, e = j * W + i;
        if (u < 0 || v < 0 || w < 0) continue;
        const z = Q[a + 2] * u + Q[c + 2] * v + Q[d + 2] * w;
        if (z <= near[e]) continue;
        near[e] = z;
        let s = 0;
        for (let q = 0; q < 3; q++) s += (N[a + q] * u + N[c + q] * v + N[d + q] * w) * lamp[q];
        s = (0.22 + 0.78 * Math.max(0, s)) * (0.55 + 0.45 * light[a / 3]) * 255;
        for (let q = 0; q < 3; q++) rgb[e * 3 + q] = s * tint[q];
      }
    }
  });
  return answer(f, rgb);
}

/** The dots that show, as they shine in the glass. set: an object of the worker; on: its dots that show */
export function dots({ dots: { xyz }, frame, plan }, shape, on, machine, depth, { from = 'front', area, most = 560 }) {
  const f = plane(partsOf(shape, depth), from, area, most), { U, V, D, W, H, k } = f, { c, span } = lies(shape), solid = shape.kind === 'solid', [co, si] = turner(frame.turn), b = f.box;
  const E = solid ? shape.extent.map((v) => (v * lies(shape).across) / Math.max(shape.extent[0], shape.extent[1])) : null, unit = [0, 1, 2].map((e) => (solid ? E[e] / frame.extent[e] : 0));
  if (!solid) { const { across } = lies(shape), wide = Math.max(shape.box[2] - shape.box[0], shape.box[3] - shape.box[1]); unit[0] = ((shape.box[2] - shape.box[0]) / wide) * across / frame.extent[0]; unit[1] = ((shape.box[3] - shape.box[1]) / wide) * across / frame.extent[1]; unit[2] = (depth * across) / frame.extent[2]; }
  const mid = [c[0], c[1], solid ? c[2] : (c[2] * depth * lies(shape).across) / span], mm = 1 / unit[1], sum = new Float32Array(W * H), size = Math.max(0.55, (0.42 * SPOT[machine.type] * k) / mm), r = Math.ceil(2.6 * size), each = (VEIL * SPOT[machine.type] ** 2 * machine.strength * (k / mm) ** 2) / (2 * Math.PI * size * size);
  const N = Math.max(3, Math.round((0.3 * k) / mm)), nw = Math.ceil(W / N) + 2, nh = Math.ceil(H / N) + 2, Q = [], cell = (u, v) => (Math.floor(v / N) + 1) * nw + Math.floor(u / N) + 1;
  let near = new Float32Array(nw * nh).fill(-Infinity);
  for (const i of on) {
    const x = xyz[i * 3], z = xyz[i * 3 + 2], p = [(x * co - z * si) * unit[0] + mid[0], xyz[i * 3 + 1] * unit[1] + mid[1], (z * co + x * si - (plan?.shift ?? 0)) * unit[2] + mid[2]], u = (mul(p, U) - f.u0) * k, v = (f.v1 - mul(p, V)) * k, d = mul(p, D) * mm;
    if (u < 0 || v < 0 || u >= W || v >= H) continue;
    if (b && (p[0] + AT < b.x[0] || p[0] + AT > b.x[1] || AT - p[1] < b.y[0] || AT - p[1] > b.y[1] || p[2] < b.z[0] || p[2] > b.z[1])) continue;
    Q.push(u, v, d);
    const q = cell(u, v);
    if (d > near[q]) near[q] = d;
  }
  const around = (v, pick) => v.map((_, q) => { let m = v[q]; for (const e of [-nw - 1, -nw, 1 - nw, -1, 1, nw - 1, nw, nw + 1]) m = pick(m, v[q + e] ?? m); return m; });
  near = around(around(near, Math.max), Math.min);            // N: pixels of one cell. A cell without a near dot in the middle of a surface is no hole in it
  for (let e = 0; e < Q.length; e += 3) {
    const u = Q[e], v = Q[e + 1], a = each * (solid && near[cell(u, v)] > Q[e + 2] + 2 ? 0.4 : 1);
    for (let j = Math.max(0, Math.floor(v - r)); j <= Math.min(H - 1, v + r); j++) for (let i = Math.max(0, Math.floor(u - r)); i <= Math.min(W - 1, u + r); i++) sum[j * W + i] += a * Math.exp(-((i + 0.5 - u) ** 2 + (j + 0.5 - v) ** 2) / (2 * size * size));
  }
  const rgb = new Uint8Array(W * H * 3);
  sum.forEach((s, e) => { const v = Math.min(1, (1 - Math.exp(-s)) / 0.62); rgb.fill(255 * (v <= 0.0031 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055), e * 3, e * 3 + 3); });
  return answer(f, rgb);
}
