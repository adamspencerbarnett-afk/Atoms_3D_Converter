// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Makes the finished crystals of the home page: node home/make.mjs NAME SHAPE.bin '{"depth":0.33,"brightness":0.1,...}'
// It uses the app's own engine, checks every dot, and writes home/crystals/NAME-SIZE.bin.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { parseShape, placeShape } from '../web/engine/shape.js';
import { planDots, MACHINE } from '../web/engine/auto.js';
import { layDots, checkDots } from '../web/engine/dots.js';
import { shown } from '../web/engine/tone.js';
import { write } from './crystal.js';

const [name, file, json] = process.argv.slice(2), set = JSON.parse(json), here = new URL('crystals/', import.meta.url);
let b = readFileSync(file);
if (b[0] === 0x1f) b = gunzipSync(b);
const shape = parseShape(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), solid = shape.kind === 'solid';
mkdirSync(here, { recursive: true });
for (const size of [30, 50, 80]) {
  const mesh = placeShape(shape, { size, depth: size * set.depth, gap: MACHINE.limitXY * 1.1 });
  mesh.kind = shape.kind;
  const plan = planDots(mesh, { size, depth: size * set.depth, detail: 'standard', block: 'auto' }, MACHINE);
  if (plan.shift) for (let i = 2; i < mesh.position.length; i += 3) mesh.position[i] += plan.shift;
  const dots = layDots(mesh, { ...plan, seed: 7, onProgress() {} });
  const slack = 1 + plan.layers * plan.gapZ * 1.1;
  // full 3D: the back gets its own light and all its dots, for the page shows these from every side
  if (solid) for (let i = 0; i < dots.normal.length; i += 3) if (dots.normal[i + 2] < 0) { dots.normal[i] *= -1; dots.normal[i + 2] *= -1; }
  const on = shown(dots, { ...set, level: plan.level, front: plan.front, limb: solid ? 0.45 : 0 });
  const xyz = new Float32Array(on.length * 3);
  on.forEach((i, j) => xyz.set(dots.xyz.subarray(i * 3, i * 3 + 3), j * 3));
  const check = checkDots(xyz, { gapXY: MACHINE.limitXY, gapZ: MACHINE.limitZ, beam: MACHINE.beam, block: plan.block });
  if (check.tooClose || check.broken || check.wall < MACHINE.wall) throw new Error(`${name} at ${size} mm is not safe.`);
  const head = { block: plan.block, count: on.length, gap: +plan.gapXY.toFixed(3), front: Math.round(plan.front * 10) / 10, ...(solid && { slack: +slack.toFixed(2) }) };
  const packed = gzipSync(write(head, xyz), { level: 9 });
  writeFileSync(new URL(`${name}-${size}.bin`, here), packed);
  console.log(name, size, head, `${Math.round(packed.length / 1024)} KB`);
}
