// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Objects in a crystal: room, size, place, turn, pulling the box, and what shows of each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE } from '../web/engine/auto.js';
import { shapeSize } from '../web/engine/shape.js';
import { shown } from '../web/engine/tone.js';
import { nearSide, reach, finish, draw } from '../web/engine/edit.js';
import { compose, roomOf, safeRoom, seat, inside, largestIn, dims, grown, pulled, freeSpot, RANGE, GONE, OTHER } from '../web/engine/scene.js';
import { tone } from './shapes.mjs';
import { BLOCK, FULL, face, round, lay, span, safe } from './scenes.mjs';

test('the room of an object holds all its dots, at any size, stretch, skin and turn, and is not much larger', () => {
  for (const [shape, set] of [[face, {}], [face, { turn: 30, layers: 8 }], [face, { turn: 90, width: 1.4 }], [face, { turn: -135, layers: 1 }], [round, { turn: 25, deep: 0.5, width: 1.5 }], [round, { size: 12, layers: 4 }]]) {
    const o = lay(shape, set), r = roomOf(shape, o.s, MACHINE), name = JSON.stringify(set);
    for (const k of [0, 1, 2]) {
      const [lo, hi] = span(o.dots, k);
      assert.ok(lo >= r.min[k] - 0.05 && hi <= r.max[k] + 0.05, `${name} axis ${k}: ${lo} to ${hi} in ${r.min[k]} to ${r.max[k]}`);
      assert.ok(r.max[k] - r.min[k] - (hi - lo) < 3.4, `${name} axis ${k}: ${hi - lo} mm in a room of ${r.max[k] - r.min[k]}`);
    }
  }
});
test('the largest size fits at its place, a little more does not', () => {
  for (const block of [BLOCK, [80, 50, 60], [50, 120, 30]]) for (const [shape, set] of [[face, {}], [face, { turn: 90 }], [face, { width: 2, depth: 0.8 }], [round, { deep: 2, turn: 45 }]]) {
    const safeIn = safeRoom(block, MACHINE), fits = (size) => { const r = roomOf(shape, { ...FULL, ...set, size }, MACHINE); return inside(r, seat(r, [30, 30, 30], safeIn), safeIn); }, most = largestIn(shape, { ...FULL, ...set }, block, MACHINE);
    assert.ok(most > 5 && fits(most - 0.1) && !fits(most + 0.3), `${block} ${JSON.stringify(set)}: ${most} mm`);
  }
  const o = lay(face, { size: largestIn(face, FULL, BLOCK, MACHINE) });
  assert.equal(compose([o], { block: BLOCK, machine: MACHINE })[0].off, 0);
  safe([o]);
});
test('a wider clear distance to the glass makes the room smaller; dots past it are never used', () => {
  const far = { ...MACHINE, wall: 9 }, o = lay(round, { size: 40 });
  assert.ok(largestIn(face, FULL, BLOCK, far) < largestIn(face, FULL, BLOCK, MACHINE) - 9);
  assert.ok(compose([o], { block: BLOCK, machine: far })[0].off > 100);
  safe([o], far);
});
test('what stands behind another object can be faded; what is in front or beside stays', () => {
  const front = lay(round, { size: 14 }, [0, 0, 14]), back = lay(face, { size: 30 }, [0, 0, -12]), items = [front, back];
  compose(items, { block: BLOCK, machine: MACHINE });
  assert.ok(!front.dots.hidden.some((v) => v & OTHER));
  const plain = shown(back.dots, tone), faded = shown(back.dots, { ...tone, over: 0.9 }), had = new Set(plain), at = (list, test) => list.filter((i) => test(Math.hypot(back.dots.xyz[i * 3], back.dots.xyz[i * 3 + 1]))).length;
  assert.ok(faded.every((i) => had.has(i)));
  assert.ok(at(faded, (r) => r < 5.5) < 0.2 * at(plain, (r) => r < 5.5), `${at(faded, (r) => r < 5.5)} of ${at(plain, (r) => r < 5.5)} behind it`);
  assert.equal(at(faded, (r) => r > 7.6), at(plain, (r) => r > 7.6));
});
test('a dot that was left out never shows, whatever the light and the hand say', () => {
  const a = lay(round), b = lay(round, { size: 18 }, [4, 0, 0]);
  compose([a, b], { block: BLOCK, machine: MACHINE });
  b.dots.edit.fill(255);
  const on = shown(b.dots, { ...tone, fill: 4 });
  assert.ok(on.length > 1000 && on.every((i) => !(b.dots.hidden[i] & GONE)));
});
test('a turned relief keeps the light of its own front, a full figure gets the light of the crystal\'s front', () => {
  const lit = (o) => shown(o.dots, { ...tone, sculpt: 1 }).length / o.dots.count, a = lay(face), b = lay(face, { turn: 180 });
  assert.ok(Math.abs(lit(b) / lit(a) - 1) < 0.05, `${lit(a)} and ${lit(b)}`);
  const N = lay(round, { turn: 90 }).dots.normal;
  for (let i = 2; i < N.length; i += 3) assert.ok(N[i] >= 0);
});
test('a stroke turns, moves and grows with its object', () => {
  const view = (at) => ({ eye: [0 - at[0], 0 - at[1], 200 - at[2]], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1] });
  const a = lay(round, { size: 20 }), raw = nearSide(a.dots, view(a.at), 0.4, false);      // erased on its front, a little to the right
  const hole = finish({ id: 1, mode: 'erase', amount: 1, view: view(a.at), r: 2 / 190, near: reach(raw), slack: 2, frame: a.frame }, Float32Array.of(5 / 190, 0));
  for (const [turn, size, to] of [[0, 20, [5, 0, 8.6]], [90, 20, [8.6, 0, -5]], [180, 30, [-7.5, 0, -13]], [-90, 20, [-8.6, 0, 5]]]) {
    const b = lay(round, { size, turn }), was = shown(b.dots, tone), n = draw(b.dots, hole, b.frame).picks.length, now = new Set(shown(b.dots, tone)), gone = was.filter((i) => !now.has(i));
    assert.ok(n > 200 && gone.length > 30);
    const mid = [0, 1, 2].map((k) => gone.reduce((s, i) => s + b.dots.xyz[i * 3 + k], 0) / gone.length);
    assert.ok(Math.hypot(...mid.map((v, k) => v - to[k])) < 1, `turned ${turn}: ${mid.map((v) => v.toFixed(1))}, expected ${to}`);
  }
});
test('width, height and depth of a shape are the room of the unturned object', () => {
  const s = { ...FULL, width: 1.3, deep: 0.7 }, r = roomOf(round, s, MACHINE), want = shapeSize(round, s);
  for (const k of [0, 1, 2]) assert.ok(Math.abs(r.max[k] - r.min[k] - want[k]) < 0.05);
});
test('pulling an edge changes one measure and leaves the opposite side where it is; a corner keeps the proportions', () => {
  const s = safeRoom(BLOCK, MACHINE), edge = (o, at, k, side) => { const [w, h, d] = dims(o.shape, o.s), [c, i] = [Math.cos((o.s.turn * Math.PI) / 180), Math.sin((o.s.turn * Math.PI) / 180)], p = [side[0] * w / 2, side[1] * h / 2, side[2] * d / 2]; return [at[0] + p[0] * c + p[2] * i, at[1] + p[1], at[2] + p[2] * c - p[0] * i]; };
  for (const shape of [face, round]) for (const turn of [0, 35, 90]) for (const [axis, pin] of [[0, [-1, 0, 0]], [0, [1, 0, 0]], [1, [0, -1, 0]], [2, [0, 0, 1]], [null, [-1, 1, 0]]]) for (const k of [0.8, 1.25]) {
    const o = { shape, s: { ...FULL, size: 14, turn } }, was = dims(shape, o.s), r = pulled(shape, o.s, [1, -2, 1.2], axis, k, pin, s, MACHINE), now = dims(shape, r.s), name = `${shape.kind} ${turn} ${axis} ${k}`;
    assert.equal(r.held, false, name);
    for (const e of [0, 1, 2]) assert.ok(Math.abs(now[e] / was[e] - (axis === null || axis === e ? k : 1)) < 1e-6, `${name}: ${now} from ${was}`);
    const a = edge(o, [1, -2, 1.2], 0, pin), b = edge({ shape, s: r.s }, r.at, 0, pin);
    for (const e of [0, 1, 2]) assert.ok(Math.abs(a[e] - b[e]) < 0.05, `${name}: ${a} -> ${b}`);
  }
});
test('pulled too far, an object stops at the clear distance to the glass or at the end of its setting', () => {
  const s = safeRoom(BLOCK, MACHINE);
  for (const [axis, pin] of [[0, [-1, 0, 0]], [1, [0, 1, 0]], [null, [-1, -1, 0]], [null, [1, 1, 0]]]) {
    const r = pulled(round, { ...FULL, size: 26 }, [0, 0, 0], axis, 5, pin, s, MACHINE), room = roomOf(round, r.s, MACHINE), k = pin[0] ? 0 : 1, side = pin[k] < 0 ? r.at[k] + room.max[k] : -(r.at[k] + room.min[k]);
    assert.ok(r.held && inside(room, r.at, s) && Math.abs(side - (BLOCK[0] / 2 - MACHINE.wall)) < 0.1, `${axis} ${pin}: ${side}`);
  }
  assert.equal(pulled(round, FULL, [0, 0, 0], 0, 0.1, [-1, 0, 0], s, MACHINE).s.width, RANGE.width[0]);
  assert.equal(pulled(round, FULL, [0, 0, 0], null, 0.01, [-1, -1, 0], s, MACHINE).s.size, RANGE.size);
  const low = grown(face, FULL, 1, 0.01);
  assert.ok(low.width <= RANGE.width[1] + 1e-9 && low.depth <= RANGE.depth[1] + 1e-9 && low.size >= RANGE.size);
});
test('a new object finds a free place: beside, in front, and on the same floor', () => {
  const s = safeRoom(BLOCK, MACHINE), room = (shape, set) => roomOf(shape, { ...FULL, ...set }, MACHINE), put = (r, at) => ({ min: r.min.map((v, k) => v + at[k]), max: r.max.map((v, k) => v + at[k]) });
  const first = put(room(face, { size: 40 }), [0, 0, 0]), next = room(face, { size: 20 }), at = freeSpot(next, [first], s), two = put(next, at), third = freeSpot(next, [first, two], s);
  assert.ok(at[0] > 5 && at[2] > 5 && inside(next, at, s) && Math.abs(two.min[1] - first.min[1]) < 0.05, String(at));
  assert.ok(two.min[2] > first.max[2] - 0.1, 'in front of the first');
  assert.ok(third[0] < -5 && third[2] > 5, String(third));
});
