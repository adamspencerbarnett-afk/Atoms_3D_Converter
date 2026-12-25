// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// A helper of the engine: a thread of its own that fills strips of the surface or checks a set of dots.
import { take, buffers, checkDots } from './dots.js';

let strips = [];
onmessage = ({ data: { check, jobs, fresh } }) => {
  try {
    if (check) { postMessage({ made: checkDots(check.xyz, check.o) }); return; }
    if (fresh) strips = [];                                   // what an outdated wish left behind
    const made = jobs.map((job) => take(strips, job));
    postMessage({ made }, buffers(made));
  } catch (e) { postMessage({ error: String(e) }); }
};
