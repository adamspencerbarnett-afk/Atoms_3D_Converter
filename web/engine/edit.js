// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Changes made by hand: Erase and Add dots. A stroke never places a dot. The surface of the model is laid with as many dots as the safe gaps and its
// skin of layers allow, and the light shows a part of them; a stroke says how many of them show where it passes. So the gaps hold by themselves, and
// nothing can be drawn beside the model.
//
// Each dot has a pair [m, c] in `edit` (0-255 for 0-1): it shows when its rank is below m * (its light) + c (tone.js). A stroke keeps the view it was
// drawn in: eye and directions, its path on the picture plane, how far away the model's near side was. So it can be drawn again on other dots, after
// a change of size, width, depth, turn or layers. Pure module: the page uses it for the live picture, the engine for the file.
import { turner } from './shape.js';

/** The near side of the model as a view sees it: for each cell of a grid over the picture plane the distance of its nearest dot, Infinity where there is none.
 *  view: { eye, right, up, fwd }; cell: mm at the middle of the model; all: also the dots that are erased for good (Add dots brings them back). gone: how many of those were left out */
export function nearSide({ count, xyz, edit }, view, cell, all) {
  const { eye: [ex, ey, ez], right: R, up: U, fwd: F } = view, P = new Float32Array(count * 3);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, sum = 0, n = 0, gone = 0;
  for (let i = 0, e = 0; i < count; i++, e += 3) {
    if (!all && edit && edit[i * 2] + edit[i * 2 + 1] === 0) { gone++; continue; }
    const x = xyz[e] - ex, y = xyz[e + 1] - ey, z = xyz[e + 2] - ez, d = x * F[0] + y * F[1] + z * F[2];
    if (d <= 0) continue;
    const u = (x * R[0] + y * R[1] + z * R[2]) / d, v = (x * U[0] + y * U[1] + z * U[2]) / d;
    P[n++] = u; P[n++] = v; P[n++] = d; sum += d;
    if (u < u0) u0 = u;
    if (u > u1) u1 = u;
    if (v < v0) v0 = v;
    if (v > v1) v1 = v;
  }
  if (!n) return { u0: 0, v0: 0, cell: 1, w: 0, h: 0, z: new Float32Array(0), gone };
  const c = cell / (sum / (n / 3)), w = Math.floor((u1 - u0) / c) + 1, h = Math.floor((v1 - v0) / c) + 1, near = new Float32Array(w * h).fill(Infinity);
  for (let e = 0; e < n; e += 3) { const k = Math.floor((P[e + 1] - v0) / c) * w + Math.floor((P[e] - u0) / c); if (P[e + 2] < near[k]) near[k] = P[e + 2]; }
  return { u0, v0, cell: c, w, h, z: near, gone };
}
/** The same grid with the farthest near dot of the nine cells around each: a steep side of the model is still its near side. */
export function reach({ w, h, z, ...grid }) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let far = -Infinity;
    for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) { const v = z[b * w + a]; if (v !== Infinity && v > far) far = v; }
    out[y * w + x] = far === -Infinity ? Infinity : far;
  }
  return { ...grid, w, h, z: out };
}
/** The distance of the model at one spot of the picture plane, or of its nearest part, whether a circle of radius r there touches it, and how far `away` from the circle it is. */
export function distanceAt({ u0, v0, cell, w, h, z }, u, v, r = 0) {
  const x = (u - u0) / cell - 0.5, y = (v - v0) / cell - 0.5;
  let best = Infinity, least = Infinity;
  for (let b = 0, k = 0; b < h; b++) for (let a = 0; a < w; a++, k++) if (z[k] !== Infinity) { const far = (a - x) ** 2 + (b - y) ** 2; if (far < least) { least = far; best = z[k]; } }
  return { far: best, on: Math.sqrt(least) < r / cell + 0.5, away: Math.max(0, Math.sqrt(least) * cell - r) };
}

/** Is a spot of the picture plane under the brush? path: [u, v, ...] */
function under(path, r2, u, v) {
  let au = path[0], av = path[1];
  if ((u - au) ** 2 + (v - av) ** 2 < r2) return true;
  for (let k = 2; k < path.length; k += 2) {
    const bu = path[k], bv = path[k + 1], du = bu - au, dv = bv - av, t = ((u - au) * du + (v - av) * dv) / (du * du + dv * dv || 1), q = t < 0 ? 0 : t > 1 ? 1 : t;
    if ((u - au - q * du) ** 2 + (v - av - q * dv) ** 2 < r2) return true;
    au = bu; av = bv;
  }
  return false;
}
function boxOf(path, r) {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let k = 0; k < path.length; k += 2) { u0 = Math.min(u0, path[k]); u1 = Math.max(u1, path[k]); v0 = Math.min(v0, path[k + 1]); v1 = Math.max(v1, path[k + 1]); }
  return [u0 - r, u1 + r, v0 - r, v1 + r];
}
/** From the frame of the dots now to the frame a stroke was drawn in. frame: { extent, shift, turn } of the placed figure (mm, degrees); its middle is 0 in both.
 *  -> [x from x, x from z, y from y, z from x, z from z, x more, z more] */
