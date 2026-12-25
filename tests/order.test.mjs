// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The order of a relief's dots (order.js): evenly spread as seen from the front, however many show, and the very same dots.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE, SAFE, LAYERS } from '../web/engine/auto.js';
import { layDots, rng } from '../web/engine/dots.js';
import { evenly } from '../web/engine/order.js';
import { bump, make } from './shapes.mjs';

/** How uneven the dots look from the front in squares of a few dots: 1 = random, 0 = a grid. */
function sandy(xyz, count, side) {
  const cells = new Map();
  for (let i = 0; i < count; i++) { const x = xyz[i * 3], y = xyz[i * 3 + 1]; if (Math.hypot(x, y) < 4) { const k = `${Math.floor(x / side)} ${Math.floor(y / side)}`; cells.set(k, (cells.get(k) ?? 0) + 1); } }
  const inside = []; for (let a = Math.ceil(-2.8 / side); a < 2.8 / side - 1; a++) for (let b = Math.ceil(-2.8 / side); b < 2.8 / side - 1; b++) inside.push(cells.get(`${a} ${b}`) ?? 0);
  const mean = inside.reduce((s, v) => s + v, 0) / inside.length;
  return inside.reduce((s, v) => s + (v - mean) ** 2, 0) / inside.length / mean;
}
test('the dots of several layers look evenly spread from the front, whatever share of them shows', () => {
  for (const [type, layers] of [['uv', null], ['green', null], ['uv', 5]]) {
    const m = { ...MACHINE, type, ...SAFE[type] }, { mesh, plan, dots } = make(bump(), { size: 14, layers }, m), plain = layDots(mesh, { ...plan, seed: 7, facing: false });
    assert.equal(plan.layers, layers ?? LAYERS.relief);
    for (const share of [0.1, 0.25, 0.45]) {
      const n = Math.floor(dots.count * share), side = Math.sqrt((12 * Math.PI * 6 * 6.7) / n / 2), now = sandy(dots.xyz, n, side), was = sandy(plain.xyz, n, side);
      assert.ok(now < 0.35 && now < 0.75 * was, `${type} ${plan.layers} ${share}: ${now.toFixed(2)}, without it ${was.toFixed(2)}`);
    }
    const all = (d) => { const s = []; for (let i = 0; i < d.xyz.length; i += 3) s.push(`${d.xyz[i]} ${d.xyz[i + 1]} ${d.xyz[i + 2]} ${d.inner[i / 3]}`); return s.sort(); };
    assert.deepEqual(all(dots), all(plain));
    assert.ok(dots.rank.every((v, i) => !i || v > dots.rank[i - 1]));
  }
});
test('every dot comes exactly once, also when there are none, one, or many in one place', () => {
  for (const xyz of [[], [1, 2, 3], Array(300).fill(4)]) assert.deepEqual([...evenly(Float32Array.from(xyz), 0.05, rng(1))].sort((a, b) => a - b), Array.from({ length: xyz.length / 3 }, (_, i) => i));
});
