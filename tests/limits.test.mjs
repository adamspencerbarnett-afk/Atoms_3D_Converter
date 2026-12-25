// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Safe limits for older (green) and newer (UV) lasers, and what happens when the user turns them off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE, SAFE, held, past } from '../web/engine/auto.js';
import { checkDots } from '../web/engine/dots.js';
import { ball, bump, make, limits } from './shapes.mjs';

const uv = { ...MACHINE, type: 'uv', ...SAFE.uv };
test('with the safe limits on, nothing goes below them; wider stays as it is', () => {
  for (const type of ['green', 'uv']) {
    const low = held({ ...MACHINE, type, limitXY: 0.03, limitZ: 0.04, wall: 1 }), wide = held({ ...MACHINE, type, limitXY: 0.2, limitZ: 0.4, wall: 9 });
    for (const k of ['limitXY', 'limitZ', 'wall']) assert.equal(low[k], SAFE[type][k]);
    assert.deepEqual([wide.limitXY, wide.limitZ, wide.wall], [0.2, 0.4, 9]);
  }
  assert.equal(held({ ...uv, free: true, limitXY: 0.03 }).limitXY, 0.03);
});
for (const [name, shape] of [['relief', bump()], ['solid', ball()]]) test(`UV laser, ${name}: closer dots than the green one, all inside the UV limits`, () => {
  for (const beam of ['z', 'y']) {
    const m = { ...uv, beam }, { dots, plan } = make(shape, { size: 13, budget: 800000 }, m), c = checkDots(dots.xyz, { ...limits(m), block: plan.block });
    assert.ok(c.count > 1000 && c.tooClose === 0 && !c.broken && c.wall >= SAFE.uv.wall - 1e-3, `${beam}: ${JSON.stringify(c)}`);
    assert.deepEqual(past(m, { ...plan, wall: c.wall }), []);
    assert.ok(plan.front > 0.5 / plan.gapXY ** 2, 'dots on each square millimetre of the front: the light on screen goes by it');
    assert.ok(checkDots(dots.xyz, { ...limits({ ...MACHINE, type: 'green', ...SAFE.green, beam }), block: plan.block }).tooClose > 0, 'closer than a green laser may go');
  }
});
test('limits off: dots go closer, keep the gap the user chose, and are reported', () => {
  const m = { ...uv, free: true, limitXY: 0.03, limitZ: 0.04 }, { dots, plan } = make(bump(), { size: 11 }, m);
  const own = checkDots(dots.xyz, { ...limits(m), block: plan.block });
  assert.ok(plan.gapXY < SAFE.uv.limitXY && own.tooClose === 0);
  assert.deepEqual(past(m, { ...plan, wall: own.wall }), ['across', 'along']);
  assert.ok(checkDots(dots.xyz, { ...limits(uv), block: plan.block }).tooClose > 1000);
  assert.deepEqual(past(m, { gapXY: SAFE.uv.limitXY, gapZ: SAFE.uv.limitZ, wall: 2 }), ['wall']);
});
