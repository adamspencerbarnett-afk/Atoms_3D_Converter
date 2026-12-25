// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The Dot count and Skin thickness controls: what they do to the dots, and that neither can make a file unsafe by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE, SAFE, DOTS, LAYERS, past, pressed } from '../web/engine/auto.js';
import { checkDots } from '../web/engine/dots.js';
import { ball, bump, make, limits } from './shapes.mjs';

const uv = { ...MACHINE, type: 'uv', ...SAFE.uv };
test('dot count past the safe mark: closer dots only with the limits off, always apart by what they were laid with, and reported', () => {
  for (const m of [MACHINE, uv]) for (const dots of [1.2, DOTS.most]) {
    assert.equal(pressed(m, dots), m, 'limits on: the mark is the end');
    assert.equal(make(bump(), { size: 16, dots }, m).plan.gapXY, make(bump(), { size: 16 }, m).plan.gapXY);
    const free = { ...m, free: true }, usual = make(bump(), { size: 16 }, free), more = make(bump(), { size: 16, dots, budget: 3e6 }, free), k = 1 / (2 - dots) ** 2;
    const c = checkDots(more.dots.xyz, { ...limits(free, dots), block: more.plan.block });
    assert.ok(c.tooClose === 0 && c.wall >= m.wall - 1e-3 && more.dots.clipped === 0, JSON.stringify(c));
    assert.ok(more.dots.count > 0.8 * k * usual.dots.count, `${usual.dots.count} -> ${more.dots.count}`);
    assert.deepEqual(past(free, { ...more.plan, wall: c.wall }), dots > 1.2 ? ['across', 'along'] : past(free, { ...more.plan, wall: c.wall }));
    assert.deepEqual(past(free, { ...usual.plan, wall: c.wall }), []);
  }
});
for (const [name, shape] of [['relief', bump()], ['solid', ball()]]) test(`skin thickness, ${name}: more layers mean deeper and more dots, never closer ones, and as deep in a standing crystal`, () => {
  const kept = {};
  for (const beam of ['z', 'y']) {
    const m = { ...MACHINE, beam }, made = [1, 2, 4].map((layers) => make(shape, { size: 16, layers, budget: 2e6 }, m)), n = made.map((r) => r.dots.count);
    assert.ok(n[0] < 0.7 * n[1] && n[1] < 0.8 * n[2], `${beam}: ${n}`);
    for (const [i, { dots, plan }] of made.entries()) {
      const c = checkDots(dots.xyz, { ...limits(m), block: plan.block });
      assert.ok(c.tooClose === 0 && c.wall >= m.wall - 1e-3 && dots.clipped === 0, `${beam} ${i}: ${JSON.stringify(c)}`);
      assert.equal(plan.layers, [1, 2, 4][i]);
      assert.equal(dots.inner.some((v) => v), i > 0, 'one layer has nothing under the surface');
      if (i) assert.ok(Math.abs(n[i] / (kept[i] ??= n[i]) - 1) < 0.35, `${plan.layers} layers: ${kept[i]} dots lying, ${n[i]} standing`);
    }
  }
});
test('skin: every dot of a full figure lies in its skin, and by default the middle stays clear', () => {
  const r = 10;
  for (const beam of ['z', 'y']) for (const layers of [null, 1, 3]) {
    const { dots, plan } = make(ball(), { size: 2 * r, layers, budget: 2e6 }, { ...MACHINE, beam });
    assert.equal(plan.layers, layers ?? LAYERS.solid);
    let on = 0;
    for (let i = 0; i < dots.count; i++) {
      const deep = r - Math.hypot(...dots.xyz.subarray(i * 3, i * 3 + 3));
      assert.ok(deep < plan.skin + 0.05 && deep > -0.05, `${deep} mm deep, the skin is ${plan.skin} mm`);
      if (!dots.inner[i]) { on++; assert.ok(Math.abs(deep) < 0.05, `a dot of the outer layer is ${deep} mm deep`); }
    }
    assert.ok(on > 0.25 * dots.count, `${on} of ${dots.count} dots on the surface`);
  }
});
