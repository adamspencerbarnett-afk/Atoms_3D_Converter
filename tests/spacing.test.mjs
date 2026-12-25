// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Run all: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE, blockFor, maxSize, fits, largest } from '../web/engine/auto.js';
import { checkDots } from '../web/engine/dots.js';
import { ball, bump, limits, make } from './shapes.mjs';

test('the expected number of dots is about right, so the detail budget holds', () => {
  for (const size of [30, 60]) { const { dots, plan } = make(bump(), { size }); assert.ok(Math.abs(dots.count / plan.expected - 1) < 0.2, `${size}: ${dots.count} laid, ${plan.expected} expected`); }
  const small = make(bump(), { size: 20 }).plan, large = make(bump(), { size: 130 }).plan;
  assert.ok(Math.abs(small.gapXY - 0.099) < 1e-9, 'small models use the safe gap, never less');
  assert.ok(large.gapXY > small.gapXY && large.widened);
});
test('blocks: the smallest that fits, the margin kept, a tall machine used standing', () => {
  assert.deepEqual(blockFor([35, 60, 15], 'auto'), [50, 80, 50]);
  const tall = { ...MACHINE, area: [70, 70, 150] };
  assert.equal(blockFor([35, 60, 15], 'auto', tall), null);
  assert.deepEqual(blockFor([35, 60, 15], 'auto', { ...tall, beam: 'y' }), [50, 80, 50]);
  assert.deepEqual(largest({ ...tall, beam: 'y' }), [70, 150, 70]);
  for (const choice of ['auto', [50, 80, 50]]) {
    const s = maxSize(bump(), { depth: 0.38 }, choice), { plan, dots } = make(bump(), { size: s, block: choice });
    assert.ok(plan.block && fits([1, 1, 1], plan.block, MACHINE) && dots.clipped === 0, `${choice}: ${s} mm`);
  }
});
test('width and depth change only their own direction, and the dots keep the safe gap', () => {
  const across = (d) => [0, 1, 2].map((a) => { let lo = 1e9, hi = -1e9; for (let i = a; i < d.xyz.length; i += 3) { lo = Math.min(lo, d.xyz[i]); hi = Math.max(hi, d.xyz[i]); } return [lo, hi]; });
  for (const [shape, set] of [[bump(), { width: 1.6 }], [bump(), { width: 0.5 }], [ball(), { width: 1.5 }], [ball(), { deep: 1.7 }], [ball(), { width: 0.6, deep: 0.5 }]]) {
    const was = across(make(shape, { size: 25 }).dots), { dots, plan, mesh } = make(shape, { size: 25, ...set }), now = across(dots), by = [set.width ?? 1, 1, set.deep ?? 1];
    for (const a of shape.kind === 'solid' ? [0, 1, 2] : [0, 1]) {
      assert.ok(Math.abs((now[a][1] - now[a][0]) / (was[a][1] - was[a][0]) - by[a]) < 0.04, `${JSON.stringify(set)} axis ${a}`);
      assert.ok(Math.abs(now[a][0] + now[a][1]) < 0.6, 'grows evenly to both sides');
      assert.ok(now[a][1] - now[a][0] <= mesh.extent[a] + 0.01);
    }
    assert.equal(checkDots(dots.xyz, { ...limits(MACHINE), block: plan.block }).tooClose, 0);
  }
});
test('seen from the side, the dots do not stand in rows', () => {
  // the positions along the beam in thin slices of height: a step that repeats shows as a peak (random places give about 1)
  const rows = ({ xyz }) => {
    const slices = new Map();
    for (let i = 0; i < xyz.length; i += 3) { const k = Math.floor(xyz[i + 1] / 0.2); if (!slices.has(k)) slices.set(k, []); slices.get(k).push(xyz[i + 2]); }
    const full = [...slices.values()].filter((s) => s.length > 60);
    assert.ok(full.length > 20);
    let most = 0;
    for (let f = 1.5; f < 8; f += 0.1) {
      let sum = 0;
      for (const s of full) { let c = 0, d = 0; for (const z of s) { c += Math.cos(2 * Math.PI * f * z); d += Math.sin(2 * Math.PI * f * z); } sum += (c * c + d * d) / s.length; }
      most = Math.max(most, sum / full.length);
    }
    return most;
  };
  for (const [name, shape] of [['solid', ball()], ['relief', bump()]]) { const n = rows(make(shape, { size: 30, detail: 'standard' }).dots); assert.ok(n < 4, `${name}: row strength ${n.toFixed(1)}`); }
});
