// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Size, dot count and skin -> everything the vendor used to work out by hand: gaps, layers, block, margin, the largest size that fits.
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
/** The Dot count control: 0.5 is the start, 1 the most the safe gaps have room for, up to 1.5 the gaps shrink to half (safe limits off). */
export const DOTS = { start: 0.5, safe: 1, most: 1.5 };
/** For tone.js. Not more than this: past it the shadows fill up too, and the figure turns into a flat white shape. */
export const fillFor = (dots) => 2 ** ((dots < DOTS.start ? 4 : 4.6) * (Math.min(DOTS.safe, dots) - DOTS.start));
const BUDGET = 800000, MOST = 3200000, LAYERS = 5;            // the most dots laid at the start, and ever; the shells at the start (operators use 3 to 7)
export const budgetFor = (dots) => Math.round(BUDGET * 4 ** Math.max(0, Math.min(DOTS.most, dots) - DOTS.start));
/** The machine as the Dot count control uses it: past the safe mark, and only with the safe limits off, its gaps shrink. */
export function pressed(m, dots = DOTS.start) {
  const k = m.free ? 1 - Math.max(0, Math.min(DOTS.most, dots) - DOTS.safe) : 1;
  return k < 1 ? { ...m, limitXY: Math.max(0.02, m.limitXY * k), limitZ: Math.max(0.04, m.limitZ * k) } : m;
}
/** Dots lie on flat layers this far apart along the beam, mm: the layer height xTool Studio starts with. Too fine to see. */
export const PLANE = 0.04;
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
/** From one shell to the next at the front of the figure, mm. */
const shellStep = (gapXY, gapZ, m) => LAYER * (m.beam === 'y' ? gapXY : gapZ);
/** How deep the skin of dots is at the front, mm (0: a single sheet). */
export const skinOf = (plan, m = MACHINE) => (plan.layers > 1 ? plan.layers * shellStep(plan.gapXY, plan.gapZ, m) : 0);
/** Room kept behind a relief for its shells, mm. A thicker skin than usual needs more. */
const behind = (m, skin) => (m.beam === 'z' ? Math.max(shells(7, m.limitZ * SPARE, m), skin ? skin + shellStep(0, m.limitZ * SPARE, m) : 0) : 0);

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

/** How many of `layers` shells find room, as a share: they hinder each other a little, and thin parts of a solid take fewer. */
function room({ thick, normal: N }, layers, gapXY, gapZ, m) {
  let share = layers < 3 ? 0.92 : 0.72 + 0.4 / layers;
  if (thick && layers > 1) {
    const step = Math.max(1, Math.floor(thick.length / 3000)), gy = m.beam === 'y' ? gapZ : gapXY, gz = m.beam === 'y' ? gapXY : gapZ;
    let sum = 0, n = 0;
    for (let i = 0; i < thick.length; i += step, n++) {
      const x = N[i * 3] * gapXY, y = N[i * 3 + 1] * gy, z = N[i * 3 + 2] * gz, one = (LAYER * Math.hypot(x * gapXY, y * gy, z * gz)) / (Math.hypot(x, y, z) || 1);
      sum += Math.min(1, (1 + Math.max(0, (0.5 * thick[i]) / one - 0.5)) / layers);
    }
    share *= sum / n;
  }
  return share;
}

/**
 * Gaps and layers for a placed surface. Small: the safe gap, fewer dots. Large: fewer layers, then wider gaps.
 * o: { dots: the Dot count control, skin: mm of depth filled with shells, null = automatic, budget }
 */
