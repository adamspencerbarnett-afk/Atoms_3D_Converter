// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The ready-made crystals of the home page: every file opens, holds what it says, and keeps the safe gaps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pack, unpack, read, STEP } from '../home/crystal.js';
import { checkDots } from '../web/engine/dots.js';
import { MACHINE } from '../web/engine/auto.js';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), all = (k) => [...page.matchAll(new RegExp(`data-${k}="(\\w+)"`, 'g'))].map((m) => m[1]);

test('packed dots come back where they were', () => {
  const xyz = Float32Array.from({ length: 3000 }, (_, i) => Math.sin(i * 12.9898) * 60), back = unpack(pack(xyz));
  const key = (a) => Array.from({ length: a.length / 3 }, (_, i) => [0, 1, 2].map((k) => Math.round(a[i * 3 + k] / STEP)).join()).sort();
  assert.deepEqual(key(back), key(xyz));
});

for (const name of all('example')) for (const size of all('size')) test(`the ready-made ${name} at ${size} mm is safe`, () => {
  const c = read(gunzipSync(readFileSync(new URL(`../home/crystals/${name}-${size}.bin`, import.meta.url))));
  assert.equal(c.xyz.length / 3, c.count);
  assert.ok(c.count > 5000);
  let [lo, hi] = [Infinity, -Infinity];
  for (let i = 0; i < c.xyz.length; i++) if (i % 3 < 2) { lo = Math.min(lo, c.xyz[i]); hi = Math.max(hi, c.xyz[i]); }
  assert.ok(Math.abs(hi - lo - size) < 1, `${hi - lo} mm across`);
  // packing rounds to 0.004 mm, so two dots can come 0.006 mm nearer than they are in a real file
  const k = checkDots(c.xyz, { gapXY: MACHINE.limitXY - 0.006, gapZ: MACHINE.limitZ - 0.004, beam: 'z', block: c.block });
  assert.equal(k.tooClose, 0);
  assert.ok(k.wall >= MACHINE.wall - STEP);
});
