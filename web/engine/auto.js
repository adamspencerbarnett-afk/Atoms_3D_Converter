// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Size, dot count and skin -> everything the vendor used to work out by hand: gaps, layers, block, margin.

/** The closest gaps that still work for each kind of laser, mm: one step closer, people report haze, burnt spots or cracks (docs/RESEARCH.md, "The closest
 *  dots that work"). They are the edge, not the middle: power, lens and glass move it, and the test crystal finds it for one machine. */
export const SAFE = {
  green: { limitXY: 0.07, limitZ: 0.14, wall: 4 },
  uv: { limitXY: 0.05, limitZ: 0.06, wall: 3 },
};
/** The limits of earlier versions: machine settings kept from then move on to the new ones. */
export const BEFORE = { green: [0.09, 0.27], uv: [0.07, 0.14] };
/** One dot, mm: how wide it is, and how long along the beam. Only for the picture on the page. Green: seen under a microscope; UV: worked out from
 *  photos of a crystal whose file is known (docs/RESEARCH.md, "Screen and print"). */
export const SPOT = { green: 0.04, uv: 0.03 };
export const LONG = { green: 0.2, uv: 0.11 };
/** The area in which a dot is white and hides what is behind it: VEIL times its width squared from the front, SIDE times as much from the side. */
export const VEIL = 2, SIDE = 1.5;
/** How white a patch with this many dots per mm2 comes out from the front, 0 to 1: ever more slowly, because dots cover each other. */
export const white = (front, { type, strength }) => 1 - Math.exp(-VEIL * SPOT[type] ** 2 * strength * front);
/** `free`: the user has turned the safe limits off. strength: how strong this laser's dots are, 1 = usual; it changes the picture on the page, never the
 *  dots. beam: along z, the crystal lies on its back (the page knows only this); along y, it stands. */
export const MACHINE = { type: 'uv', free: false, ...SAFE.uv, strength: 1, beam: 'z' };
export const STRENGTH = { least: 0.5, most: 2 };
/** The grey steps of the test crystal, left to right: the share of the dots each one has. */
export const STEPS = [0.05, 0.1, 0.2, 0.35, 0.6, 1];
const LIMITS = ['limitXY', 'limitZ', 'wall'];
export const safeFor = (m) => SAFE[m.type] ?? SAFE[MACHINE.type];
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
const BUDGET = 2000000, MOST = 4500000;                       // the most dots laid at the start, and ever
/** The skin of dots, counted in layers from the surface in. Two: one alone has too few dots for eyes and soft shades; more add light, but hardly any
 *  detail, smear it when the crystal is turned, and cost time and heat (measured: docs/RESEARCH.md, "How many layers"). */
export const LAYERS = { relief: 2, solid: 2, most: 10 };
export const budgetFor = (dots) => Math.round(BUDGET * (MOST / BUDGET) ** Math.max(0, Math.min(DOTS.most, dots) - DOTS.start));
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
const SPARE = 1.02;                                           // a hair over the limit: these gaps are the least between two dots, the usual one is a third wider
/** Shells lie a whole number of flat layers apart, mm: anything between would be rounded into the gap of its neighbour and lost. */
const stepOf = (gapZ) => Math.ceil(gapZ / PLANE - 1e-6) * PLANE;
const layerOf = (gapZ) => stepOf(gapZ) / gapZ + 1e-4;         // the same in gap units
const FILL = 0.56;                                            // dots laid per gap unit of area (tests hold it to this)

/** Dots per mm2 seen from the front that count as fully lit: two layers at the closest gap. They cover about 0.4 of what lies behind them. */
const bright = (m) => 0.39 / (SPOT[m.type] ?? SPOT.uv) ** 2;

/** How deep a skin of `layers` is, mm (0: a single sheet). The same for a lying and a standing crystal, so both look alike. */
const deepOf = (layers, gapZ) => (layers > 1 ? layers * stepOf(gapZ) : 0);
/** Room kept behind a relief for its shells, mm: for the thickest skin, so that changing it never changes the crystal. */
export const behind = (m) => (m.beam === 'z' ? deepOf(LAYERS.most, m.limitZ * SPARE) : 0);

function fits(extent, block, m) {
  return extent.every((v, i) => v <= block[i] - 2 * m.wall + 1e-6);
}

/** The surface sorted by how much it leans, mm2 in 64 steps from along the beam to square to it: enough to know its area in gap units for any gaps. */
function leaning({ position: P, index: T }, beam) {
  const bins = new Float64Array(64);
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const p = uy * vz - uz * vy, q = uz * vx - ux * vz, r = ux * vy - uy * vx, all = Math.sqrt(p * p + q * q + r * r);
    if (all) bins[Math.min(63, Math.floor((Math.abs(beam === 'y' ? q : r) / all) * 64))] += all / 2;
  }
  return bins;
}
/** Area in gap units (what decides the number of dots). On flat layers two dots keep the gap along the beam only from the next whole layer on. */
function gapArea(bins, gapXY, gapZ) {
  const flat = (gapXY / stepOf(gapZ)) ** 2;
  return bins.reduce((sum, mm2, i) => { const c = ((i + 0.5) / 64) ** 2; return sum + mm2 * Math.sqrt(c + flat * (1 - c)); }, 0) / gapXY ** 2;
}

/** How many of `shells` find room, as a share: they hinder each other a little, and stop at the depth of the skin or the middle of a thin part. */
function room({ thick, normal: N, kind, turned }, shells, skin, gapXY, gapZ, m) {
  let share = shells < 3 ? 0.92 : 0.72 + 0.4 / shells;
  if (N && shells > 1 && (kind === 'solid' || turned || m.beam === 'y')) {
    const count = N.length / 3, step = Math.max(1, Math.floor(count / 3000)), gy = m.beam === 'y' ? gapZ : gapXY, gz = m.beam === 'y' ? gapXY : gapZ, layer = layerOf(gapZ);
    let sum = 0, n = 0;
    for (let i = 0; i < count; i += step, n++) {
      const x = N[i * 3] * gapXY, y = N[i * 3 + 1] * gy, z = N[i * 3 + 2] * gz, one = (layer * Math.hypot(x * gapXY, y * gy, z * gz)) / (Math.hypot(x, y, z) || 1);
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
  const bins = leaning(mesh, m.beam);
  const plan = (m, budget, want, like) => {
    const xy = m.limitXY * SPARE, z = m.limitZ * SPARE;
    const at = (k) => Math.max(1, Math.min(want, Math.floor(LAYERS.most / k + 1e-6))), deep = (n) => (n > 1 ? n * more : 1);   // wider gaps, fewer layers in the room kept for them
    const laid = (k) => gapArea(bins, xy * k, z * k) * FILL * deep(at(k)) * room(mesh, deep(at(k)), deepOf(at(k), z * k), xy * k, z * k, m);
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
  const share = (front) => Math.pow(bright(m) / (front * (mesh.kind === 'solid' ? 2 : 1)), 0.6);
  return { ...now, front: usual.front, dense: now.expected / usual.expected, layerGap: layerOf(now.gapZ), level: Math.min(1.5, Math.max(0.55, share(usual.front))), faint: share(now.front) > 1.6 };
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
  return { ...s, block, wall: w, shift: sheet ? s.skin / 2 : 0, beam: m.beam, plane: PLANE, facing: sheet, inward: sheet && !mesh.turned ? 'back' : 'normal', closed: mesh.kind === 'solid',
    bounds: { min: block.map((v) => -v / 2 + w), max: block.map((v) => v / 2 - w) } };
}
