// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Several objects in one crystal. Each object is laid by itself, around its own middle, so moving it needs no new dots: only its place changes.
// Then the sets are put together here: a dot that would come too close to one of another object is left out, and what stands behind another object
// is marked, so that it can be faded. Pure module.
//
// An object's place `at` is its middle, mm from the middle of the block; its `turn` goes round the upright axis, in degrees, to the right from above.
import { shapeSize, placeShape, turned, turner } from './shape.js';
import { planDots, behind, wishOf, PLANE } from './auto.js';
import { hiddenDots, bothSides } from './tone.js';
import { untouched } from './edit.js';

/** What `state` says about a dot: hidden from the front by its own object, by another object; GONE: not there at all. */
export const OWN = 1, OTHER = 2, GONE = 4;

/** The part of the block that dots may use: all but the clear distance to the glass. */
export const safeRoom = (block, { wall }) => ({ min: block.map((v) => wall - v / 2), max: block.map((v) => v / 2 - wall) });

/** The room an object takes around its middle. s: { size, depth: share of size, width, deep, turn }; shape.foot: its outline from above (shape.js). A relief gets its thickest skin with it, so a change of skin never moves it. */
export function roomOf(shape, s, m) {
  const solid = shape.kind === 'solid', [w, h] = shapeSize(shape, { ...s, depth: 0 }), k = solid ? s.size / Math.max(shape.extent[0], shape.extent[1]) : s.size;
  const kx = k * (s.width ?? 1), kz = solid ? k * (s.deep ?? 1) : s.size * s.depth, [c, i] = turner(s.turn), spare = solid ? 0 : behind(m) / 2, F = shape.foot;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  if (F) for (let e = 0; e < F.length; e += 2) {
    const x = F[e] * kx * c + F[e + 1] * kz * i, z = F[e + 1] * kz * c - F[e] * kx * i;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  } else { x0 = -w / 2; x1 = w / 2; z0 = -kz / 2; z1 = kz / 2; }
  const sx = Math.abs(i) * spare, sz = Math.abs(c) * spare;
  return { min: [x0 - sx, -h / 2, z0 - sz], max: [x1 + sx, h / 2, z1 + sz] };
}

/** Does it lie in the safe part? */
export const inside = (room, at, safe) => at.every((v, k) => v + room.min[k] >= safe.min[k] - 1e-6 && v + room.max[k] <= safe.max[k] + 1e-6);

/** The place nearest to `at` where the object lies in the safe part. In whole steps of the machine's layers: its dots stay on them wherever it goes. */
export function seat(room, at, safe) {
  return at.map((v, k) => {
    const lo = safe.min[k] - room.min[k], hi = safe.max[k] - room.max[k];
    if (lo > hi) return Math.round((lo + hi) / 2 / PLANE) * PLANE;
    const n = Math.min(Math.floor(hi / PLANE + 1e-6), Math.max(Math.ceil(lo / PLANE - 1e-6), Math.round(v / PLANE)));
    return n * PLANE || 0;
  });
}

/** The largest size (mm, to a tenth) the object can have in the block, wherever it stands. */
export function largestIn(shape, s, block, m) {
  const safe = safeRoom(block, m), none = roomOf(shape, { ...s, size: 1e-6 }, m), one = roomOf(shape, { ...s, size: 100 }, m);
  let best = Infinity;
  for (let k = 0; k < 3; k++) { const spare = none.max[k] - none.min[k]; best = Math.min(best, (100 * (safe.max[k] - safe.min[k] - spare)) / Math.max(1e-6, one.max[k] - one.min[k] - spare)); }
  return Math.max(0, Math.floor(best * 10 + 1e-6) / 10);
}

