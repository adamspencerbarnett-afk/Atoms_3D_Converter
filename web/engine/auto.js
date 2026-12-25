// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Size, dot count and skin -> everything the vendor used to work out by hand: gaps, layers, block, margin.

/** Safe limits for each kind of laser, mm (sources: docs/RESEARCH.md). green: measured, arXiv 2512.20506. uv: smaller dots, so closer
 *  gaps; what makers and users run (0.06-0.07), with twice as much along the beam, because each dot is longer that way. */
export const SAFE = {
  green: { limitXY: 0.09, limitZ: 0.27, wall: 4 },
  uv: { limitXY: 0.07, limitZ: 0.14, wall: 3 },
};
/** `free`: the user has turned the safe limits off. beam: along z, the crystal lies on its back (the page knows only this); along y, it stands. */
export const MACHINE = { type: 'green', free: false, ...SAFE.green, beam: 'z' };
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
const BUDGET = 800000, MOST = 3200000;                        // the most dots laid at the start, and ever
/** The skin of dots, counted in layers from the surface in. A picture's relief is seen from one side: 3, the least operators use. A full figure is
 *  seen from all sides and through its far side as well: 2, or its arms fill up and its face blurs. Sources and tests: docs/RESEARCH.md. */
export const LAYERS = { relief: 3, solid: 2, most: 8 };
export const budgetFor = (dots) => Math.round(BUDGET * 4 ** Math.max(0, Math.min(DOTS.most, dots) - DOTS.start));
/** The machine as the Dot count control uses it: past the safe mark, and only with the safe limits off, its gaps shrink. */
export function pressed(m, dots = DOTS.start) {
  const k = m.free ? 1 - Math.max(0, Math.min(DOTS.most, dots) - DOTS.safe) : 1;
  return k < 1 ? { ...m, limitXY: Math.max(0.02, m.limitXY * k), limitZ: Math.max(0.04, m.limitZ * k) } : m;
}
/** Dots lie on flat layers this far apart along the beam, mm: the layer height xTool Studio starts with. Too fine to see. */
export const PLANE = 0.04;
/** The crystal's sides, mm: the start, and the least and most that can be typed. */
export const CRYSTAL = { start: [50, 50, 50], least: 20, most: 300 };
const BLOCKS = [[50, 50, 50], [50, 80, 50], [80, 50, 50], [60, 60, 60], [60, 100, 60], [100, 60, 60], [80, 80, 80], [80, 120, 80], [120, 80, 80], [100, 100, 100], [100, 150, 100], [150, 100, 100], [150, 150, 150]];
const SPARE = 1.1;                                            // 10 % over the limit: 0.09 -> 0.10 mm, what operators use
const LAYER = 1.08;                                           // gap units between shells
const FILL = 0.56;                                            // dots laid per gap unit of area (tests hold it to this)

const BRIGHT = 180;                                           // dots per mm2 seen from the front that count as fully lit

/** How deep a skin of `layers` is, mm (0: a single sheet). The same for a lying and a standing crystal, so both look alike. */
const deepOf = (layers, gapZ) => (layers > 1 ? layers * LAYER * gapZ : 0);
/** Room kept behind a relief for its shells, mm: for the thickest skin, so that changing it never changes the crystal. */
export const behind = (m) => (m.beam === 'z' ? deepOf(LAYERS.most, m.limitZ * SPARE) : 0);

function fits(extent, block, m) {
  return extent.every((v, i) => v <= block[i] - 2 * m.wall + 1e-6);
}

/** Area of the surface in gap units (what decides the number of dots). */
export function gapArea(mesh, gapXY, gapZ, beam) {
  const { position: P, index: T } = mesh, sx = 1 / gapXY, sy = 1 / (beam === 'y' ? gapZ : gapXY), sz = 1 / (beam === 'y' ? gapXY : gapZ);
  let sum = 0;
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = (P[b] - P[a]) * sx, uy = (P[b + 1] - P[a + 1]) * sy, uz = (P[b + 2] - P[a + 2]) * sz, vx = (P[c] - P[a]) * sx, vy = (P[c + 1] - P[a + 1]) * sy, vz = (P[c + 2] - P[a + 2]) * sz;
    const p = uy * vz - uz * vy, q = uz * vx - ux * vz, r = ux * vy - uy * vx;
    sum += Math.sqrt(p * p + q * q + r * r) / 2;
  }
  return sum;
}

/** How many of `shells` find room, as a share: they hinder each other a little, and stop at the depth of the skin or the middle of a thin part. */
function room({ thick, normal: N, kind, turned }, shells, skin, gapXY, gapZ, m) {
  let share = shells < 3 ? 0.92 : 0.72 + 0.4 / shells;
  if (N && shells > 1 && (kind === 'solid' || turned || m.beam === 'y')) {
    const count = N.length / 3, step = Math.max(1, Math.floor(count / 3000)), gy = m.beam === 'y' ? gapZ : gapXY, gz = m.beam === 'y' ? gapXY : gapZ;
    let sum = 0, n = 0;
    for (let i = 0; i < count; i += step, n++) {
      const x = N[i * 3] * gapXY, y = N[i * 3 + 1] * gy, z = N[i * 3 + 2] * gz, one = (LAYER * Math.hypot(x * gapXY, y * gy, z * gz)) / (Math.hypot(x, y, z) || 1);
      sum += Math.min(1, (1 + Math.max(0, Math.min(skin, thick ? 0.5 * thick[i] : skin) / one - 0.5)) / shells);
    }
    share *= sum / n;
  }
  return share;
}

