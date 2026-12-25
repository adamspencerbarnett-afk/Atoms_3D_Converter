// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The engine's own thread: holds the shapes and the dots of every object, so the page never stops moving while dots are laid. Its helpers: crew.js.
import { parseShape, footprint } from './shape.js';
import { addMarks } from './marks.js';
import { pressed, safeFor, past, wishOf, MACHINE } from './auto.js';
import { checkDots } from './dots.js';
import { layTogether, checkAside, helpers, alone, rest } from './crew.js';
import { surfaceOf, ready, settle, compose, placed, GONE, OTHER } from './scene.js';
import { shown } from './tone.js';
import { draw, undo } from './edit.js';
import { machineDots, plyFile, spanOf, FILES } from './files.js';
import { testBlock } from './testblock.js';

const shapes = new Map(), sets = new Map();                   // shapes by their key; the laid dots of each object by its id
let surface = null, scene = null, wanted = 0, numbers = 0;    // scene: what the crystal holds now

/** One object -> its safe dots around its own middle, without the user's strokes yet. null: a newer wish came in. */
async function lay({ shape: key, settings }, { machine, block, gap }, id, tell) {
  const { size, depth, width, deep, turn } = settings, name = JSON.stringify([key, size, depth, width, deep, turn, gap]), stale = () => wanted !== id;
  if (surface?.name !== name) surface = { name, mesh: surfaceOf(shapes.get(key), settings, gap) };      // kept: another dot count or skin is laid on the same one
  const { mesh, plan, want } = ready(surface.mesh, settings, block, machine), o = { ...want, onProgress: tell };
  let dots;
  try { dots = await layTogether(mesh, o, stale); } catch { alone(); dots = await layTogether(mesh, o, stale); }
  return dots && !stale() ? { no: ++numbers, shape: key, ...settle(dots, mesh, plan, settings, machine) } : null;
}
/** Brings a set to the given list of strokes: takes back what is no longer on it, draws what is new. */
function edit({ dots, done, frame }, strokes) {
  let same = 0;
  while (same < done.length && same < strokes.length && done[same].id === strokes[same].id) same++;
  while (done.length > same) undo(dots, done.pop());
  for (const s of strokes.slice(same)) done.push(draw(dots, s, frame));
}
const answers = (set, { shape, settings }, machine) => set?.shape === shape && set.wish === wishOf(settings, shapes.get(shape).kind, machine, set.plan.need);

