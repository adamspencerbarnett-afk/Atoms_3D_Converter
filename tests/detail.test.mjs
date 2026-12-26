// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Enhanced objects: the fades and lines come nearer to the picture, and no gap is ever broken by it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE, pressed } from '../web/engine/auto.js';
import { addMarks } from '../web/engine/marks.js';
import { checkDots, layDots } from '../web/engine/dots.js';
import { ready, settle, surfaceOf } from '../web/engine/scene.js';
import { AMOUNTS, LOOK, START, added, entry, fit, prepare, raised, relit, rows, sheetOf } from '../web/engine/detail.js';
import { alike, look } from '../web/engine/look.js';
import { shown } from '../web/engine/tone.js';
import { ball, bump } from './shapes.mjs';

const WHOLE = START.relief;
/** A smooth fade from left to right with thin bright hairs across it. */
function hairs() {
  const s = bump(), G = s.grid;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) if (s.mask[j * G + i]) s.light[j * G + i] = j > G / 2 && (i + (j >> 2)) % 24 < 2 ? 235 : 40 + (150 * i) / G;
  return addMarks(s);
}
const round = () => { const s = ball(); for (let i = 0; i < s.light.length; i++) s.light[i] = 90 + 120 * Math.abs(Math.sin(9 * s.position[i * 3])); return addMarks(s); };
const SET = { size: 20, depth: 0.35, width: 1, deep: 1, turn: 0, dots: 0.5, layers: null }, BLOCK = [50, 50, 50];
const toneOf = (shape, more) => ({ ...LOOK[shape.kind], light: [-0.4, 0.5], fill: 1, limb: 0, rear: 0, over: 0, ...more });
/** The way of worker.js: with touch null a plain conversion. */
function build(shape, touch, set = SET, machine = MACHINE) {
  const now = touch ? raised(shape, touch) : shape, { mesh, plan, want } = ready(surfaceOf(now, set, pressed(machine, set.dots).limitXY * 1.1), set, BLOCK, machine);
  const sides = touch && prepare(now, touch), seeds = sides && rows(now, sides, set, plan), dots = layDots(mesh, { ...want, seeds }), laid = dots.xyz.slice(), one = settle(dots, mesh, plan, set, machine);
  let off = null;
  if (touch) { off = relit(dots, now, sides, set); fit(dots, dots.rank.slice(), { ...toneOf(shape), level: plan.level }, { flat: shape.kind !== 'solid', turn: set.turn, own: one.own }); }
  dots.hidden = one.own ?? undefined;
  return { ...one, dots, plan, seeds, off, laid, shape: now };
}
const gaps = ({ dots, plan }, machine, set) => { const p = pressed(machine, set.dots); return checkDots(dots.xyz, { gapXY: p.limitXY, gapZ: p.limitZ, beam: machine.beam, block: plan.block }); };

