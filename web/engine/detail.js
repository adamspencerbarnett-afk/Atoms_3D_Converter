// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Enhanced objects: the fades and fine lines of the picture, as far as safe dots can show them. An object has a list, `touch`, of what was retouched (null: a
// plain conversion). From it come, in this order:
//   paint  the picture's light as the crystal should show it, retouched
//   rows   dots laid along its fine bright lines before any other, so that a hair is a row of dots and not a scatter
//   fit    which of the laid dots show: chosen so that the soft average of what shows equals the light wanted there, as the eye sees it
// Nothing here can break a gap: rows are laid by the same rule as all dots, `fit` only chooses among laid ones, and checkDots looks at all of them afterwards.
//
// Places are given on a sheet of 1000 x 1000 over the figure as seen from its front (or its back): x to the right, y down. Pure module.
import { addMarks, sums } from './marks.js';
import { density, toneUniforms } from './tone.js';
import { turner } from './shape.js';
import { PLANE } from './auto.js';
import { rng } from './dots.js';

export const SHEET = 1000;
const REACH_OUT = [-SHEET, 2 * SHEET];                        // parts that were added (build.js) may lie beside the first sheet
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------------------------------------ what can be asked
/** The numbers of a retouch, their least and most. `raise`: share of the relief's depth. */
export const AMOUNTS = { light: [-1, 1], contrast: [-1, 2], detail: [-1, 3], folds: [-1, 3], smooth: [0, 1], lines: [0, 3], body: [0, 1], invert: [0, 1], raise: [-0.5, 0.5] };
const ONLY = ['light', 'dark', 'lines'];
/** The start of every enhancement: body everywhere, the picture's own fades, its small detail and its fine lines. A full figure is seen through and needs all the body it can get; a photo's darks are
 *  part of the likeness, so there only half. */
