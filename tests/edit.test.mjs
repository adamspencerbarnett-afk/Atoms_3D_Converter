// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Erase and Add dots: they change only what they touch, keep every gap, follow the skin setting and can be taken back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE } from '../web/engine/auto.js';
import { checkDots } from '../web/engine/dots.js';
import { shown } from '../web/engine/tone.js';
import { nearSide, reach, finish, touched, draw, undo, untouched, distanceAt } from '../web/engine/edit.js';
import { bump, ball, make, limits, tone } from './shapes.mjs';

const front = (far = 200) => ({ eye: [0, 0, far], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1] });
const side = (far = 200) => ({ eye: [far, 0, 0], right: [0, 0, -1], up: [0, 1, 0], fwd: [-1, 0, 0] });
function scene(shape, set, machine = MACHINE) {
  const s = make(shape, set, machine);
  s.dots.edit = untouched(s.dots.count);
  s.now = { extent: s.mesh.extent, shift: s.plan.shift };
  return s;
}
let ids = 0;
/** A stroke along [x, y, ...] mm at the figure's middle distance, `mm` wide. */
function stroke({ dots, plan, now }, mode, amount, points, mm, view = front()) {
  const far = Math.hypot(...view.eye), raw = nearSide(dots, view, Math.max(0.4, 4 * plan.gapXY), mode === 'add');
  return finish({ id: ++ids, mode, amount, view, r: mm / 2 / far, near: reach(raw), slack: 1 + plan.skin, frame: now }, Float32Array.from(points, (v) => v / far));
}
const within = (dots, picks, x, y, r) => picks.filter((i) => Math.hypot(dots.xyz[i * 3] - x, dots.xyz[i * 3 + 1] - y) < r).length;
const on = (s) => shown(s.dots, tone);
const apply = (s, one) => draw(s.dots, one, s.now);
const safe = (s, m = MACHINE) => { const c = checkDots(s.dots.xyz, { ...limits(m), block: s.plan.block }); assert.equal(c.tooClose, 0); assert.equal(c.broken, 0); assert.ok(c.wall >= m.wall - 1e-3); };

test('erase all empties the circle and nothing else; undo brings every dot back', () => {
  const s = scene(bump(), { size: 30 }), before = on(s), was = apply(s, stroke(s, 'erase', 1, [0, 0], 6)), after = on(s);
  assert.ok(within(s.dots, before, 0, 0, 2.7) > 500);
  assert.equal(within(s.dots, after, 0, 0, 2.7), 0);
  const kept = new Set(after);
  assert.ok(before.every((i) => kept.has(i) || Math.hypot(s.dots.xyz[i * 3], s.dots.xyz[i * 3 + 1]) < 3.4));
  undo(s.dots, was);
  assert.deepEqual(on(s), before);
});

test('the share: that part of the dots goes, that part of the free places fills up, never past what is laid', () => {
  for (const share of [0.1, 0.35, 0.5, 0.8]) {
    const s = scene(bump(), { size: 30 }), n = () => within(s.dots, on(s), 5, 0, 2.5), start = n(), all = within(s.dots, [...Array(s.dots.count).keys()], 5, 0, 2.5);
    apply(s, stroke(s, 'erase', share, [5, 0], 6));
    assert.ok(Math.abs(n() / start - (1 - share)) < 0.06, `${share}: ${n()} of ${start}`);
    apply(s, stroke(s, 'erase', 1, [5, 0], 6));
    assert.equal(n(), 0);
    apply(s, stroke(s, 'add', share, [5, 0], 6));
    assert.ok(Math.abs(n() / all - share) < 0.06, `${share}: ${n()} of ${all}`);
    apply(s, stroke(s, 'add', 1, [5, 0], 6));
    assert.equal(n(), all);
    safe(s);
  }
});

test('strokes of the smallest share get to empty and to full as well', () => {
  const s = scene(bump(), { size: 24 }), n = () => within(s.dots, on(s), 5, 0, 2), all = within(s.dots, [...Array(s.dots.count).keys()], 5, 0, 2);
  for (const [mode, goal] of [['erase', 0], ['add', all]]) {
    let last = n();
    for (let k = 0; k < 120; k++) { apply(s, stroke(s, mode, 0.05, [5, 0], 6)); assert.ok(mode === 'add' ? n() >= last : n() <= last); last = n(); }
    assert.equal(last, goal);
  }
});