function between({ frame }, now) {
  const [kx, ky, kz] = frame.extent.map((v, i) => v / now.extent[i]), [c, s] = turner(now.turn), [C, S] = turner(frame.turn), more = frame.shift - kz * now.shift;
  return [C * kx * c + S * kz * s, S * kz * c - C * kx * s, ky, C * kz * s - S * kx * c, S * kx * s + C * kz * c, S * more, C * more];
}

/**
 * The dots a stroke touches: indices.
 * s: { view, r: radius on the picture plane, near: from `reach`, or a cut-out of it (i0, j0: where it begins), slack: how deep the near side is (mm; Infinity: a relief has no far side), frame }
 */
export function touched(s, path, { count, xyz }, now) {
  const { view: { eye: [ex, ey, ez], right: R, up: U, fwd: F }, r, near, slack } = s, [xx, xz, yy, zx, zz, mx, mz] = between(s, now), [lu, hu, lv, hv] = boxOf(path, r), r2 = r * r;
  const { u0 = 0, v0 = 0, cell = 1, w = 0, h = 0, z: Z, i0 = 0, j0 = 0 } = near ?? {};
  let out = new Uint32Array(1024), n = 0;
  for (let i = 0, e = 0; i < count; i++, e += 3) {
    const px = xyz[e], pz = xyz[e + 2], x = px * xx + pz * xz + mx - ex, y = xyz[e + 1] * yy - ey, z = px * zx + pz * zz + mz - ez, d = x * F[0] + y * F[1] + z * F[2], a = x * R[0] + y * R[1] + z * R[2];
    if (d <= 0 || a < lu * d || a > hu * d) continue;
    const b = x * U[0] + y * U[1] + z * U[2];
    if (b < lv * d || b > hv * d) continue;
    const u = a / d, v = b / d;
    const p = Math.floor((u - u0) / cell) - i0, q = Math.floor((v - v0) / cell) - j0;
    if (p >= 0 && q >= 0 && p < w && q < h && d > Z[q * w + p] + slack) continue;      // the far side, or a part behind
    if (!under(path, r2, u, v)) continue;
    if (n === out.length) { const more = new Uint32Array(n * 2); more.set(out); out = more; }
    out[n++] = i;
  }
  return out.slice(0, n);
}

/** What a stroke does to the pairs of the dots it touches. amount: 0-1, the share of the dots there that goes, or of the free places that fills up.
 *  Rounded towards the goal, so that strokes of a small share get there too. */
export function press(edit, picks, { mode, amount }) {
  const keep = 1 - amount, plus = mode === 'add' ? 255 * amount : 0, whole = plus ? Math.ceil : Math.floor;
  for (const i of picks) { edit[i * 2] = Math.floor(edit[i * 2] * keep); edit[i * 2 + 1] = whole(edit[i * 2 + 1] * keep + plus); }
}
export const untouched = (count) => { const e = new Uint8Array(count * 2); for (let i = 0; i < e.length; i += 2) e[i] = 255; return e; };

/** A finished stroke, ready to keep: only the part of the near side it needs. */
export function finish(s, path) {
  if (!s.near) return { ...s, path };
  const { r, near: { u0, v0, cell, w, h, z } } = s, [a, b, c, d] = boxOf(path, r + cell), i0 = Math.max(0, Math.floor((a - u0) / cell)), j0 = Math.max(0, Math.floor((c - v0) / cell));
  const W = Math.max(0, Math.min(w - 1, Math.floor((b - u0) / cell)) - i0 + 1), H = Math.max(0, Math.min(h - 1, Math.floor((d - v0) / cell)) - j0 + 1), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) out.set(z.subarray((y + j0) * w + i0, (y + j0) * w + i0 + W), y * W);
  return { ...s, path, near: { u0, v0, cell, w: W, h: H, i0, j0, z: out } };
}

/** A stroke, for a figure that something was added to or cut from: what it touched before, it touches again. off: how far the middle of the figure moved; was, now: its measures before and after, all in the same units */
export function carried(stroke, { off, was, now }) {
  const { frame, view } = stroke, mm = frame.extent.map((v, k) => v / was[k]), [x, y, z] = off.map((v, k) => v * mm[k]), [c, s] = turner(frame.turn), [ex, ey, ez] = view.eye;
  return { ...stroke, frame: { ...frame, extent: mm.map((v, k) => v * now[k]) }, view: { ...view, eye: [ex - c * x - s * z, ey - y, ez - c * z + s * x] } };
}

/** One stroke on a set of dots: changes `dots.edit`. now: { extent, shift, turn }. -> what `undo` needs */
export function draw(dots, stroke, now) {
  const picks = touched(stroke, stroke.path, dots, now), pairs = new Uint8Array(picks.length * 2);
  picks.forEach((i, n) => { pairs[n * 2] = dots.edit[i * 2]; pairs[n * 2 + 1] = dots.edit[i * 2 + 1]; });
  press(dots.edit, picks, stroke);
  return { id: stroke.id, picks, pairs };
}
/** Takes back what `draw` did last. */
export function undo(dots, { picks, pairs }) { picks.forEach((i, n) => { dots.edit[i * 2] = pairs[n * 2]; dots.edit[i * 2 + 1] = pairs[n * 2 + 1]; }); }