test('every safe gap holds with rows and retouches: relief and full figure, turned, stretched, both lasers, past the safe limits', () => {
  const list = [WHOLE, entry({ tool: 'line', points: [[200, 300], [800, 700]], width: 3, light: 1, snap: false }), entry({ tool: 'retouch', area: { x: 300, y: 300, w: 300, h: 300 }, light: 0.5, lines: 3, raise: 0.3 })];
  const green = { ...MACHINE, type: 'green', gapXY: 0.07, gapZ: 0.14, limitXY: 0.07, limitZ: 0.14, wall: 4 };
  for (const [shape, set, machine] of [[hairs(), SET, MACHINE], [hairs(), { ...SET, turn: 35, width: 1.4 }, MACHINE], [hairs(), SET, green], [hairs(), { ...SET, size: 12, dots: 1.4 }, { ...MACHINE, free: true }], [round(), { ...SET, size: 14 }, MACHINE], [round(), { ...SET, size: 14, turn: 90, deep: 0.7 }, MACHINE]]) {
    const r = build(shape, list, set, machine), c = gaps(r, machine, set), n = r.seeds.lum.length, L = r.dots.count;
    assert.ok(n > 100, `${n} dots in rows`);
    assert.equal(c.tooClose, 0);
    assert.deepEqual(r.laid.slice((L - n) * 3), r.seeds.xyz);                      // the rows are all there, just as they were laid
  }
});
test('choosing which dots show never moves a dot, and the count stays near what the light asks for', () => {
  const r = build(hairs(), [WHOLE]), on = shown(r.dots, { ...toneOf(r.shape), level: r.plan.level });
  assert.deepEqual(r.dots.xyz, r.laid);
  assert.ok(r.dots.rank.every((v) => v >= 0 && v <= 1));
  assert.ok(on.length > 0.05 * r.dots.count && on.length < 0.9 * r.dots.count, `${on.length} of ${r.dots.count}`);
});
test('an enhanced relief follows fades and lines of its picture better than a plain one', () => {
  const shape = hairs(), of = (touch, tone) => { const r = build(shape, touch); return look(r, r.shape, shown(r.dots, { ...tone, level: r.plan.level }), MACHINE, {}).alike; };
  const plain = of(null, toneOf(shape, { contrast: 0.4, sculpt: 0.4, sharp: 1, texture: 0.6, folds: 0.5 })), now = of([WHOLE], toneOf(shape)), own = of([{ ...WHOLE, body: 0 }], toneOf(shape));      // body gives up some of the broad shade
  assert.ok(now.fades > plain.fades + 5 && own.fades >= 80, `fades ${plain.fades} -> ${now.fades}, ${own.fades} without body`);
  assert.ok(own.lines > plain.lines + 5, `lines ${plain.lines} -> ${own.lines}`);
});
test('a retouch changes the place it names and nothing far from it', () => {
  const shape = hairs(), was = prepare(shape, [WHOLE]).front, G = shape.grid, sheet = sheetOf(shape), at = (x, y) => Math.round(sheet.cy + ((y - 500) / 1000) * sheet.per) * G + Math.round(sheet.cx + ((x - 500) / 1000) * sheet.per);
  const now = prepare(shape, [WHOLE, entry({ tool: 'retouch', area: { x: 550, y: 200, w: 150, h: 150 }, light: 0.5 })]).front;
  assert.ok(now.want[at(625, 275)] > was.want[at(625, 275)] + 0.1, `${was.want[at(625, 275)]} -> ${now.want[at(625, 275)]}`);
  for (const [x, y] of [[300, 275], [625, 480], [400, 700]]) assert.ok(Math.abs(now.want[at(x, y)] - was.want[at(x, y)]) < 0.01, `${x}, ${y}`);
  const none = build(shape, [WHOLE, entry({ tool: 'retouch', area: { points: [[400, 200], [600, 200], [600, 400], [400, 400]] }, remove: true })]);
  assert.ok(none.off.some(Boolean) && !none.off.every(Boolean));
});
test('only what makes sense gets into the list', () => {
  for (const bad of [null, {}, { tool: 'x' }, { tool: 'retouch', light: 'much' }, { tool: 'retouch', light: NaN }, { tool: 'line', points: [[1, 2]] }, { tool: 'line', points: [[1, 2], [3]] }, { tool: 'retouch', remove: true }, { tool: 'retouch', raise: 0.1 }, { tool: 'retouch', area: { x: 1 } }]) assert.throws(() => entry(bad), Error, JSON.stringify(bad));
  const e = entry({ tool: 'retouch', side: 'up', detail: 99, light: -9, only: 'all', junk: 1, area: { x: -5, y: 0, w: 9999, h: 0 } });
  assert.deepEqual(e, { tool: 'retouch', side: 'front', light: AMOUNTS.light[0], detail: AMOUNTS.detail[1], area: { x: -5, y: 0, w: 3000, h: 2, round: true } });      // parts that were added may lie beside the first sheet
  assert.deepEqual(entry(JSON.parse(JSON.stringify(e))), e);                       // a saved project gives the same entry
});
test('there is always exactly one setting of the whole figure, and it comes first', () => {
  const spot = entry({ tool: 'retouch', area: { x: 1, y: 1, w: 9, h: 9 }, light: 1 }), list = [spot, entry({ tool: 'retouch', contrast: 0.2 }), entry({ tool: 'retouch', lines: 2 })].reduce((l, e) => added(l, e, 'relief'), null);
  assert.deepEqual(list, [{ ...WHOLE, contrast: 0.2, lines: 2 }, spot]);
});
test('the same picture twice is as alike as can be', () => {
  const W = 80, a = Uint8Array.from({ length: W * W }, (_, i) => 60 + 90 * Math.abs(Math.sin(i / 7))), r = alike(a, a, new Uint8Array(W * W).fill(1), W, W, 1);
  assert.deepEqual([r.fades, r.lines, r.empty], [100, 100, 0]);
});
test('a dark or clear body is no hole: with body it has dots all over, and more of them than a plain conversion', () => {
  const shape = round();                                    // a light ball with a dark belly, as a full 3D model has it for blue glass
  for (let i = 0; i < shape.light.length; i++) if (Math.abs(shape.position[i * 3 + 1]) < 0.2) shape.light[i] = 8 + (shape.light[i] >> 4);
  const set = { ...SET, size: 14 }, of = (touch) => { const r = build(shape, touch, set), on = shown(r.dots, { ...toneOf(shape), level: r.plan.level }); return look(r, r.shape, on, MACHINE, { area: { x: 350, y: 400, w: 300, h: 200 } }).alike; };
  const none = of([{ ...START.solid, body: 0 }]), body = of([START.solid]), glow = of([START.solid, entry({ tool: 'retouch', side: 'both', area: { x: 0, y: 280, w: 1000, h: 440, round: false }, invert: 1 })]);
  assert.ok(body.full > 1.5 * none.full && body.empty <= 1, `${JSON.stringify(none)} -> ${JSON.stringify(body)}`);
  assert.ok(glow.full > body.full, `${body.full} -> ${glow.full}`);
});
test('the body of an area takes the place of the whole figure\'s, whatever comes later in the list', () => {
  const shape = hairs(), area = { x: 550, y: 200, w: 150, h: 150 }, a = prepare(shape, [{ ...WHOLE, body: 0 }]).front.want, b = prepare(shape, [WHOLE, entry({ tool: 'retouch', area: { x: 0, y: 0, w: 1000, h: 1000, round: false }, soft: 0, body: 0 })]).front.want;
  assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-5));
  const c = prepare(shape, [{ ...WHOLE, body: 0 }, entry({ tool: 'retouch', area, body: 1 })]).front, k = 1000 / shape.grid, sheet = sheetOf(shape);
  let inside = 0, outside = 0;
  c.want.forEach((v, i) => { const x = (i % shape.grid) * k, y = Math.floor(i / shape.grid) * k, d = Math.abs(v - a[i]); if (!sheet.mask[i]) return; if (x > 590 && x < 660 && y > 240 && y < 310) inside = Math.max(inside, d); else if (x < 500 || y > 450) outside = Math.max(outside, d); });
  assert.ok(inside > 0.1 && outside < 1e-5, `${inside} in it, ${outside} far from it`);
});