/** The crystal as it is now: every object at its place, dots too near those of another one left out. */
function together(objects, from, block, machine) {
  const items = objects.map(({ id, at, settings, edits }) => { const set = from.get(id); edit(set, edits); return { ...set, id, at, dots: set.dots, gapXY: set.plan.gapXY, gapZ: set.plan.gapZ, skin: set.plan.skin, turn: settings.turn }; });
  const found = compose(items, { block, machine }), tight = objects.map((o) => pressed(machine, o.settings.dots));      // past the safe mark dots are held to the closer gaps they were laid with
  const least = (k, list) => Math.min(...list.map((v) => v[k]));
  return { items, found, block, machine, limits: { gapXY: least('limitXY', tight), gapZ: least('limitZ', tight), beam: machine.beam, block }, gaps: { gapXY: least('gapXY', items), gapZ: least('gapZ', items) } };
}
/** Every dot of the crystal, or those that `tones` ({ id: tone }) light. */
function gather({ items, machine }, tones) {
  const parts = items.map((o) => placed(o, machine.beam, tones && shown(o.dots, tones[o.id]))), out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
async function gaps(now) { const c = await checkAside(gather(now), now.limits), all = now.found.reduce((n, f) => n + f.off, 0) + c.count; return { ...c, clipped: all ? now.found.reduce((n, f) => n + f.off, 0) / all : 0, ...now.gaps }; }

const jobs = {
  shape({ key, buffer }) {
    const shape = addMarks(parseShape(buffer)), { kind, box, extent, facts, views } = shape;
    shapes.set(key, shape);
    return { key, kind, box, extent, facts, views, foot: footprint(shape) };
  },
  /** Only these shapes are still in use. */
  keep({ keys }) { for (const k of shapes.keys()) if (!keys.includes(k)) shapes.delete(k); surface = null; return {}; },
  /**
   * Everything in the crystal. objects: [{ id, shape: key, settings, at, edits }]; have: { id: number of the set the page already shows }. Only what has changed is laid again:
   * an object that was just moved keeps its dots.
   */
  async lay({ block, machine, objects, have = {}, draft }, id, tell) {
    scene = null;                                             // never save dots of an earlier crystal
    for (const k of sets.keys()) if (!objects.some((o) => o.id === k)) sets.delete(k);
    const gap = machine.limitXY * 1.1, todo = objects.filter((o) => !answers(sets.get(o.id), o, machine)), post = (now, more) => { const m = send(now, have); postMessage({ id, ...more, ...m }, moving(m)); };
    if (draft && todo.length && !helpers()) {                 // slow without helpers: a quick thin version first, the real one right behind it
      const thin = { ...machine, limitXY: machine.limitXY * 2.4, limitZ: machine.limitZ * 2.4 }, quick = new Map(sets);
      for (const o of todo) {
        const q = await lay({ ...o, settings: { ...o.settings, dots: Math.min(1, o.settings.dots), budget: 300000 } }, { machine: thin, block, gap }, id);
        if (!q) return null;
        quick.set(o.id, q);
      }
      post(together(objects, quick, block, machine), { draft: true });
    }
    for (const [n, o] of todo.entries()) {
      const r = await lay(o, { machine, block, gap }, id, (share) => tell(todo.length > 1 ? `Laying dots, object ${n + 1} of ${todo.length}` : 'Laying dots', (0.9 * (n + share)) / todo.length));
      if (!r) return null;
      sets.set(o.id, r);
    }
    const now = together(objects, sets, block, machine);
    tell('Checking the gaps', 0.92);
    const check = gaps(now);
    post(now);                                                // to look at while every gap is checked
    now.check = await check;
    scene = now;
    return { check: now.check };
  },
  /** Strokes on one object added or taken back; every gap is checked again. */
  async edit({ object, edits }, id, tell) {
    const o = scene?.items.find((v) => v.id === object);
    if (!o) return null;
    edit(o, edits);
    tell('Adjusting dot spacing', 0.5);
    scene.check = await gaps(scene);
    return { check: scene.check, edit: o.dots.edit.slice() };
  },
  /** How many dots the file will have, for each object. */
  count({ tones }) { return { shown: Object.fromEntries((scene?.items ?? []).map((o) => [o.id, tones[o.id] ? shown(o.dots, tones[o.id]).length : 0])) }; },
  file({ tones, format }) {
    if (!scene) throw new Error('There are no dots yet.');
    const { block, machine, limits, gaps } = scene, m = machineDots({ xyz: gather(scene, tones) }, null, { beam: machine.beam, block }), out = m.xyz;
    for (let i = 0; i < out.length; i++) out[i] = Math.round(out[i] * 1e3) / 1e3;      // measured on the numbers that go into the file (3 decimals), in the machine's axes
    const check = checkDots(out, { ...limits, beam: 'z', block: m.block }), safe = check.count > 0 && check.tooClose === 0 && !check.broken && check.wall >= machine.wall - 1e-3;
    // limits turned off: count again with the safe ones, so the warning is a fact about this file
    const over = past(machine, { ...gaps, wall: check.wall }), s = safeFor(machine), risky = over.length ? checkDots(out, { gapXY: s.limitXY, gapZ: s.limitZ, beam: 'z', block: m.block }).tooClose : 0;
    const parts = safe && FILES[format](out);
    return { check, safe, over, risky, block: m.block, span: spanOf(out), blob: parts && new Blob(parts, { type: 'application/octet-stream' }) };
  },
  test({ machine }) {
    const t = testBlock(machine);
    return { blob: new Blob(plyFile(t.xyz), { type: 'application/octet-stream' }), patches: t.patches, block: t.block };
  },
};

/** What the page shows. out: dots left out because another object's are too near; behind: how many another object hides. */
function send({ items, found }, have) {
  return { objects: items.map(({ id, no, plan, dots, frame, turn }, i) => {
    let behind = 0;
    for (const v of dots.hidden) if (v & OTHER && !(v & GONE)) behind++;
    const all = { id, no, plan, frame, turn, behind, ...found[i], state: dots.hidden.slice(), edit: dots.edit.slice() };
    if (have[id] === no) return all;
    const normal = new Int8Array(dots.normal.length), lum = new Uint8Array(dots.count);
    for (let k = 0; k < normal.length; k++) normal[k] = Math.round(dots.normal[k] * 127);
    for (let k = 0; k < lum.length; k++) lum[k] = Math.round(dots.lum[k] * 255);
    return { ...all, dots: { count: dots.count, xyz: dots.xyz.slice(), normal, lum, rank: dots.rank.slice(), mark: dots.mark?.slice(), inner: dots.inner.slice() } };
  }) };
}
const moving = (r) => (r.objects ?? []).flatMap((o) => [o.state, o.edit, ...Object.values(o.dots ?? {})]).filter(ArrayBuffer.isView).map((v) => v.buffer);

async function run({ id, job, ...data }) {
  await rest();                                               // let a newer 'lay' overtake this one
  if (job === 'lay' && wanted !== id) return { skipped: true };
  try { return (await jobs[job]({ machine: MACHINE, ...data }, id, (step, share) => postMessage({ id, step, share }))) ?? { skipped: true }; } catch (e) { return { error: e.message || String(e) }; }
}
let last = Promise.resolve();                                 // one job after another; a newer wish stops the one being laid
onmessage = ({ data }) => {
  if (data.job === 'lay') wanted = data.id;
  last = last.then(() => run(data)).then((r) => postMessage({ id: data.id, done: true, ...r }));
};