export const START = { relief: { tool: 'retouch', side: 'both', body: 0.5, detail: 1, lines: 1 }, solid: { tool: 'retouch', side: 'both', body: 1, detail: 1, lines: 1 } };
/** One entry of the list, from the AI or from a file: only what is known, inside its bounds. Anything else is an error that says what to do. */
export function entry(raw) {
  const num = (v, a, b, name) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${name} must be a number.`); return clamp(v, a, b); }, given = (v) => v !== undefined && v !== null;
  const spots = (list, least) => { if (!Array.isArray(list) || list.length < least || list.length > 200) throw new Error(`points: ${least} to 200 pairs [x, y].`); return list.map((p) => [0, 1].map((k) => num(p?.[k], ...REACH_OUT, 'A point'))); };
  const out = { tool: raw?.tool, side: ['front', 'back', 'both'].includes(raw?.side) ? raw.side : 'front' };
  if (out.tool === 'line') return { ...out, points: spots(raw.points, 2), width: num(raw.width ?? 2, 0.5, 40, 'width'), light: num(raw.light ?? 0.6, -1, 1, 'light'), snap: raw.snap !== false };
  if (out.tool !== 'retouch') throw new Error('Unknown tool.');
  for (const [k, [a, b]] of Object.entries(AMOUNTS)) if (given(raw[k])) out[k] = num(raw[k], a, b, k);
  if (raw.remove === true) out.remove = true;
  if (ONLY.includes(raw.only)) out.only = raw.only;
  const a = raw.area;
  if (given(a)) {
    if (Array.isArray(a.points)) out.area = { points: spots(a.points, 3) };
    else out.area = { x: num(a.x, ...REACH_OUT, 'area.x'), y: num(a.y, ...REACH_OUT, 'area.y'), w: num(a.w, 2, 3 * SHEET, 'area.w'), h: num(a.h, 2, 3 * SHEET, 'area.h'), round: a.round !== false };
    if (given(raw.soft)) out.soft = num(raw.soft, 0, 1, 'soft');
  } else if (out.remove || out.raise) throw new Error('remove and raise need an area.');
  return out;
}
/** The list with one more entry. A retouch of the whole figure takes the place of the one before it. */
export function added(list, e, kind) {
  list ??= [START[kind]];
  const whole = e.tool === 'retouch' && !e.area && !e.only;
  if (!whole) return [...list, e];
  const base = list.findLast((v) => v.tool === 'retouch' && !v.area && !v.only) ?? START[kind];
  return [{ ...base, ...e, side: 'both' }, ...list.filter((v) => v.area || v.only || v.tool === 'line')];
}

// ------------------------------------------------------------------------------------------------ the sheet
const kept = new WeakMap();                                   // shape -> its sheets
/** The figure seen from one side, as a relief shape has it: { grid, light, height, mask, mark } and where it lies: cx, cy, per (cells for each unit of size). k, x0, y0: a place of the sheet in cells is
 *  k times it, and x0 or y0 more: a built shape (build.js) keeps the numbers of the first figure. */
const lay = (shape, G, side) => { const [k, x0, y0] = shape.sheet?.[side] ?? [G / SHEET, 0, 0]; return { k, x0, y0 }; };
export function sheetOf(shape, side = 'front') {
  if (!kept.has(shape)) kept.set(shape, {});
  const mine = kept.get(shape);
  if (mine[side]) return mine[side];
  if (shape.kind !== 'solid') {
    if (side === 'back') return null;
    const { grid: G, box: [x0, y0, x1, y1] } = shape;
    return (mine.front = { grid: G, light: shape.light, height: shape.height, mask: shape.mask, mark: shape.mark, cx: ((x0 + x1) / 2) * G - 0.5, cy: ((y0 + y1) / 2) * G - 0.5, per: Math.max(x1 - x0, y1 - y0) * G, ...lay(shape, G, 'front') });
  }
  const G = 1024, { position: P, index: T, light: L, extent: E } = shape, per = 0.96 * G, k = per / Math.max(E[0], E[1]), way = side === 'back' ? -1 : 1, c = G / 2 - 0.5;
  const near = new Float32Array(G * G).fill(-Infinity), light = new Uint8Array(G * G), mask = new Uint8Array(G * G), height = new Uint16Array(G * G);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, d = T[t + 2] * 3, ax = c + P[a] * k * way, bx = c + P[b] * k * way, dx = c + P[d] * k * way, ay = c - P[a + 1] * k, by = c - P[b + 1] * k, dy = c - P[d + 1] * k, all = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
    if (!all) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(ay, by, dy))), j1 = Math.min(G - 1, Math.max(ay, by, dy)); j <= j1; j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, dx))), i1 = Math.min(G - 1, Math.max(ax, bx, dx)); i <= i1; i++) {
      const u = ((bx - i) * (dy - j) - (by - j) * (dx - i)) / all, v = ((dx - i) * (ay - j) - (dy - j) * (ax - i)) / all, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const z = way * (P[a + 2] * u + P[b + 2] * v + P[d + 2] * w), e = j * G + i;
      if (z > near[e]) { near[e] = z; mask[e] = 1; light[e] = L[T[t]] * u + L[T[t + 1]] * v + L[T[t + 2]] * w; }
    }
  }
  let x0 = G, x1 = 0, y0 = G, y1 = 0;
  for (let e = 0; e < G * G; e++) if (mask[e]) { const x = e % G, y = (e / G) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); height[e] = clamp(near[e] / E[2] + 0.5, 0, 1) * 65535; }
  const { mark } = addMarks({ kind: 'relief', grid: G, box: [x0 / G, y0 / G, (x1 + 1) / G, (y1 + 1) / G], mask, light, height, facts: { depth: E[2] } });
  return (mine[side] = { grid: G, light, height, mask, mark, cx: c, cy: c, per, ...lay(shape, G, side) });
}
const sidesOf = (shape) => (shape.kind === 'solid' ? ['front', 'back'] : ['front']);
const on = (e, side) => e.side === 'both' || e.side === side;

/** The average around every spot, inside the figure only. */
function soft(v, mask, G, r) {
  const twice = (x) => sums(sums(x, G, r), G, r), here = Float32Array.from(mask, (m) => (m ? 1 : 0)), a = twice(v), b = twice(here);
  for (let i = 0; i < a.length; i++) a[i] = mask[i] ? a[i] / b[i] : 0;
  return a;
}

/** How far from the edge of an area, inwards (sheet units), with the box around it. */
function areaOf({ points, x, y, w, h, round }) {
  if (!points) {
    const cx = x + w / 2, cy = y + h / 2, a = w / 2, b = h / 2, least = Math.min(a, b);
    return { box: [x, y, x + w, y + h], least, deep: round ? (u, v) => (1 - Math.hypot((u - cx) / a, (v - cy) / b)) * least : (u, v) => Math.min(a - Math.abs(u - cx), b - Math.abs(v - cy)) };
  }
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return { box, least: Math.min(box[2] - box[0], box[3] - box[1]) / 2, deep: (u, v) => {
    let inside = false, far = Infinity;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ax, ay] = points[j], [bx, by] = points[i], dx = bx - ax, dy = by - ay, t = clamp(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      far = Math.min(far, (u - ax - t * dx) ** 2 + (v - ay - t * dy) ** 2);
      if (ay > v !== by > v && u < ((bx - ax) * (v - ay)) / (by - ay) + ax) inside = !inside;
    }
    return (inside ? 1 : -1) * Math.sqrt(far);
  } };
}
/** Goes through the cells of an area: act(cell, weight 0-1). The edge is soft by `soft` of its half width. */
function within(sheet, e, act, light) {
  const { grid: G, mask, mark: M, x0, y0 } = sheet, k = 1 / sheet.k, pick = (i) => (e.only === 'light' ? ease(0.35, 0.65, light[i]) : e.only === 'dark' ? 1 - ease(0.35, 0.65, light[i]) : e.only === 'lines' ? ease(0.15, 0.5, Math.max(Math.abs(M[i * 3]), Math.abs(M[i * 3 + 2])) / 127) : 1);
  if (!e.area) { for (let i = 0; i < G * G; i++) if (mask[i]) act(i, pick(i)); return; }
  const { box, least, deep } = areaOf(e.area), edge = Math.max(k, (e.soft ?? 0.4) * least), [i0, j0] = [box[0], box[1]].map((v, n) => Math.max(0, Math.floor((v - edge) / k + (n ? y0 : x0)))), [i1, j1] = [box[2], box[3]].map((v, n) => Math.min(G - 1, Math.ceil((v + edge) / k + (n ? y0 : x0))));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = j * G + i;
    if (!mask[c]) continue;
    const w = ease(-edge / 2, edge / 2, deep((i + 0.5 - x0) * k, (j + 0.5 - y0) * k));
    if (w > 0) act(c, w * pick(c));
  }
}

// ------------------------------------------------------------------------------------------------ paint
const STEP = 0.1;                                             // light that a full mark (marks.js) adds at strength 1
const whole = new WeakMap();
/** A relief without cracks. Where one part stands in front of another, the depth model leaves a steep slope of several cells that can carry no dots: a black crack beside a
 *  nose. Each of these cells goes to the nearer end of the slope, so that front and back meet in one step. */
function closed(shape) {
  if (whole.has(shape)) return whole.get(shape);
  const { grid: G, mask, height: H } = shape, steep = 0.013 * 65535, height = H.slice(), loose = new Uint8Array(G * G);
  let edge = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) for (const [q, there] of [[1, i + 1 < G], [G, j + 1 < G]]) { const c = j * G + i; if (there && mask[c] && mask[c + q] && Math.abs(H[c] - H[c + q]) > steep) loose[c] = loose[c + q] = 1; }
  const beside = (c) => [c % G ? c - 1 : -1, c % G < G - 1 ? c + 1 : -1, c - G, c + G].filter((q) => q >= 0 && q < G * G && mask[q]);
  for (let c = 0; c < G * G; c++) if (loose[c] && beside(c).some((q) => !loose[q])) edge.push(c);
  while (edge.length) {
    const got = edge.map((c) => [c, beside(c).filter((q) => !loose[q]).map((q) => height[q]).sort((a, b) => Math.abs(a - H[c]) - Math.abs(b - H[c]))[0]]), next = new Set();
    for (const [c, h] of got) { height[c] = h; loose[c] = 0; }
    for (const [c] of got) for (const q of beside(c)) if (loose[q]) next.add(q);
    edge = [...next];
  }
  const made = { ...shape, height };
  whole.set(shape, made);
  return made;
}
/** The shape an enhanced object is laid on: a relief without cracks, with the parts that were raised or lowered. */
export function raised(shape, touch) {
  if (shape.kind === 'solid') return shape;
  shape = closed(shape);
  const list = touch.filter((e) => e.raise && on(e, 'front'));
  if (!list.length) return shape;
  const height = shape.height.slice(), sheet = sheetOf(shape), light = Float32Array.from(shape.light, (v) => v / 255);
  for (const e of list) within(sheet, { ...e, soft: e.soft ?? 1 }, (i, w) => { height[i] = clamp(height[i] + e.raise * w * 65535, 0, 65535); }, light);
  return { ...shape, height };
}
const BODY = 0.7, KEEP = 0.35, TURNED = 0.6, SPREAD = 0.28, ROOM = 1.5;
/**
 * Makes a figure stand out in the glass. In a crystal a dark part is no colour but a hole: a clear bell, dark hair or black armour would only be gaps through which the far side shows.
 * body: 0-1 for every cell: brings each part near one level (BODY), keeps only a share of its being lighter or darker than others (KEEP), and spreads the part's own light and dark
 * around that: dense and thin side by side. invert: 0-1: turns the broad light around, so that the dark or clear body glows. Fine lines stay bright in both.
 */
function filled(v, mask, G, per, body, invert) {
  const r = Math.round(0.022 * per), base = soft(v, mask, G, r), own = v.map((x, i) => x - base[i]), wide = soft(own.map((x) => x * x), mask, G, 2 * r);
  for (let i = 0; i < v.length; i++) if (body[i] || invert[i]) {
    const b = base[i] + (1 - 2 * base[i]) * invert[i], much = Math.sqrt(wide[i]), more = clamp(SPREAD / (much + 0.03), 1, 3), t = b + own[i];
    const level = Math.max(0.35, Math.min(BODY + (b - 0.5) * (KEEP + (TURNED - KEEP) * invert[i]), 1 - ROOM * more * much)), full = level + more * own[i];      // bright lines need thinner skin beside them, or they drown in it
    v[i] = clamp(t + (full - t) * body[i], 0, 1);
  }
}
/** The light of one side as the crystal should show it. -> { want: 0-1 for every cell, strong: how much its fine lines count, off: 1 where no dot is wanted, drawn: lines drawn by hand } */
function paint(sheet, touch, side) {
  const { grid: G, mask, mark: M } = sheet, own = Float32Array.from(sheet.light, (v) => v / 255), want = own.slice(), strong = new Float32Array(G * G), off = new Uint8Array(G * G), drawn = [];
  const maps = Object.fromEntries(['body', 'invert', 'lines'].map((k) => {      // here an area's value takes the place of the whole figure's
    const map = k === 'lines' ? strong : new Float32Array(G * G);
    for (const e of touch) if (on(e, side) && e[k] !== undefined) within(sheet, e, (i, w) => { map[i] += (e[k] - map[i]) * w; }, own);
    return [k, map];
  }));
  if (touch.some((e) => on(e, side) && (e.body || e.invert))) filled(want, mask, G, sheet.per, maps.body, maps.invert);
  for (const e of touch) {
    if (!on(e, side)) continue;
    if (e.tool === 'line') { drawn.push(draw(sheet, want, e)); continue; }
    if (e.smooth) { const s = soft(want, mask, G, 3); within(sheet, e, (i, w) => { want[i] += (s[i] - want[i]) * w * e.smooth; }, own); }
    if (e.light) within(sheet, e, (i, w) => { want[i] = e.light > 0 ? want[i] + 0.6 * e.light * w * (1 - want[i]) : want[i] * (1 + e.light * w); }, own);
    if (e.contrast) {
      let sum = 0, all = 0;
      within(sheet, e, (i, w) => { sum += want[i] * w; all += w; }, own);
      within(sheet, e, (i, w) => { want[i] = sum / all + (want[i] - sum / all) * (1 + e.contrast * w); }, own);
    }
    if (e.detail || e.folds) within(sheet, e, (i, w) => { want[i] += (STEP / 127) * w * ((e.detail ?? 0) * (M[i * 3] + M[i * 3 + 2]) + (e.folds ?? 0) * M[i * 3 + 1]); }, own);
    if (e.remove) within(sheet, e, (i, w) => { if (w > 0.5) off[i] = 1; }, own);
    for (let i = 0; i < want.length; i++) want[i] = clamp(want[i], 0, 1);
  }
  return { want, strong, off, drawn };
}
/** Draws a line into the light: a smooth curve through its points, pulled to the line in the picture if it runs close by. -> the curve, cells: [x, y, 1, x, y, 1, ...] */
function draw({ grid: G, mask, k, x0, y0 }, want, { points, width, light, snap }) {
  const P = points.map(([x, y]) => [clamp(x * k + x0 - 0.5, 0, G - 1), clamp(y * k + y0 - 0.5, 0, G - 1)]), curve = [], at = (i) => P[clamp(i, 0, P.length - 1)], read = (x, y) => { const c = Math.round(y) * G + Math.round(x); return mask[c] ? want[c] : null; };
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1])));
    for (let q = i ? 1 : 0; q <= n; q++) { const t = q / n; curve.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t))); }
  }
  if (snap && light) {
    const reach = Math.round(8 * k), sign = Math.sign(light), way = curve.map((p, i) => { const a = curve[Math.max(0, i - 2)], b = curve[Math.min(curve.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    // the best way along the line: each step may move sideways by one cell at most, so the curve cannot jump to a neighbour
    const N = 2 * reach + 1, cost = curve.map(() => new Float32Array(N)), from = curve.map(() => new Int8Array(N));
    curve.forEach(([x, y], i) => { for (let o = 0; o < N; o++) {
      const s = o - reach, v = read(x + s * way[i][0], y + s * way[i][1]), here = (v === null ? 1 : -sign * v) + 0.02 * Math.abs(s) / reach;
      let best = Infinity, w = 0;
      if (i) for (let d = -1; d <= 1; d++) { const c = cost[i - 1][o + d]; if (c + 0.03 * Math.abs(d) < best) { best = c + 0.03 * Math.abs(d); w = d; } } else best = 0;
      cost[i][o] = best + here; from[i][o] = w;
    } });
    let o = cost.at(-1).indexOf(Math.min(...cost.at(-1)));
    const slide = curve.map(() => 0);
    for (let i = curve.length - 1; i >= 0; i--) { slide[i] = o - reach; o += from[i][o]; }
    curve.forEach((p, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 3); j <= Math.min(curve.length - 1, i + 3); j++) { s += slide[j]; n++; } p[0] += (s / n) * way[i][0]; p[1] += (s / n) * way[i][1]; });
  }
  const s = Math.max(0.6, (width * k) / 2), r = Math.ceil(2.5 * s), got = new Map();
  for (const [x, y] of curve) for (let j = Math.max(0, Math.round(y) - r); j <= Math.min(G - 1, Math.round(y) + r); j++) for (let i = Math.max(0, Math.round(x) - r); i <= Math.min(G - 1, Math.round(x) + r); i++) {
    const c = j * G + i, w = Math.exp(-((i - x) ** 2 + (j - y) ** 2) / (2 * s * s));
    if (mask[c] && w > (got.get(c) ?? 0.02)) got.set(c, w);
  }
  for (const [c, w] of got) want[c] = clamp(light > 0 ? want[c] + light * w * (1 - want[c]) : want[c] * (1 + light * w), 0, 1);
  return light > 0 ? curve.flatMap(([x, y]) => [x, y, 1]) : [];
}

// ------------------------------------------------------------------------------------------------ rows
/** The fine bright lines in a sheet, strongest first, each as cells [x, y, strength, ...]: the crests of its light, followed from cell to cell. */
export function crests({ grid: G, mask }, want, strong, { low = 0.012, high = 0.03, least = 5 } = {}) {
  const K = [0.0545, 0.2442, 0.4026, 0.2442, 0.0545], half = new Float32Array(G * G), V = new Float32Array(G * G), n = G * G;      // a little soft: single cells are noise
  for (let c = 2; c < n - 2; c++) half[c] = K[0] * (want[c - 2] + want[c + 2]) + K[1] * (want[c - 1] + want[c + 1]) + K[2] * want[c];
  for (let c = 2 * G; c < n - 2 * G; c++) V[c] = K[0] * (half[c - 2 * G] + half[c + 2 * G]) + K[1] * (half[c - G] + half[c + G]) + K[2] * half[c];
  const E = new Float32Array(n), X = new Float32Array(n), Y = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), order = [];
  for (let j = 2; j < G - 2; j++) for (let i = 2; i < G - 2; i++) {
    const c = j * G + i;
    if (!strong[c] || !mask[c] || !mask[c - 2] || !mask[c + 2] || !mask[c - 2 * G] || !mask[c + 2 * G]) continue;
    const v = V[c], xx = V[c + 1] + V[c - 1] - 2 * v, yy = V[c + G] + V[c - G] - 2 * v, xy = (V[c + G + 1] + V[c - G - 1] - V[c + G - 1] - V[c - G + 1]) / 4, bend = (xx + yy) / 2 - Math.hypot((xx - yy) / 2, xy);      // how sharply the light falls off across the line
    if (bend * strong[c] >= -low) continue;
    let nx = xy, ny = bend - xx;
    if (Math.abs(nx) + Math.abs(ny) < 1e-9) { nx = xx < yy ? 1 : 0; ny = 1 - nx; }
    const l = Math.hypot(nx, ny);
    nx /= l; ny /= l;
    const o = -(((V[c + 1] - V[c - 1]) / 2) * nx + ((V[c + G] - V[c - G]) / 2) * ny) / bend;      // from the cell's middle to the crest
    if (Math.abs(o * nx) > 0.6 || Math.abs(o * ny) > 0.6) continue;
    E[c] = -bend * strong[c]; X[c] = i + o * nx; Y[c] = j + o * ny; A[c] = -ny; B[c] = nx;
    if (E[c] > high) order.push(c);
  }
  order.sort((a, b) => E[b] - E[a]);
  const used = new Uint8Array(n), lines = [], along = (c, way) => {
    const out = [];
    let dx = A[c] * way, dy = B[c] * way;
    for (;;) {
      let best = -1, good = 0.35;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const q = c + b * G + a;
        if (used[q] || !E[q]) continue;
        const ux = X[q] - X[c], uy = Y[q] - Y[c], fit = ((ux * dx + uy * dy) / (Math.hypot(ux, uy) || 1)) * Math.abs(A[q] * dx + B[q] * dy);
        if (fit > good) { good = fit; best = q; }
      }
      if (best < 0) return out;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) used[c + b * G + a] = 1;      // nothing runs right beside it
      const sign = A[best] * dx + B[best] * dy < 0 ? -1 : 1;
      dx = A[best] * sign; dy = B[best] * sign; c = best;
      out.push([X[c], Y[c], E[c]]);
    }
  };
  for (const c of order) {
    if (used[c]) continue;
    used[c] = 1;
    const go = along(c, 1), line = [...along(c, -1).reverse(), [X[c], Y[c], E[c]], ...go];
    if (line.length >= least) lines.push(line.flat());
  }
  const worth = (l) => { let s = 0; for (let i = 2; i < l.length; i += 3) s += l[i]; return s / Math.sqrt(l.length); };
  return lines.map((l) => [worth(l), l]).sort((a, b) => b[0] - a[0]).map((v) => v[1]);
}

/** Everything the list asks for, worked out once for a shape: each side's sheet, light and lines. */
export function prepare(shape, touch) {
  return Object.fromEntries(sidesOf(shape).map((side) => { const sheet = sheetOf(shape, side), p = paint(sheet, touch, side); return [side, { sheet, ...p, lines: [...p.drawn.filter((l) => l.length), ...crests(sheet, p.want, p.strong)] }]; }));
}

/**
 * Dots along the fine lines, as `seeds` for the engine (dots.js): each a safe gap from the next one, and one more row under it for each layer of the skin. Laid around the
 * object's middle, turned as it is. s: { size, depth, width, deep, turn }
 */
export function rows(shape, sides, s, plan) {
  if (plan.beam === 'y') return null;
  const solid = shape.kind === 'solid', E = shape.extent, long = solid ? (E[2] / Math.max(E[0], E[1])) * s.size * s.deep : s.depth * s.size, gx = plan.gapXY * 1.0005, gz = plan.gapZ * 1.0005, [c, i] = turner(s.turn), under = plan.gapZ * plan.layerGap + 1e-3;
  const xyz = [], normal = [], lum = [], mark = [], cells = new Map(), key = (a, b) => a * 65536 + b, rand = rng(11);
  const put = (x, y, z) => {                                  // where it would lie after rounding, if no other is too near
    x = Math.round(x * 1e3) / 1e3; y = Math.round(y * 1e3) / 1e3; z = Math.round(z / PLANE) * PLANE;
    const a = Math.floor(x / gx), b = Math.floor(y / gx);
    for (let p = a - 1; p <= a + 1; p++) for (let q = b - 1; q <= b + 1; q++) for (const e of cells.get(key(p, q)) ?? []) if ((xyz[e] - x) ** 2 + (xyz[e + 1] - y) ** 2 < gx * gx && Math.abs(xyz[e + 2] - z) < gz) return false;
    const k = key(a, b);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(xyz.length);
    xyz.push(x, y, z);
    return true;
  };
  for (const [side, { sheet, want, lines }] of Object.entries(sides)) {
    const { grid: G, height: H, mask, mark: M, cx, cy, per } = sheet, mm = s.size / per, way = side === 'back' ? -1 : 1, other = solid && sides[side === 'back' ? 'front' : 'back'].sheet, rise = long / 65535 / mm;
    for (const l of lines) for (let layer = 0; layer < Math.min(3, plan.shells); layer++) {
      let next = (layer % 2) * gx * 0.5, gone = 0;
      for (let e = 0; e + 3 < l.length; e += 3) {
        const x0 = l[e], y0 = l[e + 1], dx = l[e + 3] - x0, dy = l[e + 4] - y0, len = Math.hypot(dx * s.width, dy) * mm;
        for (; len && next <= gone + len; ) {
          const t = (next - gone) / len, u = x0 + dx * t, v = y0 + dy * t, q = Math.round(v) * G + Math.round(u);
          next += gx * 0.25;
          if (!mask[q] || want[q] < 0.1) continue;
          const gi = (H[mask[q + 1] ? q + 1 : q] - H[mask[q - 1] ? q - 1 : q]) * rise * 0.5, gj = (H[mask[q + G] ? q + G : q] - H[mask[q - G] ? q - G : q]) * rise * 0.5, slope = Math.hypot(gi / s.width, gj);
          if (solid && (slope > 2.5 || (layer && (H[q] + other.height[q - 2 * Math.round(u - cx)] - 65535) * rise * mm < 4 * layer * under))) continue;      // too steep, or too thin for a deeper row
          const x = (u - cx) * mm * s.width * way, y = (cy - v) * mm, z = (H[q] / 65535 - 0.5) * long * way + (plan.shift || 0) - layer * under * way;
          if (!put(x * c + z * i, y, z * c - x * i)) continue;
          const n = Math.hypot(gi / s.width, gj, 1), a = (-gi / s.width / n) * way, b = (1 / n) * way;
          normal.push(a * c + b * i, gj / n, b * c - a * i);
          lum.push(want[q]); mark.push(M[q * 3], M[q * 3 + 1], M[q * 3 + 2]);
          next += gx * 0.77;
        }
        gone += len;
      }
    }
  }
  return { xyz: Float32Array.from(xyz), normal: Float32Array.from(normal), lum: Float32Array.from(lum), mark: Int8Array.from(mark), rank: Float32Array.from(lum, () => rand()) };
}

// ------------------------------------------------------------------------------------------------ fit
/** The settings an enhanced object starts with: the picture's own light. With all of them the sliders still work, from here on. */
export const LOOK = { relief: { contrast: 0, sculpt: 0.1, sharp: 0, texture: 0, folds: 0, brightness: 0, dark: 0, bright: 0 }, solid: { contrast: 0.25, sculpt: 0.6, sharp: 0, texture: 0, folds: 0.4, brightness: 0.1, dark: 0, bright: 0 } };
// White grows ever more slowly with the number of dots (auto.js), and the picture's numbers are not light but steps for the eye. This turns a step of the picture into
// the `lum` that makes tone.js show the right share of dots. COVER: how much of the area all dots of a usual crystal cover.
// EYE: 2.2 would be the light of a photo; crystals are looked at in the dark, where middle tones may be lighter, and most so in a full figure, whose far side shines through.
const COVER = 0.777, EYE = { relief: 1.5, solid: 1.1 };
const LIGHT = Object.fromEntries(Object.entries(EYE).map(([kind, eye]) => [kind, Float32Array.from({ length: 256 }, (_, i) => {
  const u = toneUniforms({ ...LOOK.relief, sculpt: 0, light: [0, 0] }), share = -Math.log(1 - (1 - Math.exp(-COVER)) * (i / 255) ** eye) / COVER;
  let a = 0, b = 1;
  for (let n = 0; n < 24; n++) { const m = (a + b) / 2; if (density(m, 0, 0, 1, u) < share) a = m; else b = m; }
  return (a + b) / 2;
})]));
const lit = (v, L) => { const x = clamp(v, 0, 1) * 255, i = Math.min(254, Math.floor(x)); return L[i] + (L[i + 1] - L[i]) * (x - i); };

/** Gives the dots of an enhanced object their light (`lum`), from the painted sheets. -> 1 for each dot that is not wanted at all */
export function relit({ count, xyz, normal: N, lum }, shape, sides, s) {
  const solid = shape.kind === 'solid', E = shape.extent, long = solid ? (E[2] / Math.max(E[0], E[1])) * s.size * s.deep : 1, [c, i] = turner(s.turn), off = new Uint8Array(count);
  for (let d = 0, e = 0; d < count; d++, e += 3) {
    const x = xyz[e] * c - xyz[e + 2] * i, z = xyz[e + 2] * c + xyz[e] * i, { grid: G, cx, cy, per } = sides.front.sheet, mm = s.size / per, v = cy - xyz[e + 1] / mm, way = x / (mm * s.width);
    const under = (side) => (sides[side].sheet.height[Math.round(v) * G + Math.round(cx + (side === 'back' ? -way : way))] / 65535 - 0.5) * long - (side === 'back' ? -z : z);      // how far behind what this side sees, mm
    const back = solid && under('back') < under('front'), { sheet: { mask }, want, off: gone } = sides[back ? 'back' : 'front'], u = cx + (back ? -way : way), a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b, at = Math.round(v) * G + Math.round(u);
    let sum = 0, all = 0;
    for (let k = 0; k < 4; k++) { const j = (b + (k >> 1)) * G + a + (k & 1), w = (k & 1 ? p : 1 - p) * (k >> 1 ? q : 1 - q); if (mask[j]) { sum += want[j] * w; all += w; } }
    let share = all > 0.01 ? 1 : 0;
    if (solid && share) share =                               // only what this side sees; steep walls and hidden parts keep the light of the model
      ease(1.2, 0.5, under(back ? 'back' : 'front')) * ease(0.12, 0.4, Math.abs(N[e + 2] * c + N[e] * i));
    lum[d] = lit(share ? lum[d] + (sum / all - lum[d]) * share : lum[d], solid ? LIGHT.solid : LIGHT.relief);
    if (share > 0.5 && gone[at]) off[d] = 1;
  }
  return off;
}

const SIGMA = 0.05, REACH = 2.6 * SIGMA;                      // mm: what the eye melts together at reading distance
/**
 * Chooses the dots that show. A dot is turned on or off if that brings the soft average around it nearer to the light wanted; a few rounds over all dots are enough. The choice goes into
 * `rank`, so page, file and sliders all go on as before: a chosen dot lies below its share, any other above it. rank0: the order they were laid in.
 */
export function fit({ count: n, xyz, normal: N, lum, mark: K, rank }, rank0, tone, { flat, turn, own }) {
  const u = toneUniforms(tone), [c, s] = turner(turn), D = flat ? 2 : 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], P = new Float32Array(n * 3);
  if (!n) return;
  for (let i = 0; i < n * 3; i += 3) {                        // a relief is looked at from its front: there only across counts
    P[i] = flat ? xyz[i] * c - xyz[i + 2] * s : xyz[i]; P[i + 1] = xyz[i + 1]; P[i + 2] = flat ? 0 : xyz[i + 2];
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
  }
  const inv = 1 / REACH, w = Math.floor((hi[0] - lo[0]) * inv) + 3, h = Math.floor((hi[1] - lo[1]) * inv) + 3, d = D === 2 ? 1 : Math.floor((hi[2] - lo[2]) * inv) + 3, start = new Uint32Array(w * h * d + 1), cell = new Uint32Array(n);
  for (let i = 0, e = 0; i < n; i++, e += 3) start[(cell[i] = ((D === 2 ? 0 : Math.floor((P[e + 2] - lo[2]) * inv) + 1) * h + Math.floor((P[e + 1] - lo[1]) * inv) + 1) * w + Math.floor((P[e] - lo[0]) * inv) + 1) + 1]++;
  for (let k = 0; k < w * h * d; k++) start[k + 1] += start[k];
  const fill = start.slice(), from = new Uint32Array(n), at = new Uint32Array(n), Q = new Float32Array(n * 3), S = new Float32Array(n), B = new Uint8Array(n), E = new Float32Array(n);
  for (let i = 0, e = 0; i < n; i++, e += 3) {
    const k = fill[cell[i]]++, o = k * 3;
    from[k] = i; at[k] = cell[i]; Q[o] = P[e]; Q[o + 1] = P[e + 1]; Q[o + 2] = P[e + 2];
    S[k] = density(lum[i], N[e], N[e + 1], N[e + 2], u, own ? own[i] : 0, K ? K[e] / 127 : 0, K ? K[e + 1] / 127 : 0, K ? K[e + 2] / 127 : 0);
    B[k] = rank0[i] < S[k] ? 1 : 0;
  }
  const T = 512, table = Float32Array.from({ length: T + 1 }, (_, k) => Math.exp((-(k / T) * REACH * REACH) / (2 * SIGMA * SIGMA))), most = REACH * REACH, per = T / most, layers = D === 2 ? [0] : [-w * h, 0, w * h];
  let one = 0, two = 0;
  const near = (k, job, by) => {                              // the dots around one: 0 the error there, 1 what a change would do, 2 make it
    const x = Q[k * 3], y = Q[k * 3 + 1], z = Q[k * 3 + 2], c = at[k];
    let a = 0, b = 0;
    for (const up of layers) for (let row = c + up - w; row <= c + up + w; row += w) for (let e = start[row - 1], end = start[row + 2]; e < end; e++) {
      const dx = Q[e * 3] - x, dy = Q[e * 3 + 1] - y, dz = Q[e * 3 + 2] - z, r = dx * dx + dy * dy + dz * dz;
      if (r >= most) continue;
      const g = table[(r * per) | 0];
      if (job === 1) { a += g * E[e]; b += g * g; } else if (job === 2) E[e] += by * g; else { a += g * B[e]; b += g; }
    }
    one = a; two = b;
  };
  for (let k = 0; k < n; k++) { near(k, 0, 0); E[k] = one - S[k] * two; }
  for (let round = 0; round < 5; round++) {
    let moves = 0;
    for (let k = 0; k < n; k++) { const by = B[k] ? -1 : 1; near(k, 1, 0); if (2 * by * one + two < 0) { B[k] ^= 1; near(k, 2, by); moves++; } }
    if (moves < 0.004 * n) break;
  }
  for (let k = 0; k < n; k++) { const i = from[k], r = rank0[i], share = S[k]; rank[i] = B[k] ? (r < 0.97 * share ? r : 0.97 * share * r) : r > share + 0.03 * (1 - share) ? r : share + (1 - share) * (0.03 + 0.97 * r); }
}
