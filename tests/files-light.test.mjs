// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Run all: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseShape } from '../web/engine/shape.js';
import { MACHINE } from '../web/engine/auto.js';
import { shown, density, toneUniforms, hiddenDots } from '../web/engine/tone.js';
import { machineDots, plyFile, xyzFile, dxfFile } from '../web/engine/files.js';
import { testBlock, GAPS } from '../web/engine/testblock.js';
import { ball, bump, make, tone } from './shapes.mjs';

test('light only takes dots away, and more brightness shows more', () => {
  const { dots } = make(bump(), { size: 40 });
  const n = [-0.6, 0, 0.6].map((brightness) => shown(dots, { ...tone, brightness }).length);
  assert.ok(n[0] < n[1] && n[1] < n[2] && n[2] <= dots.count, String(n));
  const pick = shown(dots, tone), left = pick.filter((i) => dots.xyz[i * 3] < -1).length, right = pick.filter((i) => dots.xyz[i * 3] > 1).length;
  assert.ok(left > 3 * right, `light side ${left}, dark side ${right}`);
  assert.ok(right > 200, 'the dark side keeps a trace');
});
test('files: right count, right places, deepest first, millimetres named', () => {
  const { dots, plan } = make(bump(), { size: 20 }), pick = shown(dots, tone);
  const m = machineDots(dots, pick, { beam: 'z', origin: 'centre', block: plan.block });
  for (let i = 5; i < m.xyz.length; i += 3) assert.ok(Math.floor(m.xyz[i] / 0.3) >= Math.floor(m.xyz[i - 3] / 0.3));
  const ply = Buffer.from(plyFile(m.xyz)[0]), head = ply.indexOf('end_header\n') + 11;
  assert.match(ply.subarray(0, head).toString(), new RegExp(`element vertex ${pick.length}\\n`));
  assert.equal(ply.length, head + pick.length * 12);
  assert.equal(ply.readFloatLE(head), m.xyz[0]);
  const text = Buffer.concat(xyzFile(m.xyz).map(Buffer.from)).toString().trim().split('\n');
  assert.equal(text.length, pick.length);
  assert.ok(Math.abs(Number(text[7].split(' ')[2]) - m.xyz[23]) < 6e-5);
  const dxf = Buffer.concat(dxfFile(m.xyz).map(Buffer.from)).toString();
  assert.equal(dxf.split('\nPOINT\n').length - 1, pick.length);
  assert.match(dxf, /\$INSUNITS\n70\n4\n/);
});
test('a standing crystal is turned, not mirrored; a corner origin has no negative numbers', () => {
  const dots = { xyz: Float32Array.from([1, 2, 3]) }, one = Uint32Array.from([0]), block = [50, 80, 40];
  const s = machineDots(dots, one, { beam: 'y', origin: 'centre', block });
  assert.deepEqual([...s.xyz], [1, -3, 2]);                   // right stays right, up is up, the front looks at the operator
  assert.deepEqual(s.block, [50, 40, 80]);
  assert.deepEqual([...machineDots(dots, one, { beam: 'y', origin: 'corner', block }).xyz], [26, 17, 42]);
});
test('the test crystal: six patches, widest first, all inside the glass', () => {
  for (const type of ['green', 'uv']) {
    const t = testBlock({ ...MACHINE, type, origin: 'corner' });
    assert.deepEqual(t.patches.map((p) => p.gap), GAPS[type]);
    assert.ok(t.xyz[0] > 60, 'starts at the widest patch, on the right');
    for (let i = 0; i < t.xyz.length; i++) assert.ok(t.xyz[i] >= 4 && t.xyz[i] <= t.block[i % 3] - 4);
  }
});
test('fading the back of a full 3D shape thins only what the front hides', () => {
  const { dots, plan } = make(ball(), { size: 25 }), side = (pick, s) => pick.filter((i) => dots.xyz[i * 3 + 2] * s > 3).length;
  dots.hidden = hiddenDots(dots, 4 * plan.gapXY, 1 + plan.layers * plan.gapZ * 1.1);
  const even = { ...tone, sculpt: 0 }, all = shown(dots, even), faded = shown(dots, { ...even, rear: 0.9 }), had = new Set(all);
  assert.ok(faded.every((i) => had.has(i)), 'only takes dots away');
  assert.equal(side(faded, 1), side(all, 1), 'the front keeps every dot');
  assert.ok(side(faded, -1) < 0.25 * side(all, -1), `${side(faded, -1)} of ${side(all, -1)} left`);
});
test('density stays between 0 and about 1 for any setting', () => {
  for (const brightness of [-1, 0, 1]) for (const contrast of [-2, -1, 0, 1, 2]) for (const sculpt of [0, 1, 2]) {
    const u = toneUniforms({ brightness, contrast, sculpt, light: [2, -2] });
    for (const lum of [0, 0.5, 1]) { const d = density(lum, 0, 0, 1, u); assert.ok(d >= 0 && d <= 1.0001, String(d)); }
  }
});
test('contrast and lamp strength keep working in the doubled half of their range', () => {
  const at = (lum, nx, set) => density(lum, nx, 0, Math.sqrt(1 - nx * nx), toneUniforms({ brightness: 0, contrast: 0, sculpt: 1, light: [-0.6, 0], ...set }));
  const step = (set) => at(0.7, -0.6, set) - at(0.7, 0.75, set);                         // the lit side against the shadow side
  assert.ok(step({ sculpt: 2 }) > step({ sculpt: 1.5 }) && step({ sculpt: 1.5 }) > step({ sculpt: 1 }) && step({ sculpt: 1 }) > step({ sculpt: 0 }));
  const flat = (contrast) => at(0.6, 0, { sculpt: 0, contrast }) - at(0.3, 0, { sculpt: 0, contrast });
  for (const [a, b] of [[-2, -1], [-1, 0], [0, 1], [1, 2]]) assert.ok(flat(b) > flat(a) && flat(a) > 0, `${a}: ${flat(a)}, ${b}: ${flat(b)}`);
});
test('the shape file reader refuses other files', () => { assert.throws(() => parseShape(new ArrayBuffer(64)), /not a shape/); });