/**
 * Gaps and skin for a placed surface. Small: the safe gap, fewer dots. Large: wider gaps, so that the dots stay within the budget.
 * o: { dots: the Dot count control, layers: the Skin thickness control, null = the usual, budget }
 * -> layers: the skin as asked; shells: what is laid for it. In a standing crystal the beam runs along the figure's front, so shells lie closer
 *    together and more of them fill the same depth.
 */
export function spacing(mesh, { dots = DOTS.start, layers = null, budget = budgetFor(dots) }, m = MACHINE) {
  const usually = LAYERS[mesh.kind] ?? LAYERS.relief, more = m.beam === 'y' ? Math.round(m.limitZ / m.limitXY) : 1;
  const areas = new Map(), area = (xy, z, beam) => { const key = xy + ' ' + z; if (!areas.has(key)) areas.set(key, gapArea(mesh, xy, z, beam)); return areas.get(key); };
  const plan = (m, budget, want, like) => {
    const xy = m.limitXY * SPARE, z = m.limitZ * SPARE, one = area(xy, z, m.beam) * FILL;
    const at = (k) => Math.max(1, Math.min(want, Math.floor(LAYERS.most / k + 1e-6))), deep = (n) => (n > 1 ? n * more : 1);   // wider gaps, fewer layers in the room kept for them
    const laid = (k) => ((one * deep(at(k))) / (k * k)) * room(mesh, deep(at(k)), deepOf(at(k), z * k), xy * k, z * k, m);
    if (like) budget = Math.max(budget, Math.min(MOST, laid(like.k)));      // a thicker skin must not cost the front its dots
    let k = 1;                                                // how much wider than the safe gap
    for (let i = 0; i < 20 && laid(k) > budget * 1.001; i++) k *= Math.max(1.002, Math.sqrt(laid(k) / budget));
    const gapXY = xy * k, gapZ = z * k, layers = at(k), shells = deep(layers), front = (FILL * shells) / (gapXY * (m.beam === 'y' ? gapZ : gapXY));
    return { gapXY, gapZ, layers, shells, skin: deepOf(layers, gapZ), front, expected: Math.round(laid(k)), need: Math.round(laid(1)), widened: k > 1.01, k };
  };
  const tight = pressed(m, dots), auto = plan(tight, budget, usually), now = layers === null ? auto : plan(tight, budget, layers, auto), usual = plan(m, BUDGET, usually);
  // Larger models have fewer dots for each square millimetre. Show a larger share of them, and a smaller share on small
  // models, so that a size change does not read as a light change. Past 1.5 there are simply too few: say so.
  // Measured on the usual dots, not on the user's: more dots than usual must look like more.
  // A full figure is seen through: the dots of its far side add to the near ones.
  const share = (front) => Math.pow(BRIGHT / (front * (mesh.kind === 'solid' ? 2 : 1)), 0.6);
  return { ...now, front: usual.front, dense: now.expected / usual.expected, layerGap: LAYER, level: Math.min(1.5, Math.max(0.55, share(usual.front))), faint: share(now.front) > 1.6 };
}

/** What asks for new dots, as one word: the size and turn, the skin, the gaps and how many dots there may be. need: more than this many have no room anyway. */
export const wishOf = (s, kind, m, need = Infinity) => { const p = pressed(m, s.dots); return JSON.stringify([s.size, s.depth, s.width, s.deep, s.turn, s.layers ?? LAYERS[kind], p.limitXY, p.limitZ, p.beam, Math.min(need, budgetFor(s.dots))]); };

/** The block for a model: the user's own, or the smallest usual one that keeps the wall margin. */
export function blockFor(extent, choice, m = MACHINE) {
  if (choice !== 'auto') return choice;
  const room = [extent[0], extent[1], extent[2] + behind(m)];
  const ok = BLOCKS.filter((b) => fits(room, b, m));
  return ok.sort((a, b) => a[0] * a[1] * a[2] - b[0] * b[1] * b[2])[0] || null;
}

/** One call for the worker: surface -> options for layDots. shift: how far to move the surface to its front, so that its depth is centred with the shells counted in. */
export function planDots(mesh, o, m = MACHINE) {
  const s = spacing(mesh, o, m);
  const block = blockFor(mesh.extent, o.block, m);
  if (!block) return { ...s, block: null };
  const w = m.wall, sheet = mesh.kind !== 'solid' && m.beam !== 'y';      // a relief that faces the viewer has its skin straight behind it
  return { ...s, block, wall: w, shift: sheet ? s.skin / 2 : 0, beam: m.beam, plane: PLANE, inward: sheet && !mesh.turned ? 'back' : 'normal', closed: mesh.kind === 'solid',
    bounds: { min: block.map((v) => -v / 2 + w), max: block.map((v) => v / 2 - w) } };
}
