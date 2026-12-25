// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// A test piece: six small patches at rising gaps. The vendor engraves it once, finds the smallest patch without cracks or
// yellow haze, and enters the next wider gap in the machine settings. It breaks the usual limit on purpose, so the file
// runs from the widest gap to the tightest: if the glass gives way, the useful patches are already there.
import { layDots } from './dots.js';
import { machineDots } from './files.js';
import { safeFor, PLANE } from './auto.js';

export const GAPS = { green: [0.07, 0.08, 0.09, 0.1, 0.12, 0.14], uv: [0.04, 0.05, 0.06, 0.07, 0.08, 0.1] };

export function testBlock(machine) {
  const safe = safeFor(machine), gaps = GAPS[machine.type] ?? GAPS.green, side = 6, pitch = 10, ratio = safe.limitZ / safe.limitXY, runs = [], patches = [], block = [80, 50, 50];
  gaps.forEach((gap, k) => {
    const x = (k - (gaps.length - 1) / 2) * pitch, h = side / 2;
    const mesh = { position: new Float32Array([x - h, -h, 0, x + h, -h, 0, x + h, h, 0, x - h, h, 0]), index: new Uint32Array([0, 1, 2, 0, 2, 3]),
      normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), lum: new Float32Array([1, 1, 1, 1]) };
    const along = Math.ceil((gap * ratio) / PLANE - 1e-6) * PLANE;     // whole layers, as in every other file
    const d = layDots(mesh, { gapXY: gap, gapZ: along / 1.001, beam: 'z', shells: 4, layerGap: 1.001, inward: 'back', plane: PLANE, seed: k + 1 });
    const all = Array.from(d.xyz);
    for (let m = 0; m <= k; m++) for (let s = 0; s < 8; s++) all.push(x - h + m * 1.1 + 0.2, -h - 1.2 - s * 0.15, 0);   // 1 to 6 marks under it
    const xyz = Float32Array.from(all), pick = Uint32Array.from({ length: xyz.length / 3 }, (_, i) => i);
    runs.unshift(machineDots({ xyz }, pick, { beam: 'z', origin: machine.origin, block }).xyz);   // always lies on its back
    patches.push({ marks: k + 1, gap, along: +along.toFixed(2), dots: d.count });
  });
  const xyz = new Float32Array(runs.reduce((n, r) => n + r.length, 0));
  let at = 0;
  for (const r of runs) { xyz.set(r, at); at += r.length; }
  return { xyz, patches, block };
}