/** How far each setting of an object goes. size: the least, mm; depth: share of the size, relief only; deep: full 3D only; both and width: 1 or the picture's own is true. */
export const RANGE = { size: 8, width: [0.5, 2], deep: [0.5, 2], depth: [0.08, 0.8] };
const within = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
/** Width, height and depth of an object before it is turned, mm. */
export const dims = (shape, s) => shapeSize(shape, { ...s, depth: s.depth * s.size });
/** The settings that make an object k times as wide (axis 0), high (1), deep (2) or large (null), as far as they go. */
export function grown(shape, s, axis, k) {
  const z = shape.kind === 'solid' ? 'deep' : 'depth';
  if (axis === null) return { ...s, size: Math.max(RANGE.size, s.size * k) };
  if (axis === 0) return { ...s, width: within(s.width * k, RANGE.width) };
  if (axis === 2) return { ...s, [z]: within(s[z] * k, RANGE[z]) };
  k = within(k, [Math.max(s.width / RANGE.width[1], s[z] / RANGE[z][1], RANGE.size / s.size), Math.min(s.width / RANGE.width[0], s[z] / RANGE[z][0])]);
  return { ...s, size: s.size * k, width: s.width / k, [z]: s[z] / k };      // all of it grows; width and depth are taken back
}
/**
 * An edge or a corner is pulled. axis, k: as for `grown`; pin: what stays where it is, [x, y, z] from -1 to 1 of the object's half width, height and depth, 0: not held.
 * -> { s, at, held }: as far as the safe part lets it; held: the wall stopped it
 */
export function pulled(shape, s, at, axis, k, pin, safe, m) {
  const [c, i] = turner(s.turn), was = dims(shape, s), to = (k) => {
    const n = grown(shape, s, axis, k), [x, y, z] = dims(shape, n).map((v, e) => (-pin[e] * (v - was[e])) / 2), want = [at[0] + x * c + z * i, at[1] + y, at[2] + z * c - x * i];
    const room = roomOf(shape, n, m), put = seat(room, want, safe), [a, b, d] = put.map((v, e) => v - want[e]), slid = [a * c - d * i, b, a * i + d * c];
    return { s: n, at: put, ok: inside(room, put, safe) && slid.every((v, e) => !pin[e] || Math.abs(v) < PLANE) };
  };
  const all = to(k);
  if (all.ok) return { ...all, held: false };
  let lo = 1, hi = k, best = { s, at };
  for (let n = 0; n < 14; n++) { const mid = (lo + hi) / 2, now = to(mid); if (now.ok) { best = now; lo = mid; } else hi = mid; }
  return { s: best.s, at: best.at, held: true };
}
/** A place for one more object: where it covers least of the others' room, in front and to the right if there is a choice, standing as deep as they do. others: rooms already in the block, { min, max } */
export function freeSpot(room, others, safe) {
  const floor = Math.min(...others.map((o) => o.min[1])), wide = [0, 1, 2].map((k) => [safe.min[k] - room.min[k], safe.max[k] - room.max[k]]);
  let best = null, least = Infinity;
  for (const y of [null, 1]) for (const z of [1, 0, 0.5]) for (const x of [1, 0, 0.5]) {
    const at = seat(room, [wide[0][0] + x * (wide[0][1] - wide[0][0]), y === null ? floor - room.min[1] : wide[1][1], wide[2][0] + z * (wide[2][1] - wide[2][0])], safe);
    const shared = others.reduce((sum, o) => sum + [0, 1, 2].reduce((v, k) => v * Math.max(0, Math.min(o.max[k], at[k] + room.max[k]) - Math.max(o.min[k], at[k] + room.min[k])), 1), 0);
    if (shared < least - 1) { least = shared; best = at; }
  }
  return best;
}

