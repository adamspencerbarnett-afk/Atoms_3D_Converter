// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The engine's own thread: holds the shape and its dots, so the page never stops moving while dots are laid. Its helpers: crew.js.
import { parseShape, placeShape } from './shape.js';
import { addMarks } from './marks.js';
import { planDots, pressed, safeFor, past, MACHINE } from './auto.js';
import { checkDots } from './dots.js';
import { layTogether, checkAside, helpers, alone, rest } from './crew.js';
import { shown, hiddenDots, bothSides } from './tone.js';
import { draw, undo, untouched } from './edit.js';
import { machineDots, plyFile, spanOf, FILES } from './files.js';
import { testBlock } from './testblock.js';

let shape = null, surface = null, laid = null, wanted = 0;

/** The surface at its real size. Kept until the size changes: another dot count or skin is laid on the same one. */
function place({ size, depth, width, deep }, gap) {
  const key = JSON.stringify([size, depth, width, deep, gap]);
  if (surface?.key !== key) { surface = { key, mesh: placeShape(shape, { size, depth, width, deep, gap }) }; surface.mesh.kind = shape.kind; }
  return surface.mesh;
}

/** Surface -> safe dots, centred in the block, with the user's changes. null: a newer wish came in. */
async function lay(o, edits, id, tell) {
  const { machine } = o, base = place(o.settings, o.gap), plan = planDots(base, o.settings, machine), stale = () => wanted !== id;
  if (!plan.block) return { plan };
  let mesh = base;
  if (plan.shift) { mesh = { ...base, position: base.position.slice() }; for (let i = 2; i < mesh.position.length; i += 3) mesh.position[i] += plan.shift; }
  const want = { ...plan, seed: 7, onProgress: tell };
  let dots;
  try { dots = await layTogether(mesh, want, stale); } catch { alone(); dots = await layTogether(mesh, want, stale); }
  if (!dots || stale()) return null;
  // the page gets light values as whole numbers: round them here, so the file picks exactly the dots the page shows
  const { normal, lum } = dots;
  for (let i = 0; i < normal.length; i++) normal[i] = Math.round(normal[i] * 127) / 127;
  for (let i = 0; i < lum.length; i++) lum[i] = Math.round(lum[i] * 255) / 255;
  if (mesh.kind === 'solid') bothSides(dots).hidden = hiddenDots(dots, 4 * plan.gapXY, 1 + plan.skin);
  dots.edit = untouched(dots.count);
  const made = { plan, dots, extent: mesh.extent, done: [] };
  edit(made, edits);
  return made;
}
/** Brings a set to the given list of strokes: takes back what is no longer on it, draws what is new. */
function edit({ dots, done, plan, extent }, strokes) {
  let same = 0;
  while (same < done.length && same < strokes.length && done[same].id === strokes[same].id) same++;
  while (done.length > same) undo(dots, done.pop());
  for (const s of strokes.slice(same)) done.push(draw(dots, s, { extent, shift: plan.shift }));
}
const limitsOf = ({ machine, plan }) => ({ gapXY: machine.limitXY, gapZ: machine.limitZ, beam: machine.beam, block: plan.block });

const jobs = {
  shape({ buffer }) {
    shape = addMarks(parseShape(buffer));
    laid = surface = null;
    const { kind, box, extent, facts, views } = shape;
    return { kind, box, extent, facts, views };
  },
  async lay({ settings, machine, draft, edits = [] }, id, tell) {
    laid = null;                                              // never save dots of an earlier size
    const gap = machine.limitXY * 1.1;
    if (draft && !helpers()) {                                // slow without helpers: a quick thin version first, the real one right behind it
      const q = await lay({ settings: { ...settings, dots: Math.min(1, settings.dots), budget: 300000 }, machine: { ...machine, limitXY: machine.limitXY * 2.4, limitZ: machine.limitZ * 2.4 }, gap }, edits, id);
      if (!q) return null;
      if (q.dots) { const m = send(q); postMessage({ id, draft: true, ...m }, moving(m)); }
    }
    const r = await lay({ settings, machine, gap }, edits, id, (share) => tell('Laying dots', 0.9 * share));
    if (!r) return null;
    if (!r.dots) return { plan: r.plan };
    const tight = pressed(machine, settings.dots);            // past the safe mark the dots are held to the closer gaps they were laid with
    laid = { ...r, settings, machine: tight };
    tell('Checking the gaps', 0.92);
    const check = checkAside(r.dots.xyz, limitsOf(laid)), m = send(r);
    postMessage({ id, ...m }, moving(m));                     // to look at while every gap is checked
    laid.check = { ...(await check), clipped: r.dots.clipped };
    return { plan: r.plan, check: laid.check, count: r.dots.count };
  },
  /** Strokes added or taken back; every gap is checked again. */
  async edit({ edits }, id, tell) {
    if (!laid) return null;
    edit(laid, edits);
    tell('Adjusting dot spacing', 0.5);
    laid.check = { ...(await checkAside(laid.dots.xyz, limitsOf(laid))), clipped: laid.dots.clipped };
    return { check: laid.check, edit: laid.dots.edit.slice() };
  },
  count({ tone }) {
    return { shown: laid ? shown(laid.dots, tone).length : 0 };
  },
  file({ tone, format }) {
    if (!laid) throw new Error('There are no dots yet.');
    const { dots, plan, machine } = laid, o = { beam: machine.beam, origin: machine.origin, block: plan.block };
    const m = machineDots(dots, shown(dots, tone), o), corner = machine.origin === 'corner', back = m.block.map((v) => v / 2);
    // measured on the numbers that go into the file (3 decimals), in the machine's axes
    const rounded = m.xyz;
    for (let i = 0; i < rounded.length; i++) rounded[i] = Math.round(rounded[i] * 1e3) / 1e3;
    const centred = corner ? rounded.map((v, i) => v - back[i % 3]) : rounded;
    const check = checkDots(centred, { ...limitsOf(laid), beam: 'z', block: m.block });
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

function send({ dots, plan, extent }) {
  const normal = new Int8Array(dots.normal.length), lum = new Uint8Array(dots.count);
  for (let i = 0; i < normal.length; i++) normal[i] = Math.round(dots.normal[i] * 127);
  for (let i = 0; i < lum.length; i++) lum[i] = Math.round(dots.lum[i] * 255);
  return { plan, extent, dots: { count: dots.count, xyz: dots.xyz.slice(), normal, lum, rank: dots.rank.slice(), mark: dots.mark?.slice(), inner: dots.inner.slice(), hidden: dots.hidden?.slice(), edit: dots.edit.slice() } };
}
const moving = (r) => (r.dots ? Object.values(r.dots).filter(ArrayBuffer.isView).map((v) => v.buffer) : []);

async function run({ id, job, ...data }) {
  await rest();                                               // let a newer 'lay' overtake this one
  if (job === 'lay' && wanted !== id) return { skipped: true };
  try { return (await jobs[job]({ machine: MACHINE, ...data }, id, (step, share) => postMessage({ id, step, share }))) ?? { skipped: true }; } catch (e) { return { error: e.message || String(e) }; }
}
let last = Promise.resolve();                                 // one job after another; a newer shape or size stops the one being laid
onmessage = ({ data }) => {
  if (data.job === 'lay' || data.job === 'shape') wanted = data.id;
  last = last.then(() => run(data)).then((r) => postMessage({ id: data.id, done: true, ...r }, moving(r)));
};
