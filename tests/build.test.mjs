// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Building on a figure (AI Chat): new parts and repairs make a new closed shape, whose dots keep every gap like any other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE, pressed } from '../web/engine/auto.js';
import { bytesOf, build, hollow, lies, partsOf, rebuilt } from '../web/engine/build.js';
import { checkDots, insideOf, layDots } from '../web/engine/dots.js';
import { LOOK, START, entry, fit, prepare, raised, relit, rows, sheetOf } from '../web/engine/detail.js';
import { carried, touched } from '../web/engine/edit.js';
import { addMarks } from '../web/engine/marks.js';
import { ready, settle, surfaceOf } from '../web/engine/scene.js';
import { parseShape } from '../web/engine/shape.js';
import { clay, dots as shining } from '../web/engine/view.js';
import { shown } from '../web/engine/tone.js';
import { ball, bump } from './shapes.mjs';

const SET = { size: 16, depth: 0.35, width: 1, deep: 1, turn: 0, dots: 0.5, layers: null }, BLOCK = [50, 50, 50], NEAR = (a, b, d, say) => assert.ok(Math.abs(a - b) <= d, `${say ?? ''} ${a} is not ${b}`);
const STALK = { kind: 'tube', name: 'stalk', points: [[500, 60, 0], [500, -150, 0]], radius: [14, 8], attach: 'start' }, TIP = { kind: 'ball', name: 'tip', at: [500, -160, 0], radius: 26, light: 1 };
const full = () => addMarks(ball()), flat = () => addMarks(bump());
/** Every edge of a closed mesh is walked once each way. Corners at the same place count as one (the poles of the test ball). */
function closed({ position: P, index }) {
  const open = new Map(), ids = new Map(), T = Array.from(index, (i) => { const k = [0, 1, 2].map((e) => Math.round(P[i * 3 + e] * 1e5)).join(); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
  for (let t = 0; t < T.length; t += 3) if (T[t] !== T[t + 1] && T[t + 1] !== T[t + 2] && T[t + 2] !== T[t]) for (const [a, b] of [[T[t], T[t + 1]], [T[t + 1], T[t + 2]], [T[t + 2], T[t]]]) { const back = `${b},${a}`, n = open.get(back); if (n) { if (n > 1) open.set(back, n - 1); else open.delete(back); } else open.set(`${a},${b}`, (open.get(`${a},${b}`) ?? 0) + 1); }
  return open.size === 0;
}
/** The volume inside: above 0 when its triangles look outwards. */
const volume = ({ position: P, index: T }) => { let v = 0; for (let t = 0; t < T.length; t += 3) { const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3]; v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); } return v / 6; };
/** The way of worker.js. */
function laid(shape, set = SET, machine = MACHINE) {
  if (!shape.mark) addMarks(shape);
  const touch = [START[shape.kind]], now = raised(shape, touch), { mesh, plan, want } = ready(surfaceOf(now, set, pressed(machine, set.dots).limitXY * 1.1), set, BLOCK, machine), sides = prepare(now, touch);
  const all = layDots(mesh, { ...want, seeds: rows(now, sides, set, plan) }), dots = hollow(all, now, set, insideOf), one = settle(dots, mesh, plan, set, machine), tone = { ...LOOK[shape.kind], light: [-0.4, 0.5], fill: 1, limb: 0, rear: 0, over: 0, level: plan.level };
  relit(dots, now, sides, set);
  fit(dots, dots.rank.slice(), tone, { flat: shape.kind !== 'solid', turn: set.turn, own: one.own });
  return { ...one, dots, plan, all: all.count, tone };
}
const gaps = ({ dots, plan }, set = SET, machine = MACHINE) => { const p = pressed(machine, set.dots); return checkDots(dots.xyz, { gapXY: p.limitXY, gapZ: p.limitZ, beam: machine.beam, block: plan.block }); };

