// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Several objects in one crystal: together they keep every gap and the clear distance to the glass, wherever they are put.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINE, PLANE } from '../web/engine/auto.js';
import { checkDots } from '../web/engine/dots.js';
import { compose, roomOf, safeRoom, seat } from '../web/engine/scene.js';
import { limits, slowPairs } from './shapes.mjs';
import { BLOCK, face, round, lay, all, safe } from './scenes.mjs';

test('objects through each other: every gap holds, only dots near another object go, the first keeps all', () => {
  for (const machine of [MACHINE, { ...MACHINE, beam: 'y' }]) {
    const a = lay(round, {}, [0, 0, 0], machine), b = lay(face, { size: 26 }, [3, 2, 4], machine), c = lay(round, { size: 15, turn: 40 }, [-6, 0, 3], machine), items = [a, b, c];
    const before = checkDots(all(items, machine), { ...limits(machine), block: BLOCK }), found = compose(items, { block: BLOCK, machine }), xyz = safe(items, machine);
    assert.ok(before.tooClose > 100, 'without it they would be too close');
    assert.equal(found[0].out, 0);
    assert.ok(found[1].out > 50 && found[1].out < 0.35 * b.dots.count && found[2].out > 50, JSON.stringify(found));
    assert.ok(found.every((f) => f.off === 0));
    assert.equal(xyz.length / 3 + found[1].out + found[2].out, a.dots.count + b.dots.count + c.dots.count);
    if (machine === MACHINE) assert.equal(slowPairs(xyz.slice(0, 12000), { gapXY: MACHINE.limitXY, gapZ: MACHINE.limitZ, beam: 'z' }), 0);
  }
});
test('objects apart: nothing goes, and moving one needs no new dots: they stay on the layers of the machine', () => {
  const a = lay(round, { size: 15 }, [-13, 0, 0]), b = lay(face, { size: 15 }, [13, 0, 0]);
  for (const to of [[13, 0, 0], [11.37, -4.111, 9.013], [99, 99, -99]]) {
    b.at = seat(roomOf(face, b.s, MACHINE), to, safeRoom(BLOCK, MACHINE));
    assert.deepEqual(compose([a, b], { block: BLOCK, machine: MACHINE }), [{ out: 0, off: 0 }, { out: 0, off: 0 }]);
    const xyz = safe([a, b]);
    for (let i = 2; i < xyz.length; i += 3) assert.ok(Math.abs(xyz[i] / PLANE - Math.round(xyz[i] / PLANE)) < 1e-3, `${xyz[i]} mm is between two layers`);
  }
});
test('the numbers written into the file keep every gap too: dots lie on whole thousandths of a millimetre before their gaps are checked', () => {
  for (const machine of [MACHINE, { ...MACHINE, beam: 'y' }]) {
    const items = [lay(round, {}, [0, 0, 0], machine), lay(face, { size: 26 }, [3, 2, 4], machine), lay(face, { size: 24, turn: 25 }, [-4, -3, 6], machine)];
    compose(items, { block: BLOCK, machine });
    const xyz = all(items, machine), written = xyz.map((v) => +v.toFixed(3));
    assert.ok(xyz.every((v, i) => Math.abs(v - written[i]) < 1e-5), 'a dot moves when it is written');
    assert.equal(checkDots(written, { ...limits(machine), block: BLOCK }).tooClose, 0);
  }
});
