// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// A large surface is laid in strips by several helpers: whoever does them, the dots are the same, and no border shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE, planDots } from '../web/engine/auto.js';
import { layDots, laying, take, checkDots } from '../web/engine/dots.js';
import { placeShape } from '../web/engine/shape.js';
import { bump, ball, limits } from './shapes.mjs';

function placed(shape, size, machine = MACHINE) {
  const mesh = placeShape(shape, { size, depth: size * 0.3, gap: machine.limitXY * 1.1 });
  mesh.kind = shape.kind;
  const plan = planDots(mesh, { size, block: 'auto', budget: 260000 }, machine);
  return { mesh, plan: { ...plan, seed: 7 } };
}

test('the same dots, whether one or many helpers lay them', () => {
  for (const [shape, size] of [[bump(), 46], [ball(), 34]]) {
    const { mesh, plan } = placed(shape, size), whole = layDots(mesh, plan), work = laying(mesh, plan), hands = Array.from({ length: 5 }, () => []);
    let step = work.next(), most = 0;
    while (!step.done) {
      const { jobs } = step.value, back = [];
      most = Math.max(most, jobs.length);
      for (let i = jobs.length - 1; i >= 0; i--) back[i] = structuredClone(take(hands[jobs[i].at % 5], structuredClone(jobs[i])));      // last one first, as threads may
      step = work.next(back);
    }
    assert.ok(most > 5, `${most} strips`);
    assert.deepEqual(step.value.xyz, whole.xyz);
    assert.deepEqual(step.value.rank, whole.rank);
    assert.deepEqual(step.value.inner, whole.inner);
  }
});

test('no border between strips shows: as many dots there as anywhere', () => {
  for (const beam of ['z', 'y']) {
    const m = { ...MACHINE, beam }, { mesh, plan } = placed(bump(), 46, m), dots = layDots(mesh, plan), first = laying(mesh, plan).next().value.jobs, axis = first[0].begin.o.axis;
    const ends = [...new Set(first.flatMap(({ begin: { o } }) => [o.from, o.to]).filter(Number.isFinite))], c = checkDots(dots.xyz, { ...limits(m), block: plan.block });
    assert.ok(ends.length > 4);
    assert.equal(c.tooClose, 0);
    const near = (shift, top) => { let n = 0; for (let i = 0; i < dots.count; i++) if (dots.rank[i] < top) { const v = dots.xyz[i * 3 + axis]; if (ends.some((e) => Math.abs(v - e - shift) < 0.2)) n++; } return n; };
    for (const top of [1, 0.2]) {
      const beside = (near(0.8, top) + near(-0.8, top)) / 2, k = near(0, top) / beside;
      assert.ok(Math.abs(k - 1) < (top === 1 ? 0.04 : 0.09), `${beam} ${top}: ${k.toFixed(3)}`);
    }
  }
});