test('every kind of part is a closed body that looks outwards, also mirrored, bent and copied', () => {
  const shapes = [STALK, TIP, { kind: 'ring', name: 'ring', at: [500, 500, 560], radius: 60, bar: 9, facing: [0.4, 0, 1] }, { kind: 'tube', name: 'loop', points: [[100, 100, 0], [200, 100, 30], [150, 200, 0]], closed: true, radius: 8 },
    { kind: 'tube', name: 'bar', points: [[0, 0, 0], [0, 200, 0]], sides: 4, sharp: true, radius: 12 }, { kind: 'plate', name: 'star', outline: [[900, 100, 0], [930, 170, 0], [1000, 180, 0], [940, 220, 0], [960, 300, 0], [900, 250, 0], [840, 300, 0], [860, 220, 0], [800, 180, 0], [870, 170, 0]], thick: 14, bulge: 20, round: false },
    { kind: 'ball', name: 'ear', at: [120, 300, 0], radius: [30, 50, 12], turn: [0, 0, 30], mirror: 500 }];
  let s = build(full(), 'add', { shapes }, 0.35).shape;
  s = build(s, 'copy', { part: 'star', name: 'second star', mirror: 500, turn: [20, 0, 0], scale: 0.7 }, 0.35).shape;
  s = build(s, 'bend', { part: 'stalk', turn: [0, 0, 25] }, 0.35).shape;
  assert.deepEqual(s.made.extra.map((m) => m.name), ['stalk', 'tip', 'ring', 'loop', 'bar', 'star', 'ear', 'ear mirrored', 'second star']);
  for (const m of [s.made.figure, ...s.made.extra]) { assert.ok(closed(m), `${m.name} is open`); assert.ok(volume(m) > 0, `${m.name} is inside out`); }
  assert.ok(closed(s));
});
test('pieces of the figure can be copied, bent and cut off, and every cut is closed', () => {
  const s = full(), region = { y: [0, 200] };
  for (const [tool, args] of [['copy', { region, name: 'cap', move: [0, -300, 0] }], ['bend', { region, turn: [0, 0, 20], soft: 100 }], ['bend', { region, move: [0, -20, 0], soft: 0 }], ['cut', { region }]]) {
    const r = build(s, tool, args, 0.35);
    for (const m of [r.shape.made.figure, ...r.shape.made.extra]) { assert.ok(closed(m), `${tool}: open`); assert.ok(volume(m) > 0); }
  }
  const less = build(s, 'cut', { region }, 0.35).shape, box = clay(less, 0.35, { from: 'front' });
  NEAR(box.down.from, 200, 25, 'the top after the cut');
});
test('places keep their numbers whatever is added', () => {
  for (const s of [full(), flat()]) {
    const was = sheetOf(s), G = s.grid ?? 1024, r = build(s, 'add', { shapes: [{ ...STALK, attach: undefined }, { kind: 'ball', name: 'far', at: [1150, 400, 0], radius: 30 }] }, 0.35), now = r.shape.sheet.front;
    const figure = partsOf(s, 0.35)[0], again = partsOf(r.shape, 0.35 * r.change.deep)[0];
    for (let i = 0; i < figure.position.length; i += 997) NEAR(again.position[i], figure.position[i], 0.01);
    const { c, across } = lies(r.shape);
    assert.ok(r.change.grow > 1.05 && r.change.off[0] > 0 && r.change.off[1] > 0, JSON.stringify(r.change));      // more to the right and up
    NEAR(across, Math.max(r.change.now[0], r.change.now[1]), 3);
    const from = clay(r.shape, 0.35, { from: 'front' }).across;
    assert.ok(from.to > 1170 && from.to < 1200, `${from.to}`);
    assert.ok(was && G && now.length === 3 && c.every(Number.isFinite));
  }
});
test('with new parts every gap still holds, and no dots lie inside a joint', () => {
  const add = { shapes: [STALK, TIP, { kind: 'ball', name: 'half in', at: [870, 500, 100], radius: 130 }] };
  for (const [shape, set, machine] of [[full(), SET, MACHINE], [full(), { ...SET, turn: 40, width: 1.3 }, { ...MACHINE, type: 'green', gapXY: 0.07, gapZ: 0.14, limitXY: 0.07, limitZ: 0.14, wall: 4 }], [flat(), SET, MACHINE]]) {
    const r = laid(build(shape, 'add', add, set.depth).shape, set, machine), c = gaps(r, set, machine);
    assert.ok(c.count > 10000 && c.tooClose === 0, `${c.tooClose} of ${c.count} too close`);
    assert.ok(shape.kind === 'solid' ? r.dots.count < r.all : r.dots.count === r.all, 'only a full figure has insides');
  }
  const s = build(full(), 'add', add, 0.35).shape, r = laid(s), { c, across } = lies(s), mm = SET.size / across, at = [870 - 500, 0, 100].map((v, k) => (v - c[k]) * mm);
  for (let i = 0; i < r.dots.xyz.length; i += 3) {             // deep in both the figure (a ball of 480 units) and the part there is none
    const p = [0, 1, 2].map((k) => r.dots.xyz[i + k]), a = Math.hypot(...p.map((v, k) => v - at[k])), b = Math.hypot(...p.map((v, k) => v + c[k] * mm));
    assert.ok(a > 130 * mm - 0.45 || b > 480 * mm - 0.45, 'a dot inside the joint');
  }
});
test('a built shape comes back from a project as it was', () => {
  for (const s of [full(), flat()]) {
    const a = build(build(s, 'add', { shapes: [STALK, TIP] }, 0.35).shape, 'cut', { part: 'tip' }, 0.35).shape, bytes = bytesOf(a), b = rebuilt(parseShape(bytes.buffer));
    assert.deepEqual([b.kind, b.made.extra.map((m) => m.name), b.sheet, b.unit], [a.kind, ['stalk'], a.sheet, a.unit]);
    for (const k of ['position', 'index', 'light', 'height', 'mask']) if (a[k]) { assert.equal(b[k].length, a[k].length); assert.ok(a[k].every((v, i) => Math.abs(v - b[k][i]) < 1e-5), k); }
  }
});
test('a relief takes new parts only; wrong wishes are refused in plain words', () => {
  const s = flat(), tip = build(s, 'add', { shapes: [TIP] }, 0.35).shape;
  for (const [tool, args] of [['copy', { region: { x: [0, 500] }, name: 'x' }], ['bend', { region: { x: [0, 500] }, move: [1, 0, 0] }], ['cut', { region: { x: [0, 500] } }]]) assert.throws(() => build(s, tool, args, 0.35), /photo relief/);
  build(tip, 'bend', { part: 'tip', move: [0, 20, 0] }, 0.35);
  for (const [tool, args, say] of [['add', { shapes: [] }, /1 to 60/], ['add', { shapes: [{ kind: 'dog', name: 'dog' }] }, /kind/], ['add', { shapes: [{ ...TIP, at: [9000, 0, 0] }] }, /./], ['cut', { part: 'nose' }, /no added part/], ['cut', { region: {} }, /whole figure/], ['cut', { region: { x: [2000, 2100] } }, /nothing/]]) assert.throws(() => build(full(), tool, args, 0.35), say);
});
test('an area on a new part finds it, beyond the sheet too', () => {
  const s = addMarks(build(flat(), 'add', { shapes: [{ ...TIP, light: 0.3 }] }, 0.35).shape), k = s.sheet.front, at = Math.round(-160 * k[0] + k[2]) * s.grid + Math.round(500 * k[0] + k[1]);
  const was = prepare(s, [START.relief]).front.want[at], now = prepare(s, [START.relief, entry({ tool: 'retouch', area: { x: 470, y: -190, w: 60, h: 60 }, light: 0.4 })]).front.want[at];
  assert.ok(now > was + 0.1, `${was} -> ${now}`);
});
test('a stroke drawn before a part was added still touches the same dots of the figure', () => {
  for (const turn of [0, 35]) {
    const s = full(), set = { ...SET, turn }, a = laid(s, set), view = { eye: [0, 0, 60], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1] }, stroke = { id: 1, view, r: 0.02, slack: 3, frame: a.frame }, path = [0.03, 0.03, 0.06, 0.05];
    const r = build(s, 'add', { shapes: [STALK, { ...TIP, at: [1200, 500, 300] }] }, 0.35), b = laid(r.shape, { ...set, size: set.size * r.change.grow }), { c, across } = lies(r.shape), mm = (set.size * r.change.grow) / across, [co, si] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
    const middle = (d, picks, move) => [0, 1, 2].map((k) => picks.reduce((n, i) => n + d.xyz[i * 3 + k], 0) / picks.length + move[k]), was = middle(a.dots, touched(stroke, path, a.dots, a.frame), [0, 0, 0]);
    const now = middle(b.dots, touched(carried(stroke, r.change), path, b.dots, b.frame), [(c[0] * co + c[2] * si) * mm, c[1] * mm, (c[2] * co - c[0] * si) * mm]);
    was.forEach((v, k) => NEAR(now[k], v, 0.25, `turn ${turn}`));
  }
});
test('pictures from any side: rulers, the new part in orange, and dots where the figure is', () => {
  const s = build(full(), 'add', { shapes: [TIP] }, 0.35).shape, front = clay(s, 0.35, { from: 'front', most: 300 }), back = clay(s, 0.35, { from: 'back', most: 300 }), r = laid(s), glow = shining(r, s, shown(r.dots, r.tone), MACHINE, 0.35, { from: 'right', most: 300 });
  assert.ok(front.across.name === 'x' && front.across.from < front.across.to && back.across.from > back.across.to && front.down.from < front.down.to && glow.across.name === 'z');
  const px = (v, x, y) => { const i = Math.round(((x - v.across.from) / (v.across.to - v.across.from)) * v.W), j = Math.round(((y - v.down.from) / (v.down.to - v.down.from)) * v.H); return [...v.rgb.slice((j * v.W + i) * 3, (j * v.W + i) * 3 + 3)]; };
  const [red, , blue] = px(front, 500, -160), [r2, , b2] = px(front, 500, 500);
  assert.ok(red > blue * 1.8 && r2 < b2, `tip ${red}/${blue}, figure ${r2}/${b2}`);
  assert.ok(px(glow, 0, 500).some((v) => v > 40) && px(glow, 470, -150).every((v) => v < 40));
  assert.equal(clay(s, 0.35, { from: [30, 20], most: 300 }).across, null);
});