test('beside the model nothing can be drawn', () => {
  for (const [shape, x] of [[bump(), 14], [ball(), 17]]) {
    const s = scene(shape, { size: 24 }), n = s.dots.count, before = on(s);
    for (const mode of ['add', 'erase']) assert.equal(apply(s, stroke(s, mode, 1, [x, 12, x + 6, 0], 4)).picks.length, 0);
    assert.equal(s.dots.count, n);
    assert.deepEqual(on(s), before);
  }
});

test('added dots are in the layers of the skin: with one layer only on the surface', () => {
  for (const [shape, layers] of [[bump(), 1], [bump(), 3], [ball(), 1], [ball(), 2]]) {
    const s = scene(shape, { size: 24, layers }), before = new Set(on(s));
    apply(s, stroke(s, 'add', 1, [0, 0, 4, 2], 6));
    const made = on(s).filter((i) => !before.has(i)), inner = made.filter((i) => s.dots.inner[i]).length;
    assert.ok(made.length > 100, `${made.length} new dots`);
    if (layers === 1) assert.equal(inner, 0); else assert.ok(inner > 0.3 * made.length);
    safe(s);
  }
});

test('a full figure: only the side in front of the brush is touched, from any side', () => {
  for (const [view, at] of [[front(), 2], [side(), 0]]) {
    const s = scene(ball(), { size: 30 }), before = on(s), left = new Set((apply(s, stroke(s, 'erase', 1, [0, 0], 8, view)), on(s)));
    const gone = before.filter((i) => !left.has(i));
    assert.ok(gone.length > 300);
    assert.ok(gone.every((i) => s.dots.xyz[i * 3 + at] > 8), 'the far side stays');
    apply(s, stroke(s, 'erase', 1, [0, 0], 8, view));         // the near side is gone: a second stroke reaches what is seen through the hole
    const deep = new Set(on(s));
    assert.ok(before.some((i) => left.has(i) && !deep.has(i) && s.dots.xyz[i * 3 + at] < -8));
    apply(s, stroke(s, 'add', 1, [0, 0], 8, view));           // Add dots brings back the near side, not the far one
    const back = on(s);
    assert.ok(back.some((i) => gone.includes(i)) && !back.some((i) => left.has(i) && !deep.has(i)));
  }
});

test('strokes hold after a change of size, width and skin: the same place of the figure', () => {
  const a = scene(bump(), { size: 24 }), hole = stroke(a, 'erase', 1, [4, 3], 5), patch = stroke(a, 'add', 1, [-5, -4], 4);
  for (const set of [{ size: 48 }, { size: 24, width: 1.5 }, { size: 24, layers: 1 }]) {
    const b = scene(bump(), set), k = b.now.extent.map((v, i) => v / a.now.extent[i]);
    apply(b, hole);
    const n = on(b).length;
    apply(b, patch);
    const lit = on(b), ring = (r0, r1, x = 4, y = 3, all = lit) => all.filter((i) => { const d = Math.hypot(b.dots.xyz[i * 3] / k[0] - x, b.dots.xyz[i * 3 + 1] / k[1] - y); return d >= r0 && d < r1; }).length;
    assert.equal(ring(0, 2), 0, JSON.stringify(set));
    assert.ok(ring(3, 5) > 300 && lit.length > n);
    assert.equal(ring(0, 1.7, -5, -4), ring(0, 1.7, -5, -4, [...Array(b.dots.count).keys()]), 'all that is laid shows');
    safe(b);
  }
});

test('a slice: only what the cut shows', () => {
  const s = scene(ball(), { size: 30 }), d = 200, one = { id: 0, mode: 'erase', amount: 1, view: front(), r: 4 / d, slab: [d - 0.45, d + 0.45], frame: s.now }, picks = touched(one, Float32Array.of(14.8 / d, 0), s.dots, s.now);
  assert.ok(picks.length > 20);
  assert.ok(picks.every((i) => Math.abs(s.dots.xyz[i * 3 + 2]) <= 0.451));
});

test('the distance under the pointer, on the figure and beside it', () => {
  const s = scene(ball(), { size: 30 }), g = nearSide(s.dots, front(), 0.5, true);
  assert.ok(Math.abs(distanceAt(g, 0, 0).far - 185) < 0.6 && distanceAt(g, 0, 0, 0.01).on);
  assert.ok(distanceAt(g, 0.2, 0).far > 190 && distanceAt(g, 0.2, 0).far < 206 && !distanceAt(g, 0.2, 0, 0.05).on);
  assert.ok(distanceAt(g, 0.1, 0, 0.04).on, 'the circle reaches the side');
});