/** An object's surface at its real size, facing its way. gap: how fine it need be. */
export function surfaceOf(shape, { size, depth, width, deep, turn }, gap) { const mesh = turned(placeShape(shape, { size, depth: depth * size, width, deep, gap }), turn); mesh.kind = shape.kind; return mesh; }
/** -> what to lay dots on, around the object's middle: { mesh, plan: its gaps and skin, want: the options for layDots }. The walls are looked after where the objects come together. */
export function ready(mesh, s, block, machine) {
  const plan = planDots(mesh, { ...s, block }, machine), want = { ...plan, bounds: undefined, seed: 7 };
  if (!plan.shift) return { mesh, plan, want };
  const [c, i] = turner(s.turn), position = mesh.position.slice();
  for (let e = 0; e < position.length; e += 3) { position[e] += plan.shift * i; position[e + 2] += plan.shift * c; }
  return { mesh: { ...mesh, position }, plan, want };
}
/** The laid dots, ready to be lit, drawn on and put together with others. */
export function settle(dots, mesh, plan, s, machine) {
  const { normal: N, lum: L } = dots, [c, i] = turner(s.turn);
  let own = null;
  if (mesh.kind === 'solid') own = hiddenDots(bothSides(dots), 4 * plan.gapXY, 1 + plan.skin);
  else if (s.turn) for (let e = 0; e < N.length; e += 3) { const x = N[e], z = N[e + 2]; N[e] = x * c - z * i; N[e + 2] = z * c + x * i; }      // a relief keeps the light of its own front
  // the page gets light values as whole numbers: round them here, so the file picks exactly the dots the page shows
  for (let e = 0; e < N.length; e++) N[e] = Math.round(N[e] * 127) / 127;
  for (let e = 0; e < L.length; e++) L[e] = Math.round(L[e] * 255) / 255;
  dots.edit = untouched(dots.count);
  return { plan, dots, own, frame: { extent: mesh.extent, shift: plan.shift, turn: s.turn }, done: [], wish: wishOf(s, mesh.kind, machine, plan.need) };
}

/** Dots of one object where they are in the block. pick: which (all that are there, if not given). */
export function placed({ dots: { count, xyz, hidden }, at }, beam, pick) {
  const list = pick ?? Uint32Array.from({ length: count }, (_, i) => i).filter((i) => !(hidden?.[i] & GONE)), out = new Float32Array(list.length * 3), axis = beam === 'y' ? 1 : 2;
  for (let n = 0; n < list.length; n++) for (let k = 0; k < 3; k++) { const v = xyz[list[n] * 3 + k] + at[k]; out[n * 3 + k] = k === axis ? Math.round(v / PLANE) * PLANE : v; }
  return out;
}

/** The box around an object's dots in the block. */
function boxOf({ dots: { count, xyz }, at }) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count * 3; i += 3) for (let k = 0; k < 3; k++) { const v = xyz[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  return { min: min.map((v, k) => v + at[k]), max: max.map((v, k) => v + at[k]) };
}

/** Takes out of `b` every dot that lies in the cylinder of a dot of `a`. -> how many */
function clear(a, b, beam) {
  const gapXY = Math.max(a.gapXY, b.gapXY) * 1.0005, gapZ = Math.max(a.gapZ, b.gapZ) * 1.0005, up = beam === 'y', gap = [gapXY, up ? gapZ : gapXY, up ? gapXY : gapZ];
  const lo = a.box.min.map((v, k) => Math.max(v, b.box.min[k]) - gap[k]), hi = a.box.max.map((v, k) => Math.min(v, b.box.max[k]) + gap[k]);
  if (lo.some((v, k) => v > hi[k])) return 0;                 // they do not even come near each other
  const s = gap.map((v) => 1 / v), mine = (o) => {            // the dots in the shared part, in gaps
    const { dots: { count, xyz, hidden }, at } = o, list = [], P = [];
    for (let i = 0; i < count; i++) {
      if (hidden[i] & GONE) continue;
      const x = xyz[i * 3] + at[0], y = xyz[i * 3 + 1] + at[1], z = xyz[i * 3 + 2] + at[2];
      if (x >= lo[0] && x <= hi[0] && y >= lo[1] && y <= hi[1] && z >= lo[2] && z <= hi[2]) { list.push(i); P.push(x * s[0], y * s[1], z * s[2]); }
    }
    return { list, P };
  };
  const A = mine(a), n = A.list.length;
  if (!n) return 0;
  const B = mine(b);
  let bits = 10;
  while ((1 << bits) < n * 2 && bits < 22) bits++;
  const mask = (1 << bits) - 1, key = (i, j, k) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & mask, start = new Uint32Array(mask + 2), cell = new Uint32Array(n), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) start[(cell[i] = key(Math.floor(A.P[i * 3]), Math.floor(A.P[i * 3 + 1]), Math.floor(A.P[i * 3 + 2]))) + 1]++;
  for (let c = 0; c <= mask; c++) start[c + 1] += start[c];
  const fill = start.slice();
  for (let i = 0; i < n; i++) order[fill[cell[i]]++] = i;
  let out = 0;
  next: for (let q = 0; q < B.list.length; q++) {
    const x = B.P[q * 3], y = B.P[q * 3 + 1], z = B.P[q * 3 + 2], ci = Math.floor(x), cj = Math.floor(y), ck = Math.floor(z);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) {
      const c = key(i, j, k);
      for (let e = start[c]; e < start[c + 1]; e++) {
        const o = order[e] * 3, dx = A.P[o] - x, dy = A.P[o + 1] - y, dz = A.P[o + 2] - z;
        if (up ? dx * dx + dz * dz < 1 && dy < 1 && dy > -1 : dx * dx + dy * dy < 1 && dz < 1 && dz > -1) { b.dots.hidden[B.list[q]] |= GONE; out++; continue next; }
      }
    }
  }
  return out;
}

