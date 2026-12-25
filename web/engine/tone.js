// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Light. In crystal the only way to be brighter is to have more dots, so dot count, light, contrast and definition become the share
// of the laid dots that shows at each spot. A dot shows when its rank is below that share: light can only take dots away.
// The same formula twice, side by side: `density` for counting and files, `GLSL` for the live picture. Keep them equal.

export const FLOOR = 0.045;                                   // dark hair and shadows keep a faint trace of their shape

const MARK = 0.4;                                             // light a full mark adds at strength 1
const SOFT = 0.62;                                            // from here on light grows ever more slowly: bright skin keeps its shading instead of turning into one white patch

/**
 * s: { brightness -1..1 (evens out dark and light pictures), contrast -2..5, sculpt 0..2 (0 = the picture's own light, 1 = the lamp, 2 = a
 *      harder lamp), light [x, y],
 *      fill: the Dot count control: 1 = the start, less = fewer dots everywhere, more = up to nearly all of the set, brightest parts first;
 *      texture, folds, sharp 0..2: how much of marks.js goes into the light, detail 0..2: all three at once; dark, bright -1..1: more or fewer dots in
 *      dark and in bright parts;
 *      level: how full the dots must be here to look as bright as at the reference size (auto.js): over 1 more of them
 *      show; under 1 there are dots to spare, so the middle tones thin out and only highlights use them all; limb 0..1: how much
 *      steep walls are thinned, for shapes seen from all sides (edge-on, their dots pile up into a bright outline);
 *      rear, over 0..1: how much is thinned of what other parts of the object (rear) or other objects (over) hide from the front }
 */
export function toneUniforms(s) {
  let [x, y] = s.light;
  const r = Math.hypot(x, y);
  if (r > 0.98) { x *= 0.98 / r; y *= 0.98 / r; }
  return { lamp: [x, y, Math.sqrt(1 - x * x - y * y)], sculpt: s.sculpt, gain: s.contrast >= 0 ? 1 + 1.6 * s.contrast : s.contrast >= -1 ? 1 + 0.75 * s.contrast : 0.25 * Math.pow(0.4, -1 - s.contrast), lift: 0.45 * s.brightness,
    dark: 0.35 * (s.dark ?? 0), high: 0.35 * (s.bright ?? 0), cloth: MARK * (s.texture ?? 0) * (s.detail ?? 1), folds: MARK * (s.folds ?? 0) * (s.detail ?? 1), fine: MARK * (s.sharp ?? 0) * (s.detail ?? 1), fill: s.fill ?? 1,
    level: Math.max(1, s.level ?? 1), curve: 1.5 / Math.pow(Math.min(1, s.level ?? 1), 1.1), limb: s.limb ?? 0, rear: s.rear ?? 0, over: s.over ?? 0 };
}

/** hid: the dot's state (scene.js): 1 hidden by its own object, 2 by another one, 3 by both. */
export function density(lum, nx, ny, nz, u, hid = 0, texture = 0, folds = 0, fine = 0) {
  const d = Math.max(0, (nx * u.lamp[0] + ny * u.lamp[1] + nz * u.lamp[2]) * 0.6 + 0.4);
  const mix = Math.min(1, u.sculpt), hard = Math.max(0, u.sculpt - 1), soft = 0.12 + 0.98 * d * d;
  const shade = Math.max(0, soft + hard * (soft - 0.8));      // past 1 the lit side gets brighter and the shadows deeper
  let t = Math.max(0, lum * (1 - mix + mix * shade) + mix * mix * (0.8 - lum) * shade * 0.6);
  t += u.dark * Math.max(0, 1 - t) ** 2 + u.high * Math.min(1, t) ** 2 + u.cloth * texture + u.folds * folds + u.fine * fine;       // `dark` fades out towards the light parts, `high` towards the dark ones
  t = Math.max(0, (t - 0.42) * u.gain + 0.42 + u.lift);
  if (t > SOFT) t = 1 - (1 - SOFT) * Math.exp((SOFT - t) / (1 - SOFT));
  const share = Math.min(1, (FLOOR + (1 - FLOOR) * Math.pow(t, u.curve)) * u.level);
  return (u.fill < 1 ? share * u.fill : 1 - Math.pow(1 - share, u.fill)) * (1 - u.limb * (1 - Math.abs(nz))) * (1 - Math.max(hid & 1 ? u.rear : 0, hid & 2 ? u.over : 0));
}