export function spacing(mesh, { dots = DOTS.start, skin = null, budget = budgetFor(dots) }, m = MACHINE) {
  const plan = (m, budget, skin, like) => {
    const xy = m.limitXY * SPARE, z = m.limitZ * SPARE, one = gapArea(mesh, xy, z, m.beam) * FILL, step = shellStep(xy, z, m);
    const auto = Math.max(dots > DOTS.safe ? 1 : 3, Math.min(LAYERS, Math.floor(budget / one))), at = (k) => (skin === null ? auto : Math.max(1, Math.round(skin / (step * k))));
    const laid = (n, k) => ((one * n) / (k * k)) * room(mesh, n, xy * k, z * k, m);
    if (like) budget = Math.max(budget, Math.min(MOST, laid(at(like.k), like.k)));      // a thicker skin must not cost the front its dots
    let k = 1;                                                // how much wider than the safe gap
    for (let i = 0; i < 20 && laid(at(k), k) > budget * 1.001; i++) k *= Math.max(1.002, (laid(at(k), k) / budget) ** (skin === null ? 1 / 2 : 1 / 3));
    const gapXY = xy * k, gapZ = z * k, layers = at(k), front = (FILL * layers) / (gapXY * (m.beam === 'y' ? gapZ : gapXY));
    return { gapXY, gapZ, layers, front, expected: Math.round(laid(layers, k)), need: Math.round(laid(skin === null ? LAYERS : at(1), 1)), widened: k > 1.01, k };
  };
  const tight = pressed(m, dots), auto = plan(tight, budget, null), now = skin === null ? auto : plan(tight, budget, skin, auto), usual = plan(m, BUDGET, null);
  // Larger models have fewer dots for each square millimetre. Show a larger share of them, and a smaller share on small
  // models, so that a size change does not read as a light change. Past 1.5 there are simply too few: say so.
  // Measured on the usual dots, not on the user's: more dots than usual must look like more.
  const share = (front) => Math.pow(BRIGHT / front, 0.6);
  return { ...now, front: usual.front, dense: now.expected / usual.expected, layerGap: LAYER, level: Math.min(1.5, Math.max(0.55, share(usual.front))), faint: share(now.front) > 1.6 };
}

/** The block for a model: the user's own, or the smallest usual one that keeps the wall margin. `skin`: for a relief, its shells lie behind it. */
export function blockFor(extent, choice, m = MACHINE, skin = 0) {
  if (choice !== 'auto') return choice;
  const room = [extent[0], extent[1], extent[2] + behind(m, skin)];
  const ok = blocksFor(m).filter((b) => fits(room, b, m));
  return ok.sort((a, b) => a[0] * a[1] * a[2] - b[0] * b[1] * b[2])[0] || null;
}

/** `form`: { depth (share of size), width, deep }. The largest size (mm) the shape may have in the block, or in the machine's largest block when that is automatic. */
export function maxSize(shape, form, choice, m = MACHINE, skin = 0) {
  let best = 0;
  for (const b of choice === 'auto' ? blocksFor(m) : [choice]) {
    const w = wallOf(b, m), e = shapeSize(shape, { ...form, size: 100, depth: 100 * form.depth }), extra = behind(m, skin);
    const k = Math.min((b[0] - 2 * w) / e[0], (b[1] - 2 * w) / e[1], (b[2] - 2 * w - extra) / Math.max(e[2], 1e-6));
    best = Math.max(best, Math.floor(100 * k));
  }
  return best;
}

/** One call for the worker: surface -> options for layDots. The dots' depth is centred with the shells counted in. */
export function planDots(mesh, o, m = MACHINE) {
  const s = spacing(mesh, o, m);
  const block = blockFor(mesh.extent, o.block, m, mesh.kind === 'solid' ? 0 : o.skin);
  if (!block) return { ...s, block: null };
  const w = wallOf(block, m), back = mesh.kind === 'solid' ? 0 : shells(s.layers, s.gapZ, m) / 2;
  return { ...s, block, wall: w, shift: back, beam: m.beam, plane: PLANE, inward: mesh.kind === 'solid' || m.beam === 'y' ? 'normal' : 'back', closed: mesh.kind === 'solid',
    bounds: { min: block.map((v) => -v / 2 + w), max: block.map((v) => v / 2 - w) } };
}