/**
 * Puts the objects of a crystal together. items: [{ dots: { count, xyz: around the object's middle }, own: Uint8Array, hidden by itself (or null), at, gapXY, gapZ, skin }], first come, first kept.
 * Fills `dots.hidden` of each with what the dot's `state` is. -> for each { out: dots left out because another object's are too near, off: dots outside the safe part }
 */
export function compose(items, { block, machine }) {
  const safe = safeRoom(block, machine), found = items.map((o) => {
    const { dots, own, at } = o, { count, xyz } = dots, state = dots.hidden = new Uint8Array(count);
    if (own) state.set(own);
    let off = 0;
    for (let i = 0, e = 0; i < count; i++, e += 3) for (let k = 0; k < 3; k++) { const v = xyz[e + k] + at[k]; if (!(v >= safe.min[k] - 1e-4 && v <= safe.max[k] + 1e-4)) { state[i] |= GONE; off++; break; } }
    o.box = boxOf(o);
    return { out: 0, off };
  });
  for (let b = 1; b < items.length; b++) for (let a = 0; a < b; a++) found[b].out += clear(items[a], items[b], machine.beam);
  if (items.length > 1) shade(items, block);
  return found;
}

/** Marks what another object hides from the front: where every spot around has something of another object nearer to the viewer. */
function shade(items, block) {
  const cell = Math.max(0.4, 4 * Math.max(...items.map((o) => o.gapXY))), w = Math.ceil(block[0] / cell) + 3, h = Math.ceil(block[1] / cell) + 3;
  const at = (x, y) => (Math.floor((y + block[1] / 2) / cell) + 1) * w + Math.floor((x + block[0] / 2) / cell) + 1;
  const near = items.map(({ dots: { count, xyz, hidden }, at: [ax, ay, az] }) => {
    const top = new Float32Array(w * h).fill(-Infinity), out = new Float32Array(w * h).fill(-Infinity);
    for (let i = 0, e = 0; i < count; i++, e += 3) { if (hidden[i] & GONE) continue; const k = at(xyz[e] + ax, xyz[e + 1] + ay), z = xyz[e + 2] + az; if (z > top[k]) top[k] = z; }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      let m = Infinity;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) m = Math.min(m, top[(y + b) * w + x + a]);
      out[y * w + x] = m;
    }
    return out;
  });
  items.forEach(({ dots: { count, xyz, hidden }, at: [ax, ay, az], skin }, me) => {
    const front = new Float32Array(w * h).fill(-Infinity);
    near.forEach((v, n) => { if (n !== me) for (let k = 0; k < v.length; k++) if (v[k] > front[k]) front[k] = v[k]; });
    for (let i = 0, e = 0; i < count; i++, e += 3) if (front[at(xyz[e] + ax, xyz[e + 1] + ay)] > xyz[e + 2] + az + 0.5 + skin) hidden[i] |= OTHER;
  });
}
