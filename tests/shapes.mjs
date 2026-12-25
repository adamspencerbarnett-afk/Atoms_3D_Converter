// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Shapes and helpers the engine tests share.
import { layDots } from '../web/engine/dots.js';
import { placeShape } from '../web/engine/shape.js';
import { MACHINE, planDots, pressed } from '../web/engine/auto.js';

/** A face-like bump with a light and a dark half, as the server would send it. */
export function bump(G = 512) {
  const height = new Uint16Array(G * G), mask = new Uint8Array(G * G), light = new Uint8Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const x = (i / G - 0.5) / 0.4, y = (j / G - 0.5) / 0.48, r = x * x + y * y;
    if (r > 1) continue;
    const k = j * G + i;
    mask[k] = 1; height[k] = 65535 * Math.sqrt(1 - r); light[k] = x < 0 ? 230 : 40;
  }
  return { kind: 'relief', grid: G, box: [0.1, 0.02, 0.9, 0.98], height, mask, light };
}
export function ball(r = 0.5, n = 90) {
  const position = [], index = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i < 2 * n; i++) { const a = (i / n) * Math.PI, b = (j / n) * Math.PI; position.push(r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)); }
  for (let j = 0; j < n; j++) for (let i = 0; i < 2 * n; i++) { const a = j * 2 * n + i, b = j * 2 * n + ((i + 1) % (2 * n)); index.push(a, b, a + 2 * n, b, b + 2 * n, a + 2 * n); }
  return { kind: 'solid', extent: [1, 1, 1], position: Float32Array.from(position), index: Uint32Array.from(index), light: new Uint8Array(position.length / 3).fill(200) };
}
export function make(shape, set, machine = MACHINE) {
  const mesh = placeShape(shape, { size: set.size, depth: set.size * 0.38, width: set.width, deep: set.deep, gap: machine.limitXY * 1.1 });
  mesh.kind = shape.kind;
  const plan = planDots(mesh, { budget: 150000, block: 'auto', ...set }, machine);      // a small budget: quick tests
  if (!plan.block) return { mesh, plan };
  if (plan.shift) for (let i = 2; i < mesh.position.length; i += 3) mesh.position[i] += plan.shift;
  return { mesh, plan, dots: layDots(mesh, { ...plan, seed: 7 }) };
}
export const limits = (m, dots) => { const p = pressed(m, dots); return { gapXY: p.limitXY, gapZ: p.limitZ, beam: m.beam }; };
/** The rule in its plainest form: every pair, no search structure. */
export function slowPairs(xyz, o) {
  let bad = 0;
  for (let i = 0; i < xyz.length; i += 3) for (let j = i + 3; j < xyz.length; j += 3) {
    const dx = xyz[i] - xyz[j], dy = xyz[i + 1] - xyz[j + 1], dz = xyz[i + 2] - xyz[j + 2];
    const [across, along] = o.beam === 'y' ? [Math.hypot(dx, dz), Math.abs(dy)] : [Math.hypot(dx, dy), Math.abs(dz)];
    if (across < o.gapXY && along < o.gapZ) bad++;
  }
  return bad;
}
export const tone = { brightness: 0, contrast: 0, sculpt: 0.3, light: [-0.4, 0.5] };
