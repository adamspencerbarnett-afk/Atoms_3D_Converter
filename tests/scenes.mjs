// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Objects in a crystal, laid as the worker does it: shared by the scene tests.
import assert from 'node:assert/strict';
import { MACHINE } from '../web/engine/auto.js';
import { footprint } from '../web/engine/shape.js';
import { layDots, checkDots } from '../web/engine/dots.js';
import { surfaceOf, ready, settle, placed, roomOf, safeRoom, seat } from '../web/engine/scene.js';
import { bump, ball, limits } from './shapes.mjs';

export const BLOCK = [50, 50, 50], FULL = { size: 20, depth: 0.38, width: 1, deep: 1, turn: 0, dots: 0.5, layers: null, budget: 120000 };
export const face = bump(), round = ball();
for (const s of [face, round]) s.foot = footprint(s);
/** One object, laid as the worker does it. */
export function lay(shape, set = {}, at = [0, 0, 0], machine = MACHINE, block = BLOCK) {
  const s = { ...FULL, ...set }, { mesh, plan, want } = ready(surfaceOf(shape, s, machine.limitXY * 1.1), s, block, machine), made = settle(layDots(mesh, want), mesh, plan, s, machine);
  return { ...made, shape, s, at: seat(roomOf(shape, s, machine), at, safeRoom(block, machine)), gapXY: plan.gapXY, gapZ: plan.gapZ, skin: plan.skin };
}
export const all = (items, machine = MACHINE) => { const p = items.map((o) => placed(o, machine.beam)); return Float32Array.from(p.flatMap((v) => [...v])); };
export const span = ({ xyz }, k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < xyz.length; i += 3) { lo = Math.min(lo, xyz[i]); hi = Math.max(hi, xyz[i]); } return [lo, hi]; };
export function safe(items, machine = MACHINE, block = BLOCK) {
  const xyz = all(items, machine), c = checkDots(xyz, { ...limits(machine), block });
  assert.equal(c.tooClose, 0);
  assert.ok(c.broken === 0 && c.wall >= machine.wall - 1e-3, `${c.wall} mm to the glass`);
  return xyz;
}
