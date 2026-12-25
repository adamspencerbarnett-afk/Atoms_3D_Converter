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
