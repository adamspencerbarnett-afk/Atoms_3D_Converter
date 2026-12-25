// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Run all: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDots } from '../web/engine/dots.js';
import { MACHINE } from '../web/engine/auto.js';
import { bump, make, limits } from './shapes.mjs';

test('at every size, standing, no two dots are closer than the limit and none is near the glass', () => {
  const beam = 'y';
  for (const size of [15, 30, 60, 110]) {
    const m = { ...MACHINE, beam }, { dots, plan } = make(bump(), { size }, m);
    const c = checkDots(dots.xyz, { ...limits(m), block: plan.block });
    assert.ok(dots.count > 1000, `${beam} ${size}: ${dots.count} dots`);
    assert.equal(c.tooClose, 0, `${beam} ${size}`);
    assert.ok(c.closest === null || c.closest >= 1.01, `${beam} ${size}: ${c.closest}`);
    assert.ok(c.wall >= MACHINE.wall - 1e-3 && dots.clipped === 0, `${beam} ${size}: wall ${c.wall}, clipped ${dots.clipped}`);
  }
});
