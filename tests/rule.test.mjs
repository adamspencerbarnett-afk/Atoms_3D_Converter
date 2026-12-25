// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Run all: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { layDots, checkDots, rng } from '../web/engine/dots.js';
import { normals } from '../web/engine/shape.js';
import { MACHINE } from '../web/engine/auto.js';
import { bump, ball, make, limits, slowPairs } from './shapes.mjs';

test('the checker agrees with comparing every pair, also on bad sets and both beam directions', () => {
  const r = rng(5), xyz = Float32Array.from({ length: 9000 }, () => r() * 3);
  for (const beam of ['z', 'y']) {
    const o = { gapXY: 0.09, gapZ: 0.27, beam };
    assert.equal(checkDots(xyz, o).tooClose, slowPairs(xyz, o));
  }
  const { dots } = make(bump(), { size: 15 }), some = dots.xyz.slice(0, 15000);
  assert.equal(slowPairs(some, limits(MACHINE)), 0);
});
test('scaling a finished cloud is what breaks the rule; laying it again does not', () => {
  const { dots } = make(bump(), { size: 40 });
  assert.ok(checkDots(dots.xyz.map((v) => v * 0.5), limits(MACHINE)).tooClose > 10000, 'the same dots, squeezed');
  assert.equal(checkDots(make(bump(), { size: 24 }).dots.xyz, limits(MACHINE)).tooClose, 0);
});
test('long cracks side by side: a pair the old ellipsoid rule let through is refused', () => {
  const pair = Float32Array.from([0, 0, 0, 0.78 * MACHINE.limitXY, 0, 0.74 * MACHINE.limitZ]);
  assert.equal(checkDots(pair, limits(MACHINE)).tooClose, 1);
  assert.equal(checkDots(Float32Array.from([0, 0, 0, 1.01 * MACHINE.limitXY, 0, 0]), limits(MACHINE)).tooClose, 0);
  assert.equal(checkDots(Float32Array.from([0, 0, 0, 0, 0, 1.01 * MACHINE.limitZ]), limits(MACHINE)).tooClose, 0);
});
test('the first dots of a set are spread evenly, not in clumps', () => {
  const flat = { position: new Float32Array([-10, -10, 0, 10, -10, 0, 10, 10, 0, -10, 10, 0]), index: new Uint32Array([0, 1, 2, 0, 2, 3]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), lum: new Float32Array(4).fill(1) };
  const d = layDots(flat, { gapXY: 0.1, gapZ: 0.3, shells: 1, inward: 'back', seed: 1 });
  for (const share of [0.1, 0.5]) {
    const n = Math.floor(d.count * share), cells = new Float64Array(100);
    for (let i = 0; i < n; i++) cells[Math.min(9, Math.floor((d.xyz[i * 3] + 10) / 2)) * 10 + Math.min(9, Math.floor((d.xyz[i * 3 + 1] + 10) / 2))]++;
    const mean = n / 100, spread = cells.reduce((s, c) => s + (c - mean) ** 2, 0) / 100 / mean;
    assert.ok(spread < 0.6, `share ${share}: ${spread} (random is 1)`);
  }
});
test('thin parts keep their dots inside; a mesh with broken normals neither hangs nor yields bad numbers', () => {
  const thin = { ...ball(0.5) };
  thin.position = thin.position.map((v, i) => (i % 3 === 2 ? v * 0.02 : v));   // a coin 0.8 mm thick at 40 mm
  thin.extent = [1, 1, 0.02];
  thin.thick = new Uint16Array(thin.light.length).fill(Math.round(0.02 * 65535));
  const { dots } = make(thin, { size: 40 });
  let out = 0;
  for (let i = 2; i < dots.xyz.length; i += 3) if (Math.abs(dots.xyz[i]) > 0.42) out++;
  assert.equal(out, 0);
  const leaf = { position: new Float32Array([-3, -3, 0, 3, -3, 0, 0, 3, 0]), index: new Uint32Array([0, 1, 2, 0, 2, 1]), lum: new Float32Array(3).fill(1) };
  leaf.normal = normals(leaf.position, leaf.index);
  assert.equal(layDots(leaf, { gapXY: 0.1, gapZ: 0.3, shells: 3, inward: 'normal' }).count, 0);
  assert.equal(checkDots(Float32Array.from([0, 0, NaN]), limits(MACHINE)).broken, 1);
});

test('deeper shells of a full 3D shape stay inside it, however thin it is', () => {
  const position = Float32Array.from([-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], (v, i) => v * (i % 3 === 2 ? 0.006 : 0.5));
  const index = Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
  const { dots, plan } = make({ kind: 'solid', extent: [1, 1, 0.012], position, index, light: new Uint8Array(8).fill(200) }, { size: 40 });
  assert.ok(plan.layers > 1 && dots.count > 1000);
  for (let i = 2; i < dots.xyz.length; i += 3) assert.ok(Math.abs(dots.xyz[i]) < 0.2401, `a dot ${Math.abs(dots.xyz[i]) - 0.24} mm outside`);
});
