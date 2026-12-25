// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The engine's helpers: as many threads as the computer can spare. Without any (an old browser, a small computer) the engine does the work itself, with the same dots.
import { laying, take, buffers, checkDots } from './dots.js';

const MOST = 12;
let hands = null;                                             // [] = none to be had
function crew() {
  if (hands) return hands;
  const n = Math.min(MOST, (navigator.hardwareConcurrency || 2) - 2);
  const hand = () => { const w = new Worker(new URL('hand.js', import.meta.url), { type: 'module' }); w.onerror = () => { w.lost = true; w.no?.(new Error('A helper stopped.')); }; return w; };
  try { hands = n < 2 ? [] : Array.from({ length: n }, hand); } catch { hands = []; }
  return hands;
}
export const helpers = () => crew().length;
function ask(w, message, move) {
  const answer = (w.busy ?? Promise.resolve()).then(() => new Promise((yes, no) => {
    if (w.lost) { no(new Error('A helper stopped.')); return; }
    w.no = no;
    w.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : yes(data.made));
    w.postMessage(message, move);
  }));
  w.busy = answer.catch(() => {});
  return answer;
}

const { port1, port2 } = new MessageChannel(), rests = [];
port1.onmessage = () => rests.shift()?.();
/** Lets waiting messages in: a newer wish, for one. */
export const rest = () => new Promise((r) => { rests.push(r); port2.postMessage(0); });

/** layDots by many hands. `stale()`: is the answer no longer wanted? Then the work stops at once and null comes back. */
export async function layTogether(mesh, { onProgress, ...o }, stale = () => false) {
  const work = laying(mesh, o), own = [];
  let step = work.next(), fresh = true;
  while (!step.done) {
    const { jobs, share } = step.value, team = jobs.length > 1 || !fresh ? crew() : [];
    onProgress?.(share);
    let made;
    if (team.length) {
      const lists = team.map(() => []);
      jobs.forEach((job) => lists[(job.at >> 1) % team.length].push(job));      // the same hand for the same strip every time
      const all = await Promise.all(team.map((w, i) => (fresh || lists[i].length ? ask(w, { jobs: lists[i], fresh }, buffers(lists[i].filter((j) => j.begin).map((j) => j.begin.mesh))) : [])));
      const next = team.map(() => 0);
      made = jobs.map((job) => { const i = (job.at >> 1) % team.length; return all[i][next[i]++]; });
      fresh = false;
    } else {
      made = jobs.map((job) => take(own, job));
      await rest();
    }
    if (stale()) return null;
    step = work.next(made);
  }
  onProgress?.(1);
  return step.value;
}

/** checkDots on a helper, while this thread goes on. */
export function checkAside(xyz, o) {
  const w = crew()[0], here = () => checkDots(xyz, o);
  if (!w || xyz.length < 60000) return Promise.resolve().then(here);
  const copy = xyz.slice();
  return ask(w, { check: { xyz: copy, o } }, [copy.buffer]).catch(here);
}
/** A helper failed: work without them from now on. */
export function alone() { for (const w of hands ?? []) w.terminate(); hands = []; }
