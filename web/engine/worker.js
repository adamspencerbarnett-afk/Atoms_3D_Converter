// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The engine's own thread: holds the shape and its dots, so the page never stops moving while dots are laid.
import { parseShape, placeShape } from './shape.js';
import { addMarks } from './marks.js';
import { planDots, pressed, safeFor, past, MACHINE } from './auto.js';
import { layDots, checkDots } from './dots.js';
import { shown, hiddenDots, bothSides } from './tone.js';
import { machineDots, plyFile, spanOf, FILES } from './files.js';
import { testBlock } from './testblock.js';

let shape = null, laid = null, wanted = 0;
const pause = () => new Promise((r) => setTimeout(r));

/** Surface at its real size -> safe dots, centred in the block. */
function lay(o, machine, tell) {
  const mesh = placeShape(shape, { size: o.size, depth: o.depth, width: o.width, deep: o.deep, gap: machine.limitXY * 1.1 });
  mesh.kind = shape.kind;
  const plan = planDots(mesh, o, machine);
  if (!plan.block) return { plan };
  if (plan.shift) for (let i = 2; i < mesh.position.length; i += 3) mesh.position[i] += plan.shift;
  const dots = layDots(mesh, { ...plan, seed: 7, onProgress: tell });
  // the page gets light values as whole numbers: round them here, so the file picks exactly the dots the page shows
  dots.normal = dots.normal.map((v) => Math.round(v * 127) / 127);
  dots.lum = dots.lum.map((v) => Math.round(v * 255) / 255);
  if (mesh.kind === 'solid') bothSides(dots).hidden = hiddenDots(dots, 4 * plan.gapXY, 1 + plan.skin);
  return { plan, dots, mesh };
}

const jobs = {
  shape({ buffer }) {
    shape = addMarks(parseShape(buffer));
    laid = null;
    const { kind, box, extent, facts, views } = shape;
    return { kind, box, extent, facts, views };
  },
  async lay({ settings, machine, draft }, id, tell) {
    laid = null;                                              // never save dots of an earlier size
    if (draft) {                                              // a quick thin version first, the real one right behind it
      const q = lay({ ...settings, dots: Math.min(1, settings.dots), budget: 300000 }, { ...machine, limitXY: machine.limitXY * 2.4, limitZ: machine.limitZ * 2.4 }, () => {});
      if (q.dots) postMessage({ id, draft: true, ...send(q) });
      await pause();
      if (wanted !== id) return null;                         // a newer wish came in meanwhile
    }
    const r = lay(settings, machine, tell);
    if (!r.dots) return { plan: r.plan };
    const tight = pressed(machine, settings.dots);            // past the safe mark the dots are held to the closer gaps they were laid with
    laid = { ...r, settings, machine: tight };
    const check = checkDots(r.dots.xyz, { gapXY: tight.limitXY, gapZ: tight.limitZ, beam: machine.beam, block: r.plan.block });
    return { ...send(r), check: { ...check, clipped: r.dots.clipped } };
  },
  count({ tone }) {
    return { shown: laid ? shown(laid.dots, tone).length : 0 };
  },
  file({ tone, format }) {
    if (!laid) throw new Error('There are no dots yet.');
    const { dots, plan, machine } = laid, o = { beam: machine.beam, origin: machine.origin, block: plan.block };
    const m = machineDots(dots, shown(dots, tone), o);
    // measured on the numbers that go into the file (3 decimals), in the machine's axes
    const rounded = m.xyz.map((v) => Math.round(v * 1e3) / 1e3), back = m.block.map((v) => (machine.origin === 'corner' ? v / 2 : 0));
    const centred = machine.origin === 'corner' ? rounded.map((v, i) => v - back[i % 3]) : rounded;
    const check = checkDots(centred, { gapXY: machine.limitXY, gapZ: machine.limitZ, beam: 'z', block: m.block });
    const safe = check.count > 0 && check.tooClose === 0 && !check.broken && dots.clipped < 0.001 && check.wall >= machine.wall - 1e-3;
    // limits turned off: count again with the safe ones, so the warning is a fact about this file
    const over = past(machine, { ...plan, wall: check.wall }), s = safeFor(machine);
    const risky = over.length ? checkDots(centred, { gapXY: s.limitXY, gapZ: s.limitZ, beam: 'z', block: m.block }).tooClose : 0;
    const parts = safe && FILES[format](rounded);
    return { check, safe, over, risky, block: m.block, span: spanOf(rounded), blob: parts && new Blob(parts, { type: 'application/octet-stream' }) };
  },
  test({ machine }) {
    const t = testBlock(machine);
    return { blob: new Blob(plyFile(t.xyz), { type: 'application/octet-stream' }), patches: t.patches, block: t.block };
  },
};

function send({ dots, plan, mesh }) {
  return { plan, extent: mesh.extent, dots: { count: dots.count, xyz: dots.xyz.slice(), normal: Int8Array.from(dots.normal, (v) => Math.round(v * 127)), lum: Uint8Array.from(dots.lum, (v) => Math.round(v * 255)), rank: dots.rank.slice(), mark: dots.mark?.slice(), inner: dots.inner.slice(), hidden: dots.hidden?.slice() } };
}

onmessage = async ({ data }) => {
  const { id, job } = data;
  if (job === 'lay') wanted = id;
  await pause();                                              // let a newer 'lay' overtake this one
  if (job === 'lay' && wanted !== id) { postMessage({ id, done: true, skipped: true }); return; }
  try {
    const r = await jobs[job]({ machine: MACHINE, ...data }, id, (share) => postMessage({ id, share }));
    if (!r) { postMessage({ id, done: true, skipped: true }); return; }
    const move = r.dots ? [r.dots.xyz.buffer, r.dots.normal.buffer, r.dots.lum.buffer, r.dots.rank.buffer] : [];
    postMessage({ id, done: true, ...r }, move);
  } catch (e) {
    postMessage({ id, done: true, error: e.message || String(e) });
  }
};
