// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Run all: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE, blockFor, maxSize, fits, largest } from '../web/engine/auto.js';
import { bump, make } from './shapes.mjs';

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
    const s = maxSize(bump(), 0.38, choice), { plan, dots } = make(bump(), { size: s, block: choice });
    assert.ok(plan.block && fits([1, 1, 1], plan.block, MACHINE) && dots.clipped === 0, `${choice}: ${s} mm`);
  }
});