export const GLSL = /* glsl */ `
  uniform vec3 lamp; uniform float sculpt, gain, lift, dark, high, cloth, folds, fine, fill, level, curve, limb, rear, over;
  float density(float lum, vec3 n, float hid, vec3 mark) {
    float d = max(0.0, dot(n, lamp) * 0.6 + 0.4);
    float mx = min(1.0, sculpt), hard = max(0.0, sculpt - 1.0), soft = 0.12 + 0.98 * d * d;
    float shade = max(0.0, soft + hard * (soft - 0.8));
    float t = max(0.0, lum * (1.0 - mx + mx * shade) + mx * mx * (0.8 - lum) * shade * 0.6);
    t += dark * max(0.0, 1.0 - t) * max(0.0, 1.0 - t) + high * min(1.0, t) * min(1.0, t) + dot(vec3(cloth, folds, fine), mark);
    t = max(0.0, (t - 0.42) * gain + 0.42 + lift);
    if (t > ${SOFT}) t = 1.0 - ${1 - SOFT} * exp((${SOFT} - t) / ${1 - SOFT});
    float share = min(1.0, (${FLOOR} + ${1 - FLOOR} * pow(t, curve)) * level);
    return (fill < 1.0 ? share * fill : 1.0 - pow(1.0 - share, fill)) * (1.0 - limb * (1.0 - abs(n.z))) * (1.0 - max(rear * mod(hid, 2.0), over * mod(floor(hid * 0.5), 2.0)));
  }
  bool shows(float rank, float share, vec2 edit, float hid) { return hid < 3.5 && rank < edit.x * share + edit.y * min(1.0, fill); }`;

/** A full 3D shape is looked at from all round: its back takes the lamp as its front does, without a seam at the sides. */
export function bothSides(dots) {
  for (let i = 2; i < dots.normal.length; i += 3) dots.normal[i] = Math.abs(dots.normal[i]);
  return dots;
}

/** Which dots other parts of a full 3D shape hide from the front: 1 where every spot around has something at least `slack` mm nearer. */
export function hiddenDots({ count, xyz }, cell, slack) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < count * 3; i += 3) { x0 = Math.min(x0, xyz[i]); x1 = Math.max(x1, xyz[i]); y0 = Math.min(y0, xyz[i + 1]); y1 = Math.max(y1, xyz[i + 1]); }
  const out = new Uint8Array(count);
  if (!count) return out;
  const w = Math.floor((x1 - x0) / cell) + 3, h = Math.floor((y1 - y0) / cell) + 3, top = new Float32Array(w * h).fill(-Infinity), near = new Float32Array(w * h).fill(-Infinity);
  const at = (i) => (Math.floor((xyz[i * 3 + 1] - y0) / cell) + 1) * w + Math.floor((xyz[i * 3] - x0) / cell) + 1;
  for (let i = 0; i < count; i++) { const k = at(i); if (xyz[i * 3 + 2] > top[k]) top[k] = xyz[i * 3 + 2]; }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {   // the farthest of the nine cells: a steep wall never hides itself
    let m = Infinity;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) m = Math.min(m, top[(y + b) * w + x + a]);
    near[y * w + x] = m;
  }
  for (let i = 0; i < count; i++) out[i] = near[at(i)] > xyz[i * 3 + 2] + slack ? 1 : 0;
  return out;
}

/** The dots that show: indices into the laid set. `hidden`: the state of each (scene.js). `edit`: what was changed by hand (edit.js); GLSL has the same rule in `shows`. */
export function shown(dots, s) {
  const u = toneUniforms(s), out = new Uint32Array(dots.count), { lum, normal: N, rank, hidden, mark: K, edit: E } = dots, full = Math.min(1, u.fill);
  let n = 0;
  for (let i = 0; i < dots.count; i++) {
    if (hidden && hidden[i] > 3) continue;                    // not there: another object's dots are too near
    const share = density(lum[i], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], u, hidden ? hidden[i] : 0, K ? K[i * 3] / 127 : 0, K ? K[i * 3 + 1] / 127 : 0, K ? K[i * 3 + 2] / 127 : 0);
    if (rank[i] < (E ? (E[i * 2] * share + E[i * 2 + 1] * full) / 255 : share)) out[n++] = i;
  }
  return out.slice(0, n);
}
