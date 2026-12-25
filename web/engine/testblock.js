// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// A test piece: six small patches at rising gaps. The vendor engraves it once, finds the smallest patch without cracks or
// yellow haze, and enters the next wider gap in the machine settings. It breaks the usual limit on purpose, so the file
// runs from the widest gap to the tightest: if the glass gives way, the useful patches are already there.
// Above them, and engraved before them, six grey steps laid like a usual picture: the page shows the same six, so its view can be matched to this laser.
import { layDots } from './dots.js';
import { machineDots } from './files.js';
import { safeFor, LAYERS, PLANE, STEPS } from './auto.js';

export const GAPS = { green: [0.05, 0.06, 0.07, 0.08, 0.1, 0.12], uv: [0.03, 0.04, 0.05, 0.06, 0.07, 0.08] };

/** A square sheet of side `side`, mm, facing the viewer. */
const sheet = (x, y, side) => { const h = side / 2; return { position: new Float32Array([x - h, y - h, 0, x + h, y - h, 0, x + h, y + h, 0, x - h, y + h, 0]), index: new Uint32Array([0, 1, 2, 0, 2, 3]),
  normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), lum: new Float32Array([1, 1, 1, 1]) }; };

export function testBlock(machine) {
  const safe = safeFor(machine), gaps = GAPS[machine.type] ?? GAPS.green, side = 6, pitch = 10, ratio = safe.limitZ / safe.limitXY, runs = [], patches = [], block = [80, 50, 50];
  gaps.forEach((gap, k) => {
    const x = (k - (gaps.length - 1) / 2) * pitch, h = side / 2;
    const along = Math.ceil((gap * ratio) / PLANE - 1e-6) * PLANE;     // whole layers, as in every other file
    const d = layDots(sheet(x, 0, side), { gapXY: gap, gapZ: along / 1.001, beam: 'z', shells: 4, layerGap: 1.001, inward: 'back', plane: PLANE, seed: k + 1 });
    const all = Array.from(d.xyz);
    for (let m = 0; m <= k; m++) for (let s = 0; s < 8; s++) all.push(x - h + m * 1.1 + 0.2, -h - 1.2 - s * 0.15, 0);   // 1 to 6 marks under it
    runs.unshift(machineDots({ xyz: Float32Array.from(all) }, null, { beam: 'z', block }).xyz);
    patches.push({ marks: k + 1, gap, along: +along.toFixed(2), dots: d.count });
  });
  const step = Math.ceil((machine.limitZ * 1.02) / PLANE - 1e-6) * PLANE, steps = STEPS.map((share, k) => {
    const d = layDots(sheet((k - (STEPS.length - 1) / 2) * 11.5, 13, 8), { gapXY: machine.limitXY * 1.02, gapZ: step / 1.001, beam: 'z', shells: LAYERS.relief, layerGap: 1.001, inward: 'back', plane: PLANE, facing: true, seed: k + 1 });
    const some = Uint32Array.from(d.rank.keys()).filter((i) => d.rank[i] < share);
    runs.unshift(machineDots(d, some, { beam: 'z', block }).xyz);
    return { share, dots: some.length, front: some.length / 64 };
  });
  const xyz = new Float32Array(runs.reduce((n, r) => n + r.length, 0));
  let at = 0;
  for (const r of runs) { xyz.set(r, at); at += r.length; }
  return { xyz, patches, steps, block };
}
