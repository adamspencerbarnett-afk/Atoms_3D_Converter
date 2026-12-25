// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Size -> everything the vendor used to work out by hand: gaps, layers, block, margin, the largest size that fits.
import { shapeSize } from './shape.js';

/** Safe limits for each kind of laser, mm (sources: docs/RESEARCH.md). green: measured, arXiv 2512.20506. uv: smaller dots, so closer
 *  gaps; what makers and users run (0.06-0.07), with twice as much along the beam, because each dot is longer that way. */
export const SAFE = {
  green: { limitXY: 0.09, limitZ: 0.27, wall: 4, area: [150, 150, 150] },
  uv: { limitXY: 0.07, limitZ: 0.14, wall: 3, area: [70, 70, 150] },
};
/** `free`: the user has turned the safe limits off. area: width, depth, height. */
export const MACHINE = { type: 'green', free: false, ...SAFE.green, beam: 'z', origin: 'centre' };
const LIMITS = ['limitXY', 'limitZ', 'wall'];
export const safeFor = (m) => SAFE[m.type] ?? SAFE.green;
/** The machine as it may be used: with the safe limits on, nothing goes below them. */
export function held(m) {
  if (m.free) return m;
  const s = safeFor(m);
  return { ...m, ...Object.fromEntries(LIMITS.map((k) => [k, Math.max(m[k], s[k])])) };
}
/** Which safe limits a set of dots goes past: the gaps it was laid with and its measured distance to the glass. */
export function past(m, { gapXY, gapZ, wall }) {
  const s = safeFor(m), under = (v, least) => v < least - 1e-3;
  return [under(gapXY, s.limitXY) && 'across', under(gapZ, s.limitZ) && 'along', under(wall, s.wall) && 'wall'].filter(Boolean);
}
export const DETAIL = { light: 300000, standard: 800000, fine: 1600000 };   // the most dots the full safe set may have
const LAYERS = { light: 3, standard: 5, fine: 7 };             // the most shells (operators use 3 to 7)
export const BLOCKS = [[50, 50, 50], [50, 80, 50], [80, 50, 50], [60, 60, 60], [60, 100, 60], [100, 60, 60], [80, 80, 80], [80, 120, 80], [120, 80, 80], [100, 100, 100], [100, 150, 100], [150, 100, 100], [150, 150, 150]];
const SPARE = 1.1;                                            // 10 % over the limit: 0.09 -> 0.10 mm, what operators use
const LAYER = 1.08;                                           // gap units between shells
const FILL = 0.56;                                            // dots laid per gap unit of area (tests hold it to this)

const BRIGHT = 180;                                           // dots per mm2 seen from the front that count as fully lit

export const wallOf = (block, m) => Math.max(m.wall, 0.05 * Math.min(...block));

/** The machine's work area turned to the picture's axes: a crystal lies on its back or stands. */
export const largest = (m) => (m.beam === 'y' ? [m.area[0], m.area[2], m.area[1]] : m.area);
export const blocksFor = (m) => BLOCKS.filter((b) => b.every((v, i) => v <= largest(m)[i]));

/** Depth of the shells behind the front one, mm. */
const shells = (layers, gapZ, m) => (m.beam === 'z' ? (layers > 1 ? layers : 0) * LAYER * gapZ : 0);

export function fits(extent, block, m) {
  const w = wallOf(block, m);
  return extent.every((v, i) => v <= block[i] - 2 * w + 1e-6);
}

/** Area of the surface in gap units (what decides the number of dots). */
export function gapArea(mesh, gapXY, gapZ, beam) {
  const { position: P, index: T } = mesh, sx = 1 / gapXY, sy = 1 / (beam === 'y' ? gapZ : gapXY), sz = 1 / (beam === 'y' ? gapXY : gapZ);
  let sum = 0;
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = (P[b] - P[a]) * sx, uy = (P[b + 1] - P[a + 1]) * sy, uz = (P[b + 2] - P[a + 2]) * sz, vx = (P[c] - P[a]) * sx, vy = (P[c + 1] - P[a + 1]) * sy, vz = (P[c + 2] - P[a + 2]) * sz;
    sum += Math.sqrt((uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2) / 2;
  }
  return sum;
}

/** Gaps and layers for a placed surface. Small: the safe gap, fewer dots. Large: fewer layers, then wider gaps. */
export function spacing(mesh, { detail = 'standard' }, m = MACHINE) {
  let gapXY = m.limitXY * SPARE, gapZ = m.limitZ * SPARE;
  const one = gapArea(mesh, gapXY, gapZ, m.beam) * FILL, budget = DETAIL[detail];
  const layers = Math.max(m.free ? 1 : 3, Math.min(LAYERS[detail], Math.floor(budget / one)));
  const over = (one * layers) / budget;
  if (over > 1) { const k = Math.sqrt(over); gapXY *= k; gapZ *= k; }
  // Larger models have fewer dots for each square millimetre. Show a larger share of them, and a smaller share on small
  // models, so that a size change does not read as a light change. Past 1.5 there are simply too few: say so.
  const front = (FILL * layers) / (gapXY * (m.beam === 'y' ? gapZ : gapXY)), need = Math.pow(BRIGHT / front, 0.6);
  return { gapXY, gapZ, layers, layerGap: LAYER, expected: Math.round(Math.min(budget, one * layers)), widened: over > 1.02,
    level: Math.min(1.5, Math.max(0.55, need)), front, faint: need > 1.6 };
}

/** The block for a model: the user's own, or the smallest usual one that keeps the wall margin. */
export function blockFor(extent, choice, m = MACHINE) {
  if (choice !== 'auto') return choice;
  const room = [extent[0], extent[1], extent[2] + shells(7, m.limitZ * SPARE, m)];
  const ok = blocksFor(m).filter((b) => fits(room, b, m));
  return ok.sort((a, b) => a[0] * a[1] * a[2] - b[0] * b[1] * b[2])[0] || null;
}

/** `form`: { depth (share of size), width, deep }. The largest size (mm) the shape may have in the block, or in the machine's largest block when that is automatic. */
export function maxSize(shape, form, choice, m = MACHINE) {
  let best = 0;
  for (const b of choice === 'auto' ? blocksFor(m) : [choice]) {
    const w = wallOf(b, m), e = shapeSize(shape, { ...form, size: 100, depth: 100 * form.depth }), extra = shells(7, m.limitZ * SPARE, m);
    const k = Math.min((b[0] - 2 * w) / e[0], (b[1] - 2 * w) / e[1], (b[2] - 2 * w - extra) / Math.max(e[2], 1e-6));
    best = Math.max(best, Math.floor(100 * k));
  }
  return best;
}

/** One call for the worker: surface -> options for layDots. The dots' depth is centred with the shells counted in. */
export function planDots(mesh, o, m = MACHINE) {
  const s = spacing(mesh, o, m);
  const block = blockFor(mesh.extent, o.block, m);
  if (!block) return { ...s, block: null };
  const w = wallOf(block, m), back = mesh.kind === 'solid' ? 0 : shells(s.layers, s.gapZ, m) / 2;
  return { ...s, block, wall: w, shift: back, beam: m.beam, inward: mesh.kind === 'solid' || m.beam === 'y' ? 'normal' : 'back', closed: mesh.kind === 'solid',
    bounds: { min: block.map((v) => -v / 2 + w), max: block.map((v) => v / 2 - w) } };
}
