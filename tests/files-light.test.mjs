// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Run all: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseShape } from '../web/engine/shape.js';
import { MACHINE, SAFE, SPOT, LONG, PLANE, DOTS, STEPS, STRENGTH, fillFor, white, wishOf } from '../web/engine/auto.js';
import { checkDots } from '../web/engine/dots.js';
import { shown, density, toneUniforms, hiddenDots } from '../web/engine/tone.js';
import { addMarks } from '../web/engine/marks.js';
import { machineDots, plyFile, xyzFile, dxfFile, stlFile, FILES } from '../web/engine/files.js';
import { testBlock, GAPS } from '../web/engine/testblock.js';
import { ball, bump, make, tone } from './shapes.mjs';

test('light only takes dots away, and the dot count goes up all the way along its control', () => {
  const { dots } = make(bump(), { size: 40 });
  const n = [0, 0.25, 0.5, 0.75, 1].map((d) => shown(dots, { ...tone, fill: fillFor(d) }).length);
  assert.ok(n.every((v, i) => !i || v > n[i - 1] * 1.05) && n[4] <= dots.count, String(n));
  assert.equal(n[2], shown(dots, tone).length, 'the start changes nothing');
  assert.ok(n[4] > 5 * n[0], String(n));
  const pick = shown(dots, tone), left = pick.filter((i) => dots.xyz[i * 3] < -1).length, right = pick.filter((i) => dots.xyz[i * 3] > 1).length;
  assert.ok(left > 3 * right, `light side ${left}, dark side ${right}`);
  assert.ok(right > 200, 'the dark side keeps a trace');
});
const asText = (parts) => Buffer.concat(parts.map(Buffer.from)).toString();
test('files: every kind holds the same dots, in millimetres, layer by layer from the deepest', () => {
  for (const beam of ['z', 'y']) {
    const { dots, plan } = make(bump(), { size: 20 }, { ...MACHINE, beam }), pick = shown(dots, tone), n = pick.length;
    const m = machineDots(dots, pick, { beam, block: plan.block }).xyz.map((v) => Math.round(v * 1000) / 1000), numbers = (s) => s.map(Number);
    for (let i = 2; i < m.length; i += 3) {
      assert.ok(Math.abs(m[i] / PLANE - Math.round(m[i] / PLANE)) < 1e-3, `${m[i]} mm is between two layers`);
      assert.ok(i < 5 || m[i] >= m[i - 3], 'never back to a deeper layer');
    }
    const [head, body] = asText(plyFile(m)).split('end_header\n'), rows = body.trim().split('\n');
    assert.match(head, new RegExp(`^ply\nformat ascii 1\\.0\n[^]*element vertex ${n}\nproperty float x\nproperty float y\nproperty float z\n$`));
    assert.equal(rows.length, n);
    assert.ok(rows.every((r) => /^-?\d+\.\d{3} -?\d+\.\d{3} -?\d+\.\d{3}$/.test(r)), 'three numbers with a point and three decimals');
    assert.equal(asText(xyzFile(m)), body);
    const dxf = asText(dxfFile(m)).split('\r\n'), at = 4 + 10 * 7;                  // group code, value, group code, value ...
    assert.deepEqual(dxf.slice(0, 6), ['0', 'SECTION', '2', 'ENTITIES', '0', 'POINT']);
    assert.deepEqual(dxf.slice(-5), ['0', 'ENDSEC', '0', 'EOF', '']);
    assert.equal(dxf.length, 4 + 10 * n + 5);
    assert.deepEqual([dxf[at + 4], dxf[at + 6], dxf[at + 8]], ['10', '20', '30']);
    const [stl] = stlFile(m), v = new DataView(stl.buffer);
    assert.ok(stl.length === 84 + 50 * n && v.getUint32(80, true) === n && !asText([stl.slice(0, 80)]).startsWith('solid'));
    const row = numbers(rows[7].split(' '));
    assert.deepEqual(numbers([dxf[at + 5], dxf[at + 7], dxf[at + 9]]), row);
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) assert.ok(Math.abs(v.getFloat32(84 + 50 * 7 + 12 + k * 12 + c * 4, true) - row[c]) < 2e-4, 'a corner of the tiny triangle');
  }
  assert.deepEqual(Object.keys(FILES), ['ply', 'stl', 'dxf', 'xyz']);
});
test('a standing crystal is turned, not mirrored', () => {
  const dots = { xyz: Float32Array.from([1, 2, 3]) }, one = Uint32Array.from([0]), block = [50, 80, 40];
  const s = machineDots(dots, one, { beam: 'y', block });
  assert.deepEqual([...s.xyz], [1, -3, 2]);                   // right stays right, up is up, the front looks at the operator
  assert.deepEqual(s.block, [50, 40, 80]);
});
test('the test crystal: six safe grey steps, then six patches, widest first, all inside the glass', () => {
  for (const type of ['green', 'uv']) {
    const m = { ...MACHINE, type, ...SAFE[type] }, t = testBlock(m), grey = t.steps.reduce((n, s) => n + s.dots, 0);
    assert.deepEqual(t.patches.map((p) => p.gap), GAPS[type]);
    assert.ok(t.xyz.subarray(0, grey * 3).every((v, i) => i % 3 !== 1 || v > 8), 'the grey steps come first, above the patches');
    assert.ok(t.xyz[grey * 3] > 20 && t.xyz[grey * 3 + 1] < 4, 'then the widest patch, on the right');
    for (let i = 0; i < t.xyz.length; i++) assert.ok(Math.abs(t.xyz[i]) <= t.block[i % 3] / 2 - 4);
    const check = checkDots(t.xyz.slice(0, grey * 3), { gapXY: m.limitXY, gapZ: m.limitZ, beam: 'z', block: t.block });
    assert.ok(check.tooClose === 0 && check.count === grey, `${check.tooClose} pairs of the grey steps are too close`);
    t.steps.forEach((s, k) => assert.ok(s.share === STEPS[k] && Math.abs(s.front / t.steps[5].front / STEPS[k] - 1) < 0.02, 'each step has its share of the dots'));
    assert.ok(Math.abs(t.steps[5].front / ((0.56 * 2) / (1.02 * m.limitXY) ** 2) - 1) < 0.05, 'the page draws the full step with this many dots');
  }
});
test('dot strength changes the picture on the page, never the dots', () => {
  const set = { size: 40, depth: 0.4, width: 1, deep: 1, turn: 0, layers: null, dots: DOTS.start };
  assert.equal(wishOf(set, 'relief', { ...MACHINE, strength: STRENGTH.most }), wishOf(set, 'relief', MACHINE));
  for (const type of ['green', 'uv']) {
    const at = (n, strength = 1) => white(n, { type, strength });
    assert.ok(at(0) === 0 && at(100) < at(400) && at(400) < 4 * at(100) && at(1e6) <= 1);
    assert.ok(at(200, 2) === at(400) && at(200, STRENGTH.least) < at(200));
    assert.ok(LONG[type] > 3 * SPOT[type], 'a crack is long along the beam');
  }
  // the photographed crystal (docs/RESEARCH.md, "Screen and print"): 335 and 1256 dots per mm2 against 163, seen from the side, each hiding 0.0022 to 0.0035 mm2
  assert.ok(white(300, { type: 'uv', strength: 1 }) > 0.4 && white(300, { type: 'uv', strength: 1 }) < 0.65);
});
test('fading the back of a full 3D shape thins only what the front hides', () => {
  const { dots, plan } = make(ball(), { size: 25 }), side = (pick, s) => pick.filter((i) => dots.xyz[i * 3 + 2] * s > 3).length;
  dots.hidden = hiddenDots(dots, 4 * plan.gapXY, 1 + plan.skin);
  const even = { ...tone, sculpt: 0 }, all = shown(dots, even), faded = shown(dots, { ...even, rear: 0.9 }), had = new Set(all);
  assert.ok(faded.every((i) => had.has(i)), 'only takes dots away');
  assert.equal(side(faded, 1), side(all, 1), 'the front keeps every dot');
  assert.ok(side(faded, -1) < 0.25 * side(all, -1), `${side(faded, -1)} of ${side(all, -1)} left`);
});
test('density stays between 0 and about 1 for any setting', () => {
  for (const brightness of [-1, 0, 1]) for (const contrast of [-2, 0, 5]) for (const sculpt of [0, 1, 2]) for (const dots of [0, 0.5, DOTS.most]) for (const more of [-1, 0, 1]) {
    const u = toneUniforms({ brightness, contrast, sculpt, light: [2, -2], fill: fillFor(dots), dark: more, bright: more, detail: 1 + more, sharp: 2, texture: 2 * Math.abs(more), folds: 2 * Math.abs(more), level: 1 + more / 2 });
    for (const lum of [0, 0.5, 1]) for (const mark of [-1, 0, 1]) { const d = density(lum, 0, 0, 1, u, 0, mark, mark, mark); assert.ok(d >= 0 && d <= 1.0001, String(d)); }
  }
});
test('contrast and light and shadow keep working all along their range', () => {
  const at = (lum, nx, set) => density(lum, nx, 0, Math.sqrt(1 - nx * nx), toneUniforms({ brightness: 0, contrast: 0, sculpt: 1, light: [-0.6, 0], ...set }));
  const step = (set) => at(0.7, -0.6, set) - at(0.7, 0.75, set);                         // the lit side against the shadow side
  assert.ok(step({ sculpt: 2 }) > step({ sculpt: 1.5 }) && step({ sculpt: 1.5 }) > step({ sculpt: 1 }) && step({ sculpt: 1 }) > step({ sculpt: 0 }));
  const flat = (contrast) => at(0.6, 0, { sculpt: 0, contrast }) - at(0.3, 0, { sculpt: 0, contrast });
  for (const [a, b] of [[-2, -1], [-1, 0], [0, 1], [1, 2]]) assert.ok(flat(b) > flat(a) && flat(a) > 0, `${a}: ${flat(a)}, ${b}: ${flat(b)}`);
  const soft = (contrast) => at(0.46, 0, { sculpt: 0, contrast }) - at(0.38, 0, { sculpt: 0, contrast });      // two tones close together: a faint contour
  assert.ok(soft(3) > 1.25 * soft(2) && soft(2.5) > soft(2));
  assert.ok(soft(4) > 1.1 * soft(3) && soft(5) > 1.05 * soft(4), `${soft(3)} ${soft(4)} ${soft(5)}`);
});
test('dark parts: more dots there, hardly any change in light parts', () => {
  const at = (lum, dark) => density(lum, 0, 0, 1, toneUniforms({ brightness: 0, contrast: 0, sculpt: 0, light: [0, 0], dark }));
  assert.ok(at(0.1, 1) > 2 * at(0.1, 0) && at(0.3, -1) < at(0.3, 0));
  assert.ok(Math.abs(at(0.9, 1) / at(0.9, 0) - 1) < 0.02);
});
test('bright parts: shading in light skin without touching the dark, and white never turns into one flat patch', () => {
  const at = (lum, bright, contrast = 0) => density(lum, 0, 0, 1, toneUniforms({ brightness: 0, contrast, sculpt: 0, light: [0, 0], bright }));
  assert.ok(at(0.9, -1) < 0.8 * at(0.9, 0) && at(0.9, 1) > 1.05 * at(0.9, 0));
  assert.ok(Math.abs(at(0.1, 1) / at(0.1, 0) - 1) < 0.05);
  for (const contrast of [0, 0.4, 1]) assert.ok(at(1, 0, contrast) - at(0.85, 0, contrast) > 0.02, `contrast ${contrast}: light skin keeps its steps`);
});
test('texture follows the picture, folds follow the shape, and the dots carry both', () => {
  const G = 512, flat = bump(G);                               // a plain light body with a dark stripe in the picture and a ridge in the shape
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) if (flat.mask[j * G + i]) {
    flat.light[j * G + i] = Math.abs(i - 180) < 5 ? 90 : 200;
    flat.height[j * G + i] = 30000 + (Math.abs(i - 330) < 5 ? 3000 : 0);
  }
  addMarks(flat);
  const mark = (i, k) => flat.mark[((G / 2) * G + i) * 3 + k];
  assert.ok(mark(180, 0) < -60 && Math.abs(mark(256, 0)) < 6 && mark(172, 0) > 10, 'the stripe is darker than its sides, which stand out');
  assert.ok(mark(330, 1) > 60 && Math.abs(mark(256, 1)) < 6 && mark(322, 1) < -10, 'the ridge stands out');
  assert.equal(flat.mark[0], 0);
  const { dots } = make(flat, { size: 30 }), near = (x) => (i) => Math.abs(dots.xyz[i * 3] - x) < 0.25, px = (i) => ((i + 0.5) / G - 0.5) * (30 / 0.96);
  const count = (set, x) => Array.from(shown(dots, { ...tone, sculpt: 0, ...set })).filter(near(x)).length;
  assert.ok(count({ texture: 1.5 }, px(180)) < 0.8 * count({}, px(180)));
  assert.ok(count({ folds: 1.5 }, px(330)) > 1.2 * count({}, px(330)));
  assert.ok(mark(176, 2) < -30 && mark(175, 2) > 30 && mark(180, 2) === 0 && mark(172, 2) === 0, 'sharpness sees only the rim of the stripe');
  assert.ok(count({ sharp: 1.5 }, px(180)) < 0.9 * count({}, px(180)));
  assert.equal(count({ sharp: 1.5, texture: 1, folds: 1, detail: 0 }, px(180)), count({}, px(180)), 'detail at 0 takes all three out');
  assert.equal(count({ texture: 1.5, folds: 1.5 }, 0), count({}, 0), 'nothing changes where there is nothing');
});
test('folds on a full 3D shape: a bump stands out, a dent lies back, a plain ball has neither', () => {
  const plain = addMarks(ball(0.5, 120)), P = plain.position, bent = ball(0.5, 120);
  let most = 0;                                               // not at the poles, where this ball's mesh is pinched
  for (let i = 0; i < plain.light.length; i++) if (Math.abs(P[i * 3 + 1]) < 0.4) most = Math.max(most, Math.abs(plain.mark[i * 3 + 1]));
  assert.ok(most < 25, `plain ball ${most}`);
  const push = (x, y, z) => { const d = (a) => Math.hypot(x - a * 0.5, y, z); return 1 + (d(1) < 0.03 ? 0.03 : d(-1) < 0.03 ? -0.03 : 0); };
  for (let i = 0; i < P.length; i += 3) { const k = push(P[i], P[i + 1], P[i + 2]); for (let a = 0; a < 3; a++) bent.position[i + a] *= k; }
  addMarks(bent);
  const at = (x) => { let best = 0, far = 9; for (let i = 0; i < P.length; i += 3) { const d = Math.hypot(P[i] - x, P[i + 1], P[i + 2]); if (d < far) { far = d; best = i / 3; } } return bent.mark[best * 3 + 1]; };
  assert.ok(at(0.5) > 60 && at(-0.5) < -60, `${at(0.5)}, ${at(-0.5)}`);
});
test('the shape file reader refuses other files', () => { assert.throws(() => parseShape(new ArrayBuffer(64)), /not a shape/); });
