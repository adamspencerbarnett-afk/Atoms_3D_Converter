// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Makes the finished crystals of the home page: node home/make.mjs NAME SHAPE.bin '{"depth":0.33,"brightness":0.04}' [SIZE ...]
// It uses the app's own engine, checks every dot, and writes home/crystals/NAME-SIZE.bin.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { parseShape, placeShape } from '../web/engine/shape.js';
import { planDots, fillFor, DOTS, MACHINE } from '../web/engine/auto.js';
import { addMarks } from '../web/engine/marks.js';
import { layDots, checkDots } from '../web/engine/dots.js';
import { shown, bothSides } from '../web/engine/tone.js';
import { write } from './crystal.js';

const [name, file, json, ...sizes] = process.argv.slice(2), set = JSON.parse(json), here = new URL('crystals/', import.meta.url);
let b = readFileSync(file);
if (b[0] === 0x1f) b = gunzipSync(b);
const shape = addMarks(parseShape(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))), solid = shape.kind === 'solid';
mkdirSync(here, { recursive: true });
// the light the app starts with (START and LOOK in web/app.js)
const light = { contrast: solid ? 1 : 0.4, sculpt: solid ? 1 : 0.4, light: [-0.4, 0.5], detail: 1, sharp: 1, texture: 0.6, folds: 0.5, limb: solid ? 0.45 : 0, fill: fillFor(DOTS.start), ...set };
for (const size of sizes.length ? sizes.map(Number) : [30, 50, 80]) {
  const mesh = placeShape(shape, { size, depth: size * set.depth, gap: MACHINE.limitXY });
  mesh.kind = shape.kind;
  const plan = planDots(mesh, { block: 'auto' }, MACHINE);
  if (plan.shift) for (let i = 2; i < mesh.position.length; i += 3) mesh.position[i] += plan.shift;
  const dots = layDots(mesh, { ...plan, seed: 7, onProgress() {} });
  const slack = 1 + plan.skin;
  if (solid) bothSides(dots);
  const on = shown(dots, { ...light, level: plan.level, front: plan.front, dense: plan.dense });
  const xyz = new Float32Array(on.length * 3);
  on.forEach((i, j) => xyz.set(dots.xyz.subarray(i * 3, i * 3 + 3), j * 3));
  const check = checkDots(xyz, { gapXY: MACHINE.limitXY, gapZ: MACHINE.limitZ, beam: MACHINE.beam, block: plan.block });
  if (check.tooClose || check.broken || check.wall < MACHINE.wall) throw new Error(`${name} at ${size} mm is not safe.`);
  const head = { block: plan.block, count: on.length, gap: +plan.gapXY.toFixed(3), front: Math.round(plan.front * 10) / 10, slack: +slack.toFixed(2) };
  const packed = gzipSync(write(head, xyz), { level: 9 });
  writeFileSync(new URL(`${name}-${size}.bin`, here), packed);
  console.log(name, size, head, `${Math.round(packed.length / 1024)} KB`);
}
