// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The page: the crystal and the objects in it (`state`), the controls that change them, and the three things that answer: the engine (dots), the stage
// (picture) and the server (shapes). `me` is the object that is chosen: the settings on the page are its own.
import { Stage } from './stage.js';
import { lightControls } from './light.js';
import { Brush, from as strokesFrom } from './brush.js';
import { Box } from './box.js';
import { MACHINE, SAFE, BEFORE, STRENGTH, STEPS, white, DOTS, PLANE, CRYSTAL, safeFor, held as keep, past, fillFor, LAYERS, wishOf as wishFor } from './engine/auto.js';
import { loadShape, turner } from './engine/shape.js';
import { safeRoom, roomOf, seat, largestIn, dims, pulled, freeSpot, RANGE } from './engine/scene.js';
import { pack, unpack } from './project.js';
import { PROMPTS, USES, WAYS } from './prompts.js';
import { EXAMPLES } from './example/examples.js';
import { take } from './handoff.js';
import { holdOn as line } from './line.js';
import { mine, keep as shelve, fileOf, free, freeFile, fetchFree, publish, own, card as modelCard, plainName, toFile, download, picks } from './shelf.js';
import { chat } from './chat.js';
import { LOOK as FINE, entry } from './engine/detail.js';
import { carried } from './engine/edit.js';

// The app serves this page at its root. On the website it is in /web/, and there the app on the visitor's own computer does the work.
// HERE: the page comes from this computer, from the app or as a copy of the website, so all of it works.
const SITE = location.pathname.includes('/web/'), APP = SITE ? 'http://127.0.0.1:8353' : '', HERE = !SITE || location.hostname === 'atoms-3d-converter.localhost';

const MODELS = SITE ? '../models/' : 'models/', HOME = SITE ? '../' : 'home';      // the free models and the home page, seen from here
const holdOn = () => line(APP);
if (!SITE) holdOn();

const $ = (id) => document.getElementById(id);
// `at`: its middle, mm from the middle of the crystal. `layers`: null = the usual skin for this kind of shape. `brightness` starts at what evens
// out the picture.
const START = { size: 40, depth: 0.38, width: 1, deep: 1, turn: 0, at: [0, 0, 0], dots: DOTS.start, contrast: 0.4, sculpt: 0.4, light: [-0.4, 0.5], layers: null, sharp: 1, texture: 0.6, folds: 0.5, brightness: 0, dark: 0, bright: 0, rear: false };
// A relief shows its picture, so the lamp only helps: a strong one blackens the eyes. A full figure is a sculpture: the lamp makes its shape.
const LOOK = { relief: { contrast: START.contrast, sculpt: START.sculpt }, solid: { contrast: 1, sculpt: 1 } };
const MOST = 12;                                              // objects in one crystal
const same = (s) => ({ ...s, light: [...s.light], at: [...s.at] });      // a copy of settings
let ids = 0, keys = 0;
/**
 * One object. source: the server's name for its picture (null: a finished shape, nothing to build from); photo: Blob; shape: what the engine knows about it, { key, kind, ... }; bytes: the
 * same as a file, for projects; edits: the strokes of Erase and Add dots, oldest first; want: the size asked for, which it takes again when there is room; auto: it follows the size of the
 * crystal; share: how much of the largest size it starts with (above 1: with its added parts it would like to be larger than fits); touch: what was retouched on an enhanced object (engine/detail.js; null: a plain conversion), was: its start settings before that, full: how many dots it showed then; plan, frame, laid, no: about the dots on the stage
 */
const object = (o) => ({ id: ++ids, source: null, name: 'crystal', photo: null, kind: 'relief', cut: true, shape: null, bytes: null, views: [], edits: [], touch: null, was: null, note: '', building: false, turn: 0, want: 0, auto: false, share: 0.95, max: 100,
  set: same(START), start: same(START), plan: null, frame: null, laid: null, no: null, lit: 0, behind: 0, out: 0, full: 0, ...o });
const state = { block: [...CRYSTAL.start], objects: [], over: true, machine: known(stored('machine', {})), status: { solid: false }, check: null, good: false, turn: 0 };      // over: fade what stands behind another object
let me = object({});                                          // before the first picture: nobody, with the usual settings
const nobody = () => object({ note: 'The crystal is empty. Add a picture or a saved project with the plus button.' });
const stage = new Stage($('view'), { width: $('l-width'), height: $('l-height'), depth: $('l-depth') });
document.body.classList.add('empty');

// ------------------------------------------------------------------------------------------------ small helpers
function stored(key, other) { try { return JSON.parse(localStorage.getItem('atoms.' + key)) ?? other; } catch { return other; } }
function store(key, v) { try { localStorage.setItem('atoms.' + key, JSON.stringify(v)); } catch { /* private window: settings last until it closes */ } }
const mm = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));
const blockName = (b) => b.map(mm).join(' × ') + ' mm';
let toastTimer;
function toast(text, good = false) {
  const e = $('toast');
  e.textContent = text; e.classList.toggle('good', good); e.hidden = false;
  e.hidePopover?.(); e.showPopover?.();                       // above an open window too
  clearTimeout(toastTimer);
  toastTimer = setTimeout(quiet, 9000);
}
function quiet() { $('toast').hidePopover?.(); $('toast').hidden = true; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** The bar that says what is being worked on and how far it is. '' puts it away. */
let card = 0, cardSince = 0;
function busy(text, share = 0, { more = '', good = false } = {}) {
  const e = $('busy'), pct = `${Math.round(share * 100)}%`;
  card++;
  if (text && e.hidden) cardSince = performance.now();
  e.hidden = !text;
  if (!text) return;
  e.firstElementChild.textContent = text; e.firstElementChild.dataset.share = good ? '' : pct;
  e.querySelector('small').textContent = more; e.querySelector('b').style.width = pct; e.classList.toggle('good', good);
}
/** Puts the bar away, but not before it could be read. `last`: a stroke is done, { more: what to say about it }. */
async function unbusy(least, last) {
  let n = card;
  await sleep(least - (performance.now() - cardSince));
  if (n !== card) return;                                     // it is about something else by now
  if (last) { busy('Dot spacing is safe', 1, { good: true, more: last.more }); n = card; await sleep(last.more ? 3200 : 900); }
  if (n === card) busy('');
}
async function api(path, body, raw) {
  let r;
  try {
    r = await fetch(APP + path, body === undefined ? {} : { method: 'POST', headers: { 'X-Atoms': '1', 'Content-Type': raw ? 'application/octet-stream' : 'application/json' }, body: raw ? body : JSON.stringify(body) });
  } catch { throw new Error('The app on this computer is not answering. Start it again.'); }
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Something went wrong.');
  return r;
}

/** A question with buttons: [[text, answer], ...], the first one the likely one. null: closed without an answer. */
function ask(title, text, answers) {
  const d = $('d-ask');
  $('t-ask').textContent = title;
  $('ask').textContent = text;
  return new Promise((yes) => {
    let answer = null;
    $('answers').replaceChildren(...answers.map(([name, value], i) => { const b = document.createElement('button'); b.textContent = name; b.className = i ? 'quiet' : 'main'; b.addEventListener('click', () => { answer = value; d.close(); }); return b; }).reverse());
    d.addEventListener('close', () => yes(answer), { once: true });
    d.showModal();
  });
}

const worker = new Worker('engine/worker.js', { type: 'module' });
const waiting = new Map();
let calls = 0;
worker.onmessage = ({ data }) => {
  const w = waiting.get(data.id);
  if (!w) return;
  if (!data.done) { w.tell?.(data); return; }
  waiting.delete(data.id);
  if (data.error) w.no(new Error(data.error)); else w.yes(data);
};
worker.onerror = () => toast('The dot engine could not start. Reload the page.');
function engine(job, data = {}, tell, move = []) {
  const id = ++calls;
  return new Promise((yes, no) => { waiting.set(id, { yes, no, tell }); worker.postMessage({ id, job, ...data }, move); });
}


// ------------------------------------------------------------------------------------------------ objects and their dots
const ready = () => state.objects.filter((o) => o.shape), byId = (id) => state.objects.find((o) => o.id === id), kindOf = (o) => o.shape?.kind ?? o.kind, safeIn = () => safeRoom(state.block, state.machine);
const layersOf = (o) => o.set.layers ?? LAYERS[kindOf(o)], room = (o) => roomOf(o.shape, o.set, state.machine);
/** The room an object takes, where it stands. */
const stands = (o) => { const r = room(o); return { min: r.min.map((v, k) => v + o.set.at[k]), max: r.max.map((v, k) => v + o.set.at[k]) }; };
/** The crystal as one word: does it change, new dots or a new check are needed. An object's own wish: wishOf in auto.js. */
const wishOf = (o) => wishFor(o.set, kindOf(o), state.machine, o.plan?.need);
const crystal = (list = ready()) => JSON.stringify([state.block, state.machine.wall, list.map((o) => [o.id, o.shape.key, wishOf(o), o.set.at, o.touch && [o.touch, lamp(o)]])]);
/** The light an object is shown in, as its settings have it. The dots of an enhanced object are chosen for it, so there it asks for a new choice. */
const lamp = (o) => {
  const { brightness, contrast, sculpt, light, sharp, texture, folds, dark, bright, dots, rear } = o.set, round = kindOf(o) === 'solid';
  return { brightness, contrast, sculpt, light, sharp, texture, folds, dark, bright, fill: fillFor(dots), limb: round ? 0.45 : 0, rear: round && rear ? 0.9 : 0, over: state.over ? 0.85 : 0 };
};
const tone = (o) => ({ ...lamp(o), level: o.plan?.level ?? 1, front: o.plan?.front, dense: o.plan?.dense });
const tones = () => Object.fromEntries(ready().map((o) => [o.id, tone(o)]));
let laidFor = null, layNo = 0, layDone = false, laying = null;      // the crystal the dots on the stage answer; is it the final set? the crystal that is being laid
const settled = () => layDone && laidFor === crystal();       // the final dots for the present settings are on the stage
const building = () => state.objects.some((o) => o.building);
function gate() { $('b-save').disabled = !(state.good && settled() && !building()); $('p-save').disabled = !ready().length || building(); }

/** The size an object starts with in the present crystal. */
const usualSize = (o) => (o.shape ? Math.max(RANGE.size, Math.round(Math.min(1, o.share) * largestIn(o.shape, o.start, state.block, state.machine))) : o.start.size);
/** Keeps an object inside the safe part of the crystal: smaller if it has to be, then moved. */
function fitIn(o) {
  if (!o.shape) return;
  const s = o.set;
  o.start.size = usualSize(o);
  if (o.auto) o.want = o.start.size;
  o.max = largestIn(o.shape, s, state.block, state.machine);
  s.size = Math.min(o.max, Math.max(RANGE.size, o.want));
  s.at = seat(room(o), s.at, safeIn());
}
/** Puts an object's dots where it is now. If it has a new size meanwhile, the last ones are shown stretched. */
function pose(o) {
  if (!o.laid) return;
  const now = dims(o.shape, o.set);
  stage.cloud(o.id).pose(o.set.at, o.set.turn, now.map((v, k) => v / o.laid[k]));
}

lightControls($('light'), stage);

/** Lays the dots of every object that has changed, and checks all of them together. Resolves when they are on the stage and checked. play: objects that are new. */
async function lay({ play = [], draft = true } = {}) {
  const list = ready();
  if (!list.length) { bare(); return; }
  const no = ++layNo, before = crystal(), sent = list.map((o) => ({ id: o.id, shape: o.shape, kind: o.kind, set: same(o.set), edits: o.edits.slice(), plan: o.plan, touch: o.touch })), block = [...state.block];
  layDone = false; laying = before;
  safe('wait', 'Laying dots…');
  gate();
  document.body.classList.add('busy');
  brush.cancel();
  let now = ['Laying dots', 0.03], shown = !$('busy').hidden;
  const soon = setTimeout(() => { shown = true; if (no === layNo) busy(...now); }, 120);      // quick answers need no bar
  const put = (d) => {
    stage.only(list.map((o) => o.id));
    stage.setBlock(block, !laidFor && !play.length);
    for (const r of d.objects) {
      const o = byId(r.id), was = sent.find((v) => v.id === r.id);
      if (!o) continue;
      const cloud = stage.cloud(o.id);
      if (r.dots) { cloud.setDots(r.dots, r.turn); o.no = r.no; o.laid = dims(was.shape, was.set); }
      cloud.setState(r.state);
      cloud.setEdit(r.edit);
      cloud.setSkin(5 * r.plan.gapXY, 1 + r.plan.skin);
      Object.assign(o, { plan: r.plan, frame: r.frame, behind: r.behind, out: r.out });
      was.plan = r.plan;
      cloud.setTone(tone(o));
      pose(o);
    }
    if (play.length && !d.draft) { stage.play(play.map((o) => o.id)); play = []; }
    laidFor = d.draft ? before : crystal(sent);
    $('look').hidden = false;
    paintTools();
    brush.fit();
  };
  try {
    const objects = sent.map(({ id, shape, set, edits, touch, ...o }) => ({ id, shape: shape.key, at: set.at, edits, touch, tone: touch && lamp({ ...o, shape, set }), settings: { size: set.size, depth: set.depth, width: set.width, deep: set.deep, turn: set.turn, dots: set.dots, layers: set.layers } }));
    const have = Object.fromEntries(list.map((o) => [o.id, o.no]));
    const r = await engine('lay', { block, machine: state.machine, objects, have, draft: draft && !play.length }, (d) => {
      if (no !== layNo) return;
      if (d.objects) put(d); else { now = [d.step, d.share]; if (shown) busy(...now); }
    });
    if (r.skipped || no !== layNo) return;
    state.check = r.check;
    layDone = true;
    readings();
    if (shown) busy('Counting', 0.97);
    await count();
    for (const s of sent) { const o = byId(s.id); if (o && (s.edits.length !== o.edits.length || s.edits.some((e, i) => e !== o.edits[i]))) respace(o); }
  } catch (e) { if (no === layNo) { state.good = false; safe('bad', 'The dots could not be laid.'); toast(e.message); } } finally {
    clearTimeout(soon);
    if (no === layNo) laying = null;
    if (no === layNo) { document.body.classList.remove('busy'); if (shown && !spacing && !building()) unbusy(500); }
    gate();
  }
}
/** No object with dots is left: the glass is empty, and whatever is still being laid is not wanted any more. */
function bare() {
  layNo++; laidFor = laying = null; layDone = false; state.good = false; state.check = null; state.risks = [];
  if (brush.mode) pick('');
  stage.only([]);
  stage.setBlock(state.block);
  document.body.classList.remove('busy');
  for (const k of ['g-gap', 'g-wall', 'g-count']) $(k).textContent = '–';
  $('f-over').hidden = true;
  if (!building()) { stage.scan(false); busy(''); safe('', 'The crystal is empty.'); }
  gate();
}
/** The dots the file will have. One question at a time; a slider that has moved on asks again. */
let counting = false, stale = false;
async function count() {
  if (counting) { stale = true; return; }
  counting = true;
  do {
    stale = false;
    const r = await engine('count', { tones: tones() });
    if (!layDone) break;                                      // new dots are on their way: they are counted when they come
    for (const o of state.objects) o.lit = r.shown[o.id] ?? 0;
    paintCount();
  } while (stale);
  counting = false;
}
function paintCount() {
  $('g-count').textContent = state.objects.reduce((n, o) => n + o.lit, 0).toLocaleString('en');
  $('o-dots').textContent = me.lit ? me.lit.toLocaleString('en') : '';
}
function relight(o = me) { if (o.laid) stage.cloud(o.id).setTone(tone(o)); if (settled()) count(); }

function safe(kind, text) { $('safe').className = 'safe ' + kind; $('safe').lastElementChild.textContent = text; }
function readings() {
  const c = state.check, m = state.machine, list = ready(), lost = list.reduce((n, o) => n + o.out, 0), small = list.filter((o) => o.set.size < 25);
  const good = state.good = c.count > 0 && c.tooClose === 0 && !c.broken && c.clipped < 0.001 && c.wall >= m.wall - 1e-3;
  $('g-gap').innerHTML = `${c.gapXY.toFixed(3)} mm <small>limit ${m.limitXY}</small>`;
  $('g-wall').innerHTML = `${c.wall.toFixed(1)} mm <small>limit ${m.wall}</small>`;
  state.risks = good ? past(m, c) : [];
  if (state.risks.length) safe('risk', 'Past the safe limits: the crystal may crack.');
  else if (building()) safe('wait', 'Building the shape…');
  else safe(good ? 'ok' : 'bad', !good ? 'Not safe. Use a smaller size.' : 'Dots keep the safe gap.' + (lost ? ` Where objects meet, ${lost.toLocaleString('en')} dots were left out.` : small.length ? ` Fine features ${list.length > 1 ? `of ${small[0].name}${small.length > 1 ? ' and others' : ''} ` : ''}will be lost this small.`
    : list.some((o) => o.plan.faint) ? ' This size will look faint.' + (me.set.dots < DOTS.safe ? ' Raise Dot count.' : '') : list.some((o) => o.plan.widened) ? ' Gaps widened for this size.' : ''));
  $('f-over').hidden = !list.some((o) => o.behind > 0);
  gate();
  paintDots();
  return good;
}
/** What the Dot count means where it stands now. */
function paintDots() {
  const { dots } = me.set, free = state.machine.free, small = $('n-dots'), sure = settled() && me.plan, risky = dots > DOTS.safe && !(sure && !state.risks?.length);
  small.className = risky ? 'warn' : '';
  small.textContent = risky ? 'Closer than is safe: dots can join, turn milky or crack the glass.' : dots > DOTS.safe ? 'Closer dots, still within the safe gap at this size.'
    : dots < DOTS.safe ? 'More dots look whiter. Past the red line they are closer than is safe.' : free ? 'This is the safe limit. Past the red line, dots are closer than is safe.' : 'This is the safe limit. ';
  if (dots >= DOTS.safe && !free) {
    const b = document.createElement('button');
    b.textContent = 'Go past it';
    b.addEventListener('click', () => { hold(false); change({ dots: DOTS.safe + 0.1 }); mark(); });
    small.append(b);
  }
  const n = sure ? me.plan.layers : layersOf(me);
  $('o-layers').textContent = n === 1 ? '1 layer' : `${n} layers`;
  $('n-layers').textContent = `${n === 1 ? 'Only the surface.' : !sure ? 'From the surface in.' : kindOf(me) === 'solid' ? `Parts under ${mm(2 * me.plan.skin)} mm thick fill up.` : `${me.plan.skin.toFixed(1)} mm deep.`} Fewer: sharper. More: whiter, softer. The gaps stay.`;
}

// ------------------------------------------------------------------------------------------------ changes by hand
const brush = new Brush(stage, $('brush'), {
  targets: () => [me, ...state.objects.filter((o) => o !== me)].filter((o) => o.laid && o.frame).map((o) => ({ id: o.id, cloud: stage.cloud(o.id), at: o.set.at, frame: o.frame, gap: o.plan.gapXY, deep: o.shape.kind === 'solid' ? 1 + o.plan.skin : Infinity })),
  ready: () => settled() && !stage.playing,
  done: (stroke, id) => { const o = byId(id); o.edits = [...o.edits, stroke]; if (o !== me) choose(o); mark(); respace(o); },
  size: (d) => { $('o-ring').textContent = `${d < 9.95 ? d.toFixed(1) : Math.round(d)} mm`; },
});
/** An object's strokes go to the engine, which checks every gap again. One question at a time; what is drawn meanwhile is asked next. */
let spacing = false, told = false;
const again = new Set();
async function respace(o) {
  paintTools();
  if (!settled()) return;                                     // dots are being laid: the strokes follow right after
  again.add(o);
  if (spacing) return;
  const tell = (share) => busy('Adjusting dot spacing…', share, { more: 'So that no two dots are too close.' });
  spacing = true;
  state.good = false;
  safe('wait', 'Adjusting dot spacing…');
  gate();
  tell(0.15);
  cardSince = performance.now();
  const no = layNo, before = o.lit, one = o.edits.at(-1);
  let fine = null;
  try {
    while (again.size) {
      const [now] = again;
      again.delete(now);
      const r = await engine('edit', { object: now.id, edits: now.edits.slice() }, (d) => { if (no === layNo) tell(d.share); });
      await brush.idle();                                     // never change the dots under a stroke that is being drawn
      if (no !== layNo || r.skipped) break;
      if (again.has(now)) continue;
      stage.cloud(now.id).setEdit(r.edit);
      state.check = r.check;
      if (again.size) continue;
      tell(1);
      fine = readings() && {};
      await count();
    }
  } catch (e) { toast(e.message); }
  spacing = false;
  again.clear();
  if (fine && one?.mode === 'add' && o.lit === before) fine.more = one.amount === 1 ? 'It is full here: more dots would be too close.' : 'Hardly any room is left here. A higher percentage fills it up.';
  if (fine && !told && one?.mode === 'erase' && one.amount === 1 && o.shape.kind === 'solid') { told = true; fine.more = 'What you see there now is the back of the figure. Erase again to remove it too.'; }
  if (no === layNo) unbusy(900, fine);
}
const TOOLS = [...document.querySelectorAll('[data-tool]')].map((box) => ({ box, name: box.dataset.tool, button: box.querySelector('button'), share: box.querySelector('input') }));
/** 'erase', 'add' or '' for none: dragging turns the crystal again. */
function pick(tool) { brush.use(tool || null); if (tool) frame(false); paintTools(); }
function paintTools() {
  for (const { box, name, button, share } of TOOLS) {
    const on = brush.mode === name;
    box.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on);
    share.style.setProperty('--at', `${((share.value - share.min) / (share.max - share.min)) * 100}%`);
    box.querySelector('output').textContent = `${share.value}%`;
    if (on) brush.amount = share.value / 100;
  }
  $('t-undo').disabled = !steps.length;
  $('t-clear').disabled = !me.edits.length;
  brush.px = 8 * 50 ** $('t-size').value;                     // 8 to 400 pixels
  $('t-size').style.setProperty('--at', `${$('t-size').value * 100}%`);
  const [mouse, touch, rest] = $('h-view').childNodes, add = brush.mode === 'add';
  mouse.textContent = brush.mode ? `Drag on the figure to ${add ? 'add dots' : 'erase'}, beside it to turn. Right-drag moves, wheel zooms. Click ${add ? 'Add dots' : 'Erase'} again to stop.`
    : !ready().length ? 'Drag to turn, right-drag to move, wheel to zoom.' : box.on ? 'Drag the box to move it, a corner to resize, an edge to stretch, the round handle to turn. Delete takes it out.' : 'Drag to turn, right-drag to move, wheel to zoom. Click the figure to resize or move it.';
  touch.textContent = brush.mode ? `One finger on the figure ${add ? 'adds dots' : 'erases'}, beside it turns. Two fingers move and zoom.`
    : !ready().length ? 'One finger turns, two fingers move and zoom.' : box.on ? 'Drag inside the box to move it, a corner to resize, an edge to stretch.' : 'One finger turns, two fingers move and zoom. Tap the figure to resize or move it.';
  rest.textContent = brush.mode || box.on ? '' : ' The view never changes the file.';
}
const phone = matchMedia('(max-width: 820px)'), arrange = () => (phone.matches ? $('look').after($('tools')) : $('advanced').before($('tools')));      // on a phone right under the crystal
phone.addEventListener('change', arrange);
const resize = () => { paintTools(); brush.show(); };
for (const { name, button, share } of TOOLS) {
  button.addEventListener('click', () => pick(brush.mode === name ? '' : name));
  for (const does of ['pointerdown', 'input']) share.addEventListener(does, () => pick(name));      // touching its slider picks the tool
}
$('t-size').addEventListener('input', resize);
$('t-undo').addEventListener('click', () => step(steps, undone));
$('t-clear').addEventListener('click', () => { me.edits = []; mark(); respace(me); });
addEventListener('keydown', (e) => {
  if (!(ready().length || steps.length || undone.length) || document.querySelector('dialog:modal') || e.target.matches('input[type=text], input[type=number], textarea')) return;
  const key = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) { e.preventDefault(); step(undone, steps); } else if (ctrl && key === 'z') { e.preventDefault(); step(steps, undone); } else if (e.key === 'Escape' && brush.mode) { e.preventDefault(); pick(''); }
  else if ((e.key === '[' || e.key === ']') && brush.mode) { $('t-size').value = +$('t-size').value + (e.key === ']' ? 0.05 : -0.05); resize(); }
});

// ------------------------------------------------------------------------------------------------ the box around an object
let grab = null;                                              // the object as it was when a drag began
const box = new Box(stage, $('box'), {
  now: () => (me.laid ? { id: me.id, at: me.set.at, turn: me.set.turn, dims: dims(me.shape, me.set) } : null),
  free: () => !brush.mode && !stage.playing && ready().length > 0,
  begin: () => { grab = { set: same(me.set), want: me.want, auto: me.auto }; for (const o of ready()) if (o.laid) stage.cloud(o.id).uniforms.over.value = 0; },      // what it hides changes as it moves: worked out when it is let go
  pull: ({ axis, k, pin }) => {
    const r = pulled(me.shape, grab.set, grab.set.at, axis, k, pin, safeIn(), state.machine);
    Object.assign(me, { auto: false, want: r.s.size });
    follow({ ...r.s, at: r.at }, r.held);
    return blockName(dims(me.shape, me.set));
  },
  move: (want) => { const at = seat(room(me), want, safeIn()); follow({ at }, at.some((v, k) => Math.abs(v - want[k]) > PLANE)); return ''; },
  turn: (turn) => { me.set.size = grab.set.size; follow({ turn, at: grab.set.at }); return `${turn}°`; },
  end: (kept) => { if (!kept) { Object.assign(me, { want: grab.want, auto: grab.auto }); Object.assign(me.set, grab.set); } grab = null; stage.setRoom(box.on ? safeIn() : null); for (const o of ready()) relight(o); change({}); if (kept) mark(); },
  lines: () => {
    const r = room(me), others = ready().filter((o) => o !== me).map((o) => ({ at: o.set.at, r: room(o) })), middle = [0, 1, 2].map((k) => [{ to: 0, line: 0 }, ...others.map((o) => ({ to: o.at[k], line: o.at[k] }))]);
    for (const o of others) { const floor = o.at[1] + o.r.min[1]; middle[1].push({ to: floor - r.min[1], line: floor }); }      // on the same floor
    return middle;
  },
  click: (id) => { if (id === null) frame(false); else choose(byId(id)); },
  menu: (id, x, y) => menu(byId(id), x, y),
  nudge: (axis, by) => { const at = [...me.set.at]; at[axis] += by; change({ at }); mark(); },
  remove: () => remove(me),
});
/** While the box is dragged: the object follows at once, its new dots come when it is let go. */
function follow(patch, held = false) {
  Object.assign(me.set, patch);
  fitIn(me);
  pose(me);
  stage.setRoom(safeIn(), held);
  paint();
  waits();
}
/** Shows the box around the chosen object, or puts it away. */
function frame(on) { if (on !== box.on) { box.show(on); paintTools(); } stage.setRoom(on ? safeIn() : null); }
/** The settings on the page become those of this object. */
function choose(o, boxed = true) {
  const other = o !== me;
  me = o;
  if (other) { paint(); paintCount(); if (settled()) paintDots(); }
  frame(boxed && Boolean(o.laid) && !brush.mode);
  paintTools();
}
function waits() { safe('wait', settled() ? 'Release to go on.' : 'Release to space the dots.'); $('b-save').disabled = true; }

// ------------------------------------------------------------------------------------------------ one step back, one step forward
// A step is the whole crystal as it was: cheap, because shapes and strokes are shared, not copied.
const undone = [], steps = [];
let now = null;
const WHOLE = ['id', 'source', 'name', 'photo', 'kind', 'cut', 'shape', 'bytes', 'views', 'note', 'want', 'auto', 'share', 'edits', 'touch', 'was'];
const copyOf = (o) => ({ ...Object.fromEntries(WHOLE.map((k) => [k, o[k]])), kind: o.shape.kind, set: same(o.set), start: same(o.start) });
const picture = () => ({ block: [...state.block], over: state.over, me: me.id, objects: ready().map(copyOf) });
const wordOf = (p) => JSON.stringify([p.block, p.over, p.objects.map((o) => [o.id, o.shape.key, o.name, o.want, o.auto, o.set, o.edits.map((e) => e.id), o.touch])]);
/** After every change the user has finished. */
function mark() {
  const next = picture();
  if (now && wordOf(now) === wordOf(next)) return;
  if (now && (now.objects.length || steps.length)) steps.push(now);      // an empty crystal is a step too, but not the start page
  if (steps.length > 40) steps.shift();
  now = next; undone.length = 0;
  tidy();
  paintTools();
}
function step(from, to) {
  if (!from.length || brush.stroke || box.drag) return;
  talk.stop();
  to.push(now);
  now = from.pop();
  const had = state.objects, list = now.objects.map((s) => Object.assign(had.find((o) => o.id === s.id) ?? object({}), s, { set: same(s.set), start: same(s.start), building: false }));
  for (const o of list) o.turn++;                             // a shape that is being built for it is not wanted any more
  state.block = [...now.block]; state.over = now.over;
  state.objects = [...list, ...had.filter((o) => !list.includes(o) && !o.shape && o.building)];
  me = byId(now.me) ?? byId(me.id) ?? state.objects[0] ?? nobody();
  if (!building()) busy('');
  for (const o of ready()) { fitIn(o); pose(o); }
  paint();
  frame(box.on && ready().length > 0);
  paintTools();
  return lay();
}
/** A shape goes to the engine. `coming`: keys whose object does not carry them yet, so that a change made meanwhile does not throw them away. */
const coming = new Set();
function shapeIn(buffer) { const key = `s${++keys}`; coming.add(key); return engine('shape', { key, buffer }, null, [buffer]).catch((e) => { coming.delete(key); throw e; }); }
/** The engine keeps only the shapes that can still be needed. */
function tidy() { trail = trail.filter((t) => state.objects.includes(t.o)); engine('keep', { upTo: keys, keys: [...new Set([...coming, ...[...state.objects, ...trail.map((t) => t.was), ...[...steps, ...undone].flatMap((p) => p.objects)].map((o) => o.shape?.key).filter(Boolean)])] }); }

// ------------------------------------------------------------------------------------------------ the crystal
const SIDES_OF = [['c-width', 'l-width', 0], ['c-height', 'l-height', 1], ['c-depth', 'l-depth', 2]];
const leastSide = () => Math.max(CRYSTAL.least, Math.ceil(2 * state.machine.wall + 10));      // room for something between the walls
function paintBlock() { for (const [id, label, k] of SIDES_OF) { $(id).value = mm(state.block[k]); $(label).textContent = `${mm(state.block[k])} mm`; } }
/** The glass takes the size that was typed; what is in it stays, smaller or moved where it has to be. */
function setBlock(sides) {
  const least = leastSide(), next = sides.map((v, k) => (v > 0 ? Math.min(CRYSTAL.most, Math.max(least, Math.round(v * 10) / 10)) : state.block[k])), was = ready().map((o) => o.set.size);
  const cut = sides.some((v, k) => !(v > 0) || Math.abs(v - next[k]) > 0.06);
  state.block = next;
  for (const o of ready()) fitIn(o);
  const less = ready().filter((o, i) => o.set.size < was[i] - 0.05);
  $('n-crystal').textContent = cut ? `Each side can be ${least} to ${CRYSTAL.most} mm.` : less.length && !(less.length === 1 && less[0].auto) ? `${less.map((o) => o.name).join(', ')} became smaller to fit.` : '';
  $('n-crystal').hidden = !$('n-crystal').textContent;
  paintBlock();
  if (!ready().length) { stage.setBlock(state.block); return Promise.resolve(); }
  if (box.on) stage.setRoom(safeIn());
  const done = change({});
  stage.setBlock(state.block);
  mark();
  return done;
}
for (const [id, label, k] of SIDES_OF) {
  const e = $(id), typed = () => {
    const all = e.value.match(/\d+(?:[.,]\d+)?/g)?.map((v) => parseFloat(v.replace(',', '.'))) ?? [];
    return all.length === 3 ? all : state.block.map((v, i) => (i === k ? all[0] ?? 0 : v));      // "80 x 50 x 50" typed into one of them sets them all
  };
  e.addEventListener('focus', () => e.select());
  e.addEventListener('change', () => setBlock(typed()));
  e.addEventListener('keydown', (ev) => {
    const by = { ArrowUp: 1, ArrowDown: -1 }[ev.key];
    if (ev.key === 'Enter') { e.blur(); return; }
    if (!by) return;
    ev.preventDefault();
    e.value = mm(Math.max(leastSide(), typed()[k] + by * (ev.shiftKey ? 10 : 1)));
  });
  $(label).addEventListener('click', () => { e.scrollIntoView({ block: 'nearest' }); e.focus(); });
}

// ------------------------------------------------------------------------------------------------ the controls
/** The sliders, and where each stands for given settings. The ball belongs to Light and shadow. */
const DIALS = { size: (s) => Math.min(me.max, s.size), depth: (s) => s.depth, width: (s) => Math.log2(s.width), deep: (s) => Math.log2(s.deep), turn: (s) => s.turn, near: (s) => s.at[2], dots: (s) => s.dots, contrast: (s) => s.contrast,
  sculpt: (s) => s.sculpt, layers: (s) => s.layers ?? LAYERS[kindOf(me)], sharp: (s) => s.sharp, texture: (s) => s.texture, folds: (s) => s.folds, brightness: (s) => s.brightness, dark: (s) => s.dark, bright: (s) => s.bright };
const moved = (k) => Math.abs(DIALS[k](me.set) - DIALS[k](me.start)) > (k === 'near' || k === 'size' ? 0.05 : 0.004) || (k === 'sculpt' && me.set.light.some((v, i) => Math.abs(v - me.start.light[i]) > 0.004));
/** What a slider's value means for the settings. */
const meant = (k, v) => (k === 'near' ? { at: [me.set.at[0], me.set.at[1], v] } : { [k]: v });
for (const k of Object.keys(DIALS)) {                         // beside a value that was changed: back to its default
  const b = document.createElement('button'), name = $(k).parentElement.querySelector('label').textContent;
  b.className = 'undo'; b.hidden = true; b.title = 'Back to its default'; b.setAttribute('aria-label', `${name}: back to its default`);
  b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 6.2A5.2 5.2 0 1 1 2.8 9.4M3 2.4v4h4"/></svg>';
  b.addEventListener('click', () => { $(k).focus(); change({ ...(k === 'near' ? meant(k, me.start.at[2]) : { [k]: me.start[k] }), ...(k === 'sculpt' ? { light: [...me.start.light] } : {}) }); mark(); });
  $(k).before(b);
}
function paint() {
  const s = me.set, pct = (v) => (Math.round(v * 100) > 0 ? '+' : '') + Math.round(v * 100);
  $('size').min = Math.min(RANGE.size, me.max); $('size').max = Math.max(me.max, RANGE.size + 1);
  if (me.shape) { const r = room(me), at = safeIn(); $('near').min = Math.min(-0.1, at.min[2] - r.min[2]); $('near').max = Math.max(0.1, at.max[2] - r.max[2]); }
  for (const [k, read] of Object.entries(DIALS)) {
    const e = $(k), at = (v) => (v - e.min) / (e.max - e.min), usual = read(me.start);
    e.value = read(s);
    e.style.setProperty('--at', `${at(e.value) * 100}%`);
    e.style.setProperty('--start', Math.min(1, Math.max(0, at(usual))));
    e.parentElement.querySelector('.undo').hidden = !moved(k);
  }
  $('b-reset').disabled = !Object.keys(DIALS).some(moved) && !me.touch && !s.rear && !state.machine.free && !s.at.some((v, k) => Math.abs(v - me.start.at[k]) > 0.05);
  $('o-size').textContent = mm(s.size);
  $('o-turn').textContent = `${Math.round(s.turn)}°`;
  $('o-near').textContent = `${s.at[2] > 0.05 ? '+' : ''}${mm(s.at[2] || 0)}`;
  const real = me.shape ? dims(me.shape, s) : [];
  for (const [k, i] of [['width', 0], ['deep', 2], ['depth', 2]]) $('o-' + k).textContent = me.shape ? `${mm(real[i])} mm` : '';
  $('b-machine').textContent = `Machine: ${state.machine.type === 'uv' ? 'UV' : 'green'}${state.machine.free ? ', limits off' : ''}`;
  $('b-machine').classList.toggle('warn', state.machine.free);
  paintDots();
  for (const k of ['sculpt', 'sharp', 'texture', 'folds']) $('o-' + k).textContent = Math.round(s[k] * 100);
  for (const k of ['contrast', 'brightness', 'dark', 'bright']) $('o-' + k).textContent = pct(s[k]);
  const round = kindOf(me) === 'solid', own = Boolean(me.source);      // an example or an opened object is a finished shape: nothing to build from
  $('f-depth').hidden = round;
  $('f-deep').hidden = !round;
  paintViews();
  document.querySelector(`[name=kind][value=${me.kind}]`).checked = true;
  $('cut').checked = me.cut;
  $('cut').parentElement.hidden = !own;
  for (const [kind, can, why] of [['solid', own ? state.status.solid : round, own ? 'Not installed. Run ./setup.sh --full3d in the app\'s folder.' : ''], ['relief', own || !round, '']]) {
    const e = document.querySelector(`[name=kind][value=${kind}]`);
    e.disabled = !can;
    e.parentElement.title = can ? '' : why || `${me.name} is a finished shape. To build it another way, add its picture with the plus button.`;
  }
  $('note').textContent = me.note; $('note').hidden = !me.note;
  $('f-rear').hidden = !round;
  $('rear').checked = s.rear;
  $('over').checked = state.over;
  for (const e of [...$('panel').children, ...document.querySelectorAll('#tools .tool'), $('advanced')]) if (!e.matches('.crystal')) e.inert = !state.objects.length;      // nothing there to change
  paintBlock();
  paintTiles();
  talk.paint();
  const [x, y] = s.light;
  $('pad').style.setProperty('--x', `${50 + x * 42}%`);
  $('pad').style.setProperty('--y', `${50 - y * 42}%`);
  $('pad').setAttribute('aria-valuetext', `${x < -0.15 ? 'left' : x > 0.15 ? 'right' : 'middle'}, ${y > 0.15 ? 'above' : y < -0.15 ? 'below' : 'level'}`);
}
/** Every change of the chosen object goes through here, whoever makes it. `live`: a slider is still moving. */
function change(patch, { live = false } = {}) {
  Object.assign(me.set, patch);
  if ('size' in patch) Object.assign(me, { want: patch.size, auto: false });
  fitIn(me);
  paint();
  relight();
  if (!ready().length) return Promise.resolve();
  for (const o of ready()) pose(o);
  if (live) { if (!settled()) waits(); return Promise.resolve(); }
  if (settled()) { readings(); return Promise.resolve(); }    // moved and brought back, or only the light has changed
  return lay();
}
const LIVE = ['size', 'depth', 'contrast', 'sculpt', 'layers', 'sharp', 'texture', 'folds', 'brightness', 'dark', 'bright', 'turn', 'near'];
for (const id of LIVE) $(id).addEventListener('input', (e) => change(meant(id, +e.target.value), { live: true }));
$('dots').addEventListener('input', (e) => change({ dots: state.machine.free ? +e.target.value : Math.min(DOTS.safe, e.target.value) }, { live: true }));
for (const id of ['width', 'deep']) $(id).addEventListener('input', (e) => change({ [id]: Math.abs(e.target.value) < 0.05 && e.target.matches(':active') ? 1 : 2 ** e.target.value }, { live: true }));      // half to double, true in the middle, which a drag finds easily
for (const id of [...LIVE, 'dots', 'width', 'deep']) $(id).addEventListener('change', () => { change({}); mark(); });
const pad = $('pad');
const aim = (e) => {
  const r = pad.getBoundingClientRect();
  let x = ((e.clientX - r.left) / r.width - 0.5) * 2, y = (0.5 - (e.clientY - r.top) / r.height) * 2;
  const l = Math.hypot(x, y);
  if (l > 0.95) { x *= 0.95 / l; y *= 0.95 / l; }
  change({ light: [x, y] }, { live: true });
};
pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); aim(e); });
pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) aim(e); });
pad.addEventListener('pointerup', mark);
pad.addEventListener('keydown', (e) => {
  const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
  if (!d) return;
  e.preventDefault();
  change({ light: me.set.light.map((v, i) => Math.max(-0.9, Math.min(0.9, v + d[i]))) }, { live: true });
  mark();
});
for (const r of document.querySelectorAll('[name=kind]')) r.addEventListener('change', () => { me.kind = r.value; me.set.layers = null; build(me); });
$('rear').addEventListener('change', () => { change({ rear: $('rear').checked }); mark(); });
$('over').addEventListener('change', () => { state.over = $('over').checked; for (const o of ready()) relight(o); mark(); });
$('cut').addEventListener('change', () => { me.cut = $('cut').checked; build(me); });
/** The safe limits on or off, wherever it is asked. Back on, nothing stays past them. */
const hold = (on) => { setMachine(clean({ ...state.machine, free: !on })); showMachine(); };
$('b-reset').addEventListener('click', () => {
  const m = state.machine, s = safeFor(m);
  if (m.limitXY >= s.limitXY && m.limitZ >= s.limitZ && m.wall >= s.wall) { m.free = false; store('machine', kept(m)); showMachine(); }      // closer gaps typed under Machine are the user's own: they stay
  plain(me);
  Object.assign(me, { set: same(me.start), auto: state.objects.length === 1, want: usualSize(me) });
  change({});
  mark();
});
$('advanced').open = stored('advanced', false);
$('advanced').addEventListener('toggle', () => store('advanced', $('advanced').open));
$('b-home').addEventListener('click', () => stage.home());
stage.controls.addEventListener('change', () => { $('b-home').hidden = !stage.away(); });

// ------------------------------------------------------------------------------------------------ the objects as a row of small pictures
const urls = new Map();
const pictureOf = (o) => { if (!o.photo) return ''; if (!urls.has(o.photo)) urls.set(o.photo, URL.createObjectURL(o.photo)); return urls.get(o.photo); };
function paintTiles() {
  const row = $('objects'), key = JSON.stringify([me.id, state.objects.map((o) => [o.id, o.name, o.building, Boolean(o.photo)])]);
  if (row.dataset.key === key) return;                        // sliders call this often
  row.dataset.key = key;
  const held = row.contains(document.activeElement) && document.activeElement !== $('b-plus');
  row.classList.toggle('many', state.objects.length > 2);
  row.replaceChildren(...state.objects.map((o) => {
    const tile = document.createElement('div'), b = document.createElement('button'), img = new Image();
    tile.className = 'tile' + (o === me ? ' on' : '') + (o.building ? ' building' : '');
    img.alt = o.name; img.draggable = false;
    if (o.photo) img.src = pictureOf(o);
    b.title = `${o.name}: choose it. Delete takes it out`;
    b.setAttribute('aria-pressed', o === me);
    b.append(img);
    b.addEventListener('click', () => choose(o));
    const x = document.createElement('button');
    x.className = 'away'; x.textContent = '×'; x.title = `Take ${o.name} out`; x.setAttribute('aria-label', x.title);
    x.addEventListener('click', () => remove(o));
    tile.append(b, x);
    tile.addEventListener('contextmenu', (e) => { e.preventDefault(); menu(o, e.clientX, e.clientY); });
    return tile;
  }), $('b-plus'));
  if (held) row.querySelector('[aria-pressed=true]')?.focus();      // the arrows and Delete go on working there (box.js)
  $('b-plus').disabled = state.objects.length >= MOST;
  $('more-copy').textContent = `Copy of ${me.name}`; $('more-copy').hidden = !me.shape;
}
/** Takes an object out of the crystal. After the last one the crystal is empty, ready for the next picture. */
function remove(o) {
  $('menu').hidden = true;
  if (!state.objects.includes(o)) return;
  const at = state.objects.indexOf(o), name = o.name;
  o.turn++;
  state.objects = state.objects.filter((v) => v !== o);
  if (!building()) { busy(''); stage.scan(false); }
  choose(me === o ? state.objects[Math.max(0, at - 1)] ?? nobody() : me, box.on);
  paint();
  mark();
  toast(`${name} is out of the crystal.${o.shape ? ' Undo brings it back.' : ''}`, true);
  return lay();
}
/** The menu of an object, where it was right-clicked. */
function menu(o, x, y) {
  if (!o) return;
  choose(o);
  const e = $('menu'), b = $('menu-delete');
  b.firstElementChild.textContent = `Delete ${o.name}`;
  e.hidden = false;
  e.style.left = `${Math.max(8, Math.min(x, innerWidth - e.offsetWidth - 8))}px`; e.style.top = `${Math.max(8, Math.min(y, innerHeight - e.offsetHeight - 8))}px`;
  b.onclick = () => { remove(o); $('view').focus({ preventScroll: true }); };
  b.focus({ preventScroll: true });
}
$('menu').addEventListener('contextmenu', (e) => e.preventDefault());
$('menu').addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); $('menu').hidden = true; $('view').focus({ preventScroll: true }); } });
for (const does of ['pointerdown', 'wheel', 'resize', 'blur']) addEventListener(does, (e) => { if (does === 'blur' ? e.target === window : !(e.target instanceof Node && $('menu').contains(e.target))) $('menu').hidden = true; }, { capture: true, passive: true });
/** Finds a place for an object that is new, and its size. The first one fills most of the crystal; the next ones start at half of what fits. */
function place(o, size) {
  const others = ready().filter((v) => v !== o);
  if (!size) Object.assign(o, { auto: !others.length, share: others.length ? 0.5 : 0.95 });
  for (const v of others) Object.assign(v, { auto: false, want: v.set.size });
  o.want = size ?? usualSize(o);
  fitIn(o);
  if (others.length) o.set.at = freeSpot(room(o), others.map(stands), safeIn());
  o.start = { ...same(o.set), size: o.start.size };
}
// The plus button: two kinds of pictures, each with an example and its prompt. What is changed in a prompt stays until the page is closed.
for (const [way, [kind, subject]] of Object.entries(WAYS)) $('ask-' + way).value = PROMPTS[kind].replace(/\[.*?\]/, `[${subject}]`);
const offer = () => {
  if (full()) return;
  $('n-solid').hidden = SITE || state.status.solid;           // the website does not know it before it is linked
  $('remover').checked = true; paintRemover();                // on again for every new picture
  $('d-add').showModal();
  for (const way of Object.keys(WAYS)) { const e = $('ask-' + way); e.style.minHeight = ''; e.style.minHeight = `${e.scrollHeight + 2}px`; }
};
$('b-plus').addEventListener('click', offer);
/** The background remover for the picture that is added now. Later it is a setting of the object, in the panel. */
function paintRemover() { $('n-remover').textContent = $('remover').checked ? 'Only the subject goes into the crystal.' : 'The full image goes into the crystal, with its background.'; }
for (const r of document.querySelectorAll('[name=remover]')) r.addEventListener('change', paintRemover);
let chosen;
for (const b of document.querySelectorAll('[data-upload]')) b.addEventListener('click', () => { chosen = b.dataset.upload; $('extra').click(); });
$('extra').addEventListener('change', (e) => { $('d-add').close(); open([...e.target.files], 'add', chosen, $('remover').checked); e.target.value = ''; });
for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', () => copy($('ask-' + b.dataset.copy)));
for (const b of document.querySelectorAll('[data-more]')) b.addEventListener('click', () => { $('d-add').close(); example(b.dataset.more, true); });
$('more-load').addEventListener('click', () => { $('d-add').close(); if (!full()) openShelves('add'); });
$('more-copy').addEventListener('click', () => {
  $('d-add').close();
  if (!me.shape || state.objects.length >= MOST) return;
  const o = object({ ...Object.fromEntries(WHOLE.map((k) => [k, me[k]])), id: ++ids, set: same(me.set), start: same(me.start), kind: me.shape.kind, building: false });
  state.objects.push(o);
  place(o, me.set.size);
  me = o;
  paint();
  arrive(o);
});

// ------------------------------------------------------------------------------------------------ picture -> shape
const isPicture = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|bmp|tiff?|gif)$/i.test(f.name || ''), isProject = (f) => /\.(atoms|json)$/i.test(f.name || '');
/** Something is in the crystal already: where does the new one go? 'add', 'new' or null. */
const whereTo = () => ask('Where should this picture go?', 'Add it as one more object, or start again with only this picture.', [['Add to this crystal', 'add'], ['Start a new crystal', 'new']]);
/** One picture, or several of the same subject: the first is the front. how: 'add', 'new', or not said. way: 'relief' or 'solid', or not said: then the picture decides. cut: take the background away */
async function open(files, how, way, cut = true) {
  const [file, ...sides] = files instanceof File ? [files] : [...(files || [])];
  if (!file) return;
  if (isProject(file)) { load(file, how); return; }
  if (![file, ...sides].every(isPicture)) { toast('That file is not a picture. Use JPG, PNG or WebP.'); return; }
  if (state.objects.length) how ??= await whereTo(); else how = 'new';
  if (!how || (how === 'add' && full())) return;
  const turn = ++state.turn;
  quiet();
  if (!await reach(turn)) return;
  busy('Opening the picture', 0.02);
  try {
    const p = await (await api('/api/picture', file, true)).json();
    for (const f of sides.slice(0, 5)) await api('/api/view/' + p.id, f, true);
    if (turn !== state.turn) return;
    const o = object({ source: p.id, name: (file.name || 'crystal').replace(/\.[^.]+$/, ''), photo: await small(file), cut });
    enter(o, how);
    await build(o, true, way);
  } catch (e) { if (turn === state.turn) { busy(''); toast(e.message); } }
}
function full() { if (state.objects.length >= MOST) toast(`A crystal can hold ${MOST} objects.`); return state.objects.length >= MOST; }
/** A small copy of a picture, for its tile and for the project file. */
async function small(blob) {
  try {
    const img = await createImageBitmap(blob), k = Math.min(1, 264 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    Object.assign(c.getContext('2d'), { imageSmoothingQuality: 'high' }).drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((yes) => c.toBlob(yes, 'image/webp', 0.86));
  } catch { return null; }                                    // a kind of picture this browser cannot show (TIFF)
}
/** One more object in the crystal, or the first of a new one. From the start page to the crystal. */
function enter(o, how) {
  const first = how !== 'add' || !state.objects.length;
  if (first) {
    for (const v of state.objects) v.turn++;
    if (state.objects.length) { steps.length = undone.length = 0; now = null; }      // into a crystal that was emptied: Undo still knows what was there
    title = ''; savedAs = '';
    state.objects = []; laidFor = null; layNo++; layDone = false; state.good = false;
    document.body.classList.remove('empty', 'busy');
    document.body.classList.add('ready');
    for (const k of ['panel', 'advanced', 'gauge', 'b-new', 'objects', 'tools', 'b-chat']) $(k).hidden = false;
    $('drop').hidden = true;
    pick('');
    stage.only([]);
    stage.setBlock(state.block);
    scrollTo(0, 0);                                           // on a phone the crystal is above the controls
    stage.idle = false;
    stage.resize();
    stage.view(-0.26, 0.09);
    for (const k of ['g-gap', 'g-wall', 'g-count']) $(k).textContent = '–';
  }
  state.objects.push(o);
  choose(o, false);
  paint(); paintCount();
}
/** Has this object been taken out, or its shape been asked for anew? */
const still = (o, turn) => turn === o.turn && state.objects.includes(o);
/** A finished shape goes to the engine. */
async function shapeOf(o, buffer) {
  const turn = o.turn, bytes = new Uint8Array(buffer.slice(0)), shape = await shapeIn(buffer);
  coming.delete(shape.key);
  if (!still(o, turn)) return false;
  Object.assign(o, { shape, bytes, views: shape.views || [], plan: null, frame: null, laid: null, building: false });
  return true;
}
/** The object is there: its dots, and one step of the history. */
async function arrive(o, first) {
  if (first) { place(o); if (o === me) paint(); }
  else {                                                      // a new shape of an object that is there already, thicker perhaps: near the glass it has to move
    const home = String(o.set.at) === String(o.start.at);
    fitIn(o);
    if (home) o.start.at = [...o.set.at];
  }
  tidy();
  await lay({ play: [o] });
  if (o === me && state.objects.length > 1) choose(o);
  mark();
  paint();
}
let bars = 0;
async function build(o, first = false, way) {
  if (!o.source) return;
  const turn = ++o.turn, wanted = () => still(o, turn), bar = ++bars, tell = (text, share) => { if (bar === bars) busy(text, share); };
  Object.assign(o, { building: true });
  if (o === me) frame(false);
  paint();
  stage.scan(true);
  tell('Building the shape', 0.02);
  safe('wait', 'Building the shape…');
  gate();
  try {
    const then = first && o.kind === 'relief' && way !== 'relief' ? (way === 'solid' ? 'solid' : 'views') : undefined;   // full 3D may follow (allRound): the app starts its engine meanwhile
    const { job } = await (await api('/api/shape', { id: o.source, kind: o.kind, cut: o.cut, keep: state.objects.map((v) => v.source).filter(Boolean), then })).json();
    let j;
    do {
      await sleep(350);
      if (!wanted()) return;
      j = await (await api('/api/job/' + job)).json();
      if (j.state === 'running') tell(j.step, j.share);
    } while (j.state === 'running');
    if (j.state === 'failed') throw new Error(j.error);
    tell('Reading the shape', 1);
    const buffer = await (await api(j.shape)).arrayBuffer(), added = o.shape?.built?.length;
    if (!wanted() || !await shapeOf(o, buffer)) return;
    if (o.edits.length) { o.edits = []; paintTools(); toast('This is a new shape, so what you drew by hand is gone.', true); }
    if (o.touch) { plain(o); toast(`This is a new shape${added ? ', without the parts that were added' : ''}. Enhance it again in AI Chat.`, true); }
    if (first) { Object.assign(o.set, fromPicture(o.shape.facts)); o.start = same(o.set); }
    dress(o);
    if (o.kind === 'solid') o.note = '';
    await arrive(o, first);
    if (first && wanted() && o.kind === 'relief' && (way === 'solid' || o.views.length > 1)) allRound(o, way !== 'relief');
  } catch (e) {
    if (!wanted()) return;
    o.building = false;
    if (!building()) { busy(''); stage.scan(false); }
    toast(e.message);
    if (o.shape) o.kind = o.shape.kind;                       // keep what was there
    else if (state.objects.length > 1) { state.objects = state.objects.filter((v) => v !== o); if (me === o) choose(state.objects.at(-1), false); } else safe('bad', 'No shape yet.');
    paint();
    if (ready().length) lay({ draft: false });
  }
}

/** The start settings the picture itself asks for: how light it is, and how deep its subject is. */
const fromPicture = ({ mean = 0.5, depth = START.depth } = {}) => ({ brightness: Math.max(-0.35, Math.min(0.4, (0.5 - mean) * 0.9)), depth: Math.min(RANGE.depth[1], Math.max(RANGE.depth[0], depth)) });

/** The usual light for this kind of shape. What the user has changed stays. */
function dress(o) {
  for (const [k, v] of Object.entries({ ...LOOK[o.shape.kind], brightness: fromPicture(o.shape.facts).brightness })) {
    if (Math.abs(o.set[k] - o.start[k]) < 0.004) o.set[k] = v;
    o.start[k] = v;
  }
}

// ------------------------------------------------------------------------------------------------ enhanced objects and the AI Chat
/** An enhanced object starts from the picture's own light; its sliders go on from there. */
function fine(o, list) {
  if (!o.touch) { o.full = o.lit; o.was = Object.fromEntries(Object.keys(FINE.relief).map((k) => [k, o.start[k]])); Object.assign(o.start, FINE[o.shape.kind]); Object.assign(o.set, FINE[o.shape.kind]); }
  o.touch = list;
}
/** Back to the plain conversion, with the light it had at its start. */
function plain(o) {
  if (!o.touch) return;
  Object.assign(o.start, o.was); Object.assign(o.set, o.was);
  o.touch = o.was = null;
}
/** Until the dots for the present settings are on the stage and checked. */
async function done(o) {
  if (laying !== crystal()) await change({});
  for (let n = 0; !settled(); n++) { if (!state.objects.includes(o) || n > 600) throw new Error('The dots could not be laid.'); await sleep(100); }
}
/** A shape that was built from this object's own (engine/build.js) takes its place. The figure stays where it was and as large, unless all of it together no longer fits. */
function rework(o, shape, bytes, { grow, deep, ...moved }) {
  const home = String(o.set.at) === String(o.start.at), s = o.set, [x, y, z] = s.at, [a, b] = RANGE.depth;
  Object.assign(o, { shape, bytes, edits: o.edits.map((e) => carried(e, moved)), want: o.want * grow, share: o.share * grow, plan: null, frame: null, laid: null });
  if (shape.kind === 'relief') for (const v of [s, o.start]) v.depth = Math.min(b, Math.max(a, v.depth * deep));
  fitIn(o);
  const mm = s.size / shape.across, [c, i] = turner(s.turn), [dx, dy, dz] = moved.off.map((v, k) => v * mm * [s.width, 1, shape.kind === 'solid' ? s.deep : 1][k]);
  s.at = seat(room(o), [x + dx * c + dz * i, y + dy, z + dz * c - dx * i], safeIn());
  if (home) o.start.at = [...s.at];
}
/** What the AI changed, step by step, so that it can take its own steps back: { o, was: the object before, is: in one word, after }. A change by the user in between ends the list. */
let trail = [];
const wordFor = (o) => JSON.stringify([o.shape.key, o.set, o.edits.map((e) => e.id), o.touch]);
async function tried(o, does) {
  if (o !== me) choose(o, box.on);
  if (trail.length && (trail.at(-1).o !== o || trail.at(-1).is !== wordFor(o))) trail = [];
  const was = copyOf(o), before = wordFor(o);
  try { return await does(); } finally {
    if (state.objects.includes(o) && wordFor(o) !== before) trail.push({ o, was, is: wordFor(o) });
    while (trail.length > 40 || new Set(trail.map((t) => t.was.shape)).size > 12) trail.shift();      // shapes are large
  }
}
const talk = chat({
  api, offer, mark: () => mark(), me: () => me, good: () => state.good, start: (o) => o.start, done,
  alive: (o) => state.objects.includes(o) && Boolean(o.shape),
  facts: (o) => `The figure: "${o.name}", a ${o.shape.kind === 'solid' ? 'full 3D figure' : 'photo relief, seen from its front'}, ${dims(o.shape, o.set).map(mm).join(' x ')} mm (at most ${mm(o.max)} mm on its longest side) in a crystal of ${state.block.map(mm).join(' x ')} mm. ${o.lit.toLocaleString('en')} dots. ${o.touch ? `Enhanced already, with ${o.touch.length - 1} areas and lines.` : 'A plain conversion so far: your first retouch turns it into an enhanced one, with body everywhere and the fades and fine lines of the picture.'}${o.shape.built?.length ? ` Parts added so far: ${o.shape.built.join(', ')}.` : ''} Sliders: dots ${Math.round(o.set.dots * 100)}, contrast ${Math.round(o.set.contrast * 100)}, lamp ${Math.round(o.set.sculpt * 100)}, brightness ${Math.round(o.set.brightness * 100)}, layers ${layersOf(o)}.`,
  touch: (o, list) => tried(o, async () => { if (list) fine(o, list); else plain(o); paint(); await done(o); }),
  set: (o, patch) => tried(o, async () => {
    if ('size' in patch) Object.assign(o, { want: patch.size, auto: false });
    Object.assign(o.set, tame({ ...o.set, ...patch }, o.set));
    paint();
    await done(o);
  }),
  /** Adds to the figure, or changes a piece of it. The new shape is there at once; its dots are laid meanwhile. */
  build: (o, tool, args) => tried(o, async () => {
    const from = o.shape, to = `s${++keys}`;
    coming.add(to);
    try {
      const r = await engine('build', { shape: from.key, to, tool, args, depth: o.set.depth });
      if (!state.objects.includes(o) || o.shape !== from) throw new Error('The figure was changed meanwhile. Look at it again.');
      rework(o, r.shape, r.bytes, r.change);
      paint();
      lay();
      return r;
    } finally { coming.delete(to); }
  }),
  /** Takes back the AI's own last steps. -> how many */
  undo(o, steps) {
    let n = 0;
    for (; n < steps && trail.at(-1)?.o === o && trail.at(-1).is === wordFor(o); n++) {
      const { was } = trail.pop(), other = was.shape !== o.shape;
      Object.assign(o, was, { set: same(was.set), start: same(was.start) }, other ? { plan: null, frame: null, laid: null } : {});
    }
    if (n) { fitIn(o); paint(); lay(); }
    return n;
  },
  /** The figure from any side: its surface, or its dots. ways: view.js */
  async view(o, ways, dots) {
    if (dots && !settled()) await done(o);
    const r = await engine('view', { shape: o.shape.key, depth: o.set.depth, ways, ...(dots ? { object: o.id, tones: tones() } : {}) });
    if (!r.pictures) throw new Error('There are no dots to look at yet.');
    return r.pictures;
  },
  async look(o, how) { if (!settled()) await done(o); const r = await engine('look', { object: o.id, tones: tones(), ...how }); if (!r.W) throw new Error('There are no dots to look at yet.'); return r; },
  opened: (on) => { document.body.classList.toggle('talks', on); if (on && HERE) connect(); },      // an AI may have been connected since
});

/** Several views were found, or full 3D was asked for: the relief of the front is there at once, the full 3D shape follows by itself. go: false if a relief was asked for. */
function allRound(o, go = true) {
  const many = o.views.length > 1; let found = many ? `Found these views: ${o.views.map((v) => SIDES[v].toLowerCase()).join(', ')}.` : 'Found one view only.';
  const can = many ? state.status.views : state.status.solid;
  if (go && can && !o.cut) found = 'The full image is used.';
  if (!can || !go) { o.note = `${found} This relief uses the front. For full 3D${many ? ' from all of them' : ''}, ${can ? 'choose Full 3D' : "run ./setup.sh --full3d in the app's folder"}.`; paint(); return; }
  o.note = `${found} Building full 3D ${many ? 'from them' : 'from it'} now, which takes a few minutes.${many ? '' : ' The sides it cannot see are a guess: a side and a back picture make them true.'} For the front relief, choose Photo relief.`;
  o.kind = 'solid';
  o.set.layers = null;
  build(o);
}
const SIDES = { front: 'Front', left: 'Left side', back: 'Back', right: 'Right side', none: 'Not used' };
function paintViews() {
  const o = me, many = o.views.length > 1;
  $('views').hidden = !o.source || !state.status.views || !(many || o.kind === 'solid');
  const key = [o.source, o.kind, ...o.views].join();
  if ($('views').hidden || $('views').dataset.key === key) return;      // painted already: sliders call this often
  $('views').dataset.key = key;
  $('views').firstElementChild.textContent = many ? 'Views of the subject. Correct a side if it is wrong.' : 'Full 3D guesses the sides it cannot see. More pictures make them true.';
  const row = $('views').querySelector('.row');
  row.replaceChildren(...(many ? o.views : []).map((side, at) => {
    const l = document.createElement('label'), img = new Image(), s = document.createElement('select');
    if (SITE) img.crossOrigin = 'anonymous';
    img.src = `${APP}/api/view/${o.source}/${at}`; img.alt = '';
    s.append(...Object.entries(SIDES).map(([v, t]) => new Option(t, v)));
    s.value = side; s.setAttribute('aria-label', `View ${at + 1} shows the`);
    s.addEventListener('change', async () => {
      try { o.views = (await (await api('/api/side', { id: o.source, at, side: s.value })).json()).sides; build(o); } catch (e) { toast(e.message); s.value = side; }
    });
    l.append(img, s);
    return l;
  }));
  $('b-side').hidden = o.views.length >= 6;
}
$('b-side').addEventListener('click', () => $('side').click());
$('side').addEventListener('change', async (e) => {
  const files = [...e.target.files], o = me;
  e.target.value = '';
  if (!files.length) return;
  if (!files.every(isPicture)) { toast('That file is not a picture. Use JPG, PNG or WebP.'); return; }
  try {
    let v;
    for (const f of files) v = await (await api('/api/view/' + o.source, f, true)).json();
    if (!state.objects.includes(o)) return;
    o.views = v.sides;
    o.kind = 'solid';
    o.set.layers = null;
    build(o);
  } catch (err) { toast(err.message); }
});

// Examples are finished shapes, on the website and in the app: nothing is converted.
async function example(name, more = false) {
  if (more && full()) return;
  state.turn++;
  const o = object({ name: name[0].toUpperCase() + name.slice(1), building: true, set: { ...same(START), ...EXAMPLES[name] } }), turn = o.turn;
  o.start = same(o.set);
  enter(o, more ? 'add' : 'new');
  busy('Opening the example', 0.5);
  gate();
  try {
    const [buffer, photo] = await Promise.all([loadShape(`example/${name}.bin`), fetch(`example/${name}.jpg`).then((r) => r.blob())]);
    o.photo = photo;
    if (still(o, turn) && await shapeOf(o, buffer)) { await arrive(o, true); if (!more && state.objects.length === 1) savedAs = asWord(); }      // nothing of the user's own in it yet
  } catch (e) { stage.scan(false); toast(e.message); if (still(o, turn)) { o.building = false; busy(''); if (state.objects.length > 1) remove(o); } }
}
for (const b of document.querySelectorAll('[data-example]')) b.addEventListener('click', () => example(b.dataset.example));

// ------------------------------------------------------------------------------------------------ the app on this computer
/** Ask the app what it can do. False when it is not running. */
async function connect() {
  try {
    const r = await fetch(APP + '/api/status');
    if (!r.ok) return false;
    state.status = await r.json();
    talk.use(HERE ? state.status.chat : '');
  } catch { return false; }
  holdOn();
  if (SITE) store('linked', true);
  paint();
  return true;
}
/** Before a picture is converted: on the website, wait until the app on this computer answers. False: the visitor gave up. */
async function reach(turn) {
  if (!SITE) return true;
  const d = $('d-app'), wanted = () => turn === state.turn, help = () => { if (wanted() && !d.open) d.showModal(); };
  const giveUp = () => { if (wanted()) state.turn++; };       // the visitor closed the window
  d.addEventListener('close', giveUp);
  const soon = setTimeout(help, 1200);                        // no answer yet: the browser is asking the visitor for permission
  let there = await connect();
  clearTimeout(soon);
  if (!there) help();
  while (!there && wanted()) {
    await new Promise((r) => setTimeout(r, 1500));
    if (wanted()) there = await connect();
  }
  d.removeEventListener('close', giveUp);
  if (!wanted()) return false;
  if (d.open) d.close();
  return true;
}
$('file').addEventListener('change', (e) => { open([...e.target.files]); e.target.value = ''; });
$('b-new').addEventListener('click', () => $('file').click());
addEventListener('dragover', (e) => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) document.body.classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('over'); });
// The ready prompts
for (const b of document.querySelectorAll('[data-prompt]')) b.addEventListener('click', () => {
  const box = $('prompt');
  box.hidden = false;
  box.value = PROMPTS[b.dataset.prompt];
  $('use').hidden = false;
  $('use').textContent = USES[b.dataset.prompt];
  copy(box);
  box.scrollIntoView({ block: 'nearest' });
});
async function copy(box) {
  box.select();
  try { await navigator.clipboard.writeText(box.value); toast(/\[.*\]/.test(box.value) ? 'Copied. Change the words in [brackets] to your subject.' : 'Copied.', true); } catch { toast('Press Ctrl+C to copy the prompt.', true); }
}
/** A picture dropped or pasted. Over the window of the plus button it becomes one more object, of the kind it was dropped on. */
function given(files, spot) {
  const adds = $('d-add').open;
  if (!files.length || (!adds && document.querySelector('dialog:modal'))) return;
  if (adds) $('d-add').close();
  open(files, adds ? 'add' : undefined, adds ? spot.closest?.('[data-way]')?.dataset.way : undefined, adds ? $('remover').checked : true);
}
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('over'); given([...e.dataTransfer.files], e.target); });
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].slice(0, 1); if (f.length) { e.preventDefault(); given(f, e.target); } });

// ------------------------------------------------------------------------------------------------ files
const HOW = {
  ply: 'In xTool Studio: Inner Engraving, import as a point cloud, choose Keep Size.',
  stl: 'Each dot is one tiny triangle. Import at scale 1.00, as dots, not as a model to fill. Enter the crystal size first.',
  dxf: 'Points only (DXF R12), in mm. Import at scale 1.',
  xyz: 'One dot on each line: x y z.',
};
/** The only measured speed found: 875 dots a second, xTool F2 Ultra UV (docs/RESEARCH.md). */
const took = (n) => { const min = n / 875 / 60; return `about ${min < 1.5 ? 'a minute' : min < 90 ? `${Math.round(min)} minutes` : `${(min / 60).toFixed(1)} hours`} at 875 dots a second, as measured on an xTool F2 Ultra UV. Other lasers differ`; };
let engraving = null;
async function prepare() {
  const format = $('format').value, list = ready();
  engraving = null;
  $('s-save').disabled = true;
  $('s-check').textContent = 'Checking every dot…';
  $('s-check').className = '';
  try {
    const r = await engine('file', { tones: tones(), format });
    if (format !== $('format').value) return;
    const m = state.machine, c = r.check, g = state.check;
    if (!r.safe) { $('s-check').textContent = c.count ? `Not saved: ${c.tooClose.toLocaleString('en')} pairs of dots are too close, or dots are too near the glass. Use a smaller size.` : 'No dots are lit. Raise Dot count.'; $('s-check').className = 'warn'; return; }
    const span = r.span.max.map((v, i) => (v - r.span.min[i]).toFixed(2)).join(' × '), skin = Math.max(...list.map((o) => (o.plan.layers > 1 ? o.plan.skin : 0)));
    const s = safeFor(m), count = c.count.toLocaleString('en'), risk = r.over.length && `Past the safe limits: ${r.risky ? `${r.risky.toLocaleString('en')} pairs of dots are closer than ${s.limitXY} mm across and ${s.limitZ} mm along the beam` : `the dots come within ${c.wall.toFixed(1)} mm of the glass (safe: ${s.wall} mm)`}. The crystal may crack or turn cloudy.`;
    const mb = r.blob.size / 1e6, much = c.count / (r.block[0] * r.block[1] * r.block[2]) > 5 && 'Very many dots for this crystal: it may turn milky.', big = format === 'ply' && mb > 100 && `The file is ${Math.round(mb)} MB. xTool advises at most 100 MB.`;
    $('s-check').textContent = [risk ? `${risk} Use a spare piece and low power.` : `Checked: all ${count} dots keep the gaps set for your ${m.type === 'uv' ? 'UV' : 'green'} laser. Another laser? Change it under Machine first.`, much, big].filter(Boolean).join(' ');
    $('s-check').className = risk ? 'risk' : much || big ? 'warn' : '';
    $('s-sheet').textContent = [
      risk && `WARNING. ${risk} For a spare piece only.`,
      `Laser: ${m.type === 'uv' ? 'UV, 355 nm' : 'green, 532 nm'}.`,
      `Crystal: ${blockName(r.block)} (width × height × depth of the picture).`,
      list.length > 1 && `In it: ${list.map((o) => `${o.name}, ${mm(o.set.size)} mm`).join('; ')}.`,
      'Lay the crystal on its back, so the front of the picture looks up at the laser. In any other position the gaps are not safe.',
      'Zero point: middle of the crystal. Units: mm.',
      HOW[format],
      `Layer height: ${PLANE} mm, if your software asks. Every dot lies on such a layer, deepest first.`,
      `Laser dots: ${count}, all inside ${span} mm. If the laser software shows other measures or another count, stop.`,
      `Gaps: ${g.gapXY.toFixed(3)} mm across, ${g.gapZ.toFixed(3)} mm along the beam. Skin: ${skin ? `${list.length > 1 ? 'up to ' : ''}${skin.toFixed(1)} mm deep` : 'the outer layer only'}.`,
      `Time: ${took(c.count)}.`,
      'Do not scale or turn this file there. For another size, change it here and save again.',
      'These are true positions inside the glass: set the glass index (K9: about 1.5) once, in the laser software only.',
      'Clean the glass. Try low pulse energy on a spare piece first.'].filter(Boolean).join('\n');
    engraving = { blob: r.blob, end: `${risk ? '-past-safe-limits' : ''}.${format}` };
    $('s-save').disabled = false;
  } catch (e) { $('s-check').textContent = e.message; $('s-check').className = 'warn'; }
}
const fileName = () => title || plainName(ready().slice(0, 3).map((o) => o.name).join('-')) || 'crystal';
$('b-save').addEventListener('click', () => {
  const list = ready();
  $('s-sheet').textContent = '';
  $('s-name').value = plainName(`${fileName()}-${list.length > 1 ? state.block.map(mm).join('x') : mm(list[0].set.size)}mm`);
  $('d-save').showModal();
  prepare();
});
$('format').addEventListener('change', prepare);
$('s-save').addEventListener('click', async () => {
  if (!engraving) return;
  const { blob, end } = engraving, name = await toFile(`${plainName($('s-name').value).replace(/\.(ply|stl|dxf|xyz)$/i, '') || 'crystal'}${end}`, () => blob, 'Engrave file').catch((e) => toast(`It could not be saved: ${e.message}`));
  if (name) toast(`Saved: ${name}`, true);
});
$('s-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('s-sheet').textContent); $('s-copy').textContent = 'Copied'; } catch { $('s-copy').textContent = 'Could not copy'; }
  setTimeout(() => { $('s-copy').textContent = 'Copy sheet'; }, 1800);
});

// A project: the crystal, every object with its shape, place, settings and strokes. Laser settings belong to the computer and stay out of it.
const APP_NAME = 'Atoms 3d Converter';
/** The crystal as it is now, as one file. bare: without the pictures it was made from; its objects show how they look in the crystal instead. */
async function project(bare, name) {
  const list = ready(), objects = await Promise.all(list.map(async (o) => {
    const photo = bare ? await stage.snap(264, o.id) : o.photo;
    return { name: name && list.length === 1 ? name : o.name, kind: o.shape.kind, bytes: o.bytes, photo: photo && new Uint8Array(await photo.arrayBuffer()), photoType: photo?.type,
      set: o.set, start: o.start, want: o.want, auto: o.auto, share: o.share, edits: o.edits, touch: o.touch, was: o.was };
  }));
  return pack({ app: APP_NAME, version: list.some((o) => o.shape.built) ? 2 : 1, block: state.block, over: state.over, me: list.indexOf(me), objects });
}

// Saving a model: the name, and where to. `title`: what the crystal in the work area was last saved or opened as; `savedAs`: the crystal, in one word, as it is kept somewhere.
let title = '', savedAs = '', shot = null, there = [], after = null;
const asWord = () => wordOf(picture()), unsaved = () => building() || (ready().length > 0 && asWord() !== savedAs);
const keepIn = () => document.querySelector('[name=k-to]:checked').value, sameName = () => there.find((m) => m.name.toLowerCase() === $('k-name').value.trim().toLowerCase());
async function paintKeep() {
  const to = keepIn(), full = $('k-name').value.trim();
  $('k-note').textContent = { mine: `Kept in this browser, for you only. Load and the home page show it. Clearing the browser's data deletes it, so save a file too if you want to be sure.`,
    file: picks ? 'You choose the folder next.' : `It goes to your browser's download folder. To choose a folder each time, turn on "Always ask you where to save files" in the browser's settings.`,
    home: `Shown to everyone on the home page, free for any use (CC0). It is on this computer until you publish the website.` }[to];
  $('k-with').hidden = to !== 'home' || !ready().some((o) => o.photo);
  const twin = to !== 'file' && sameName();
  $('k-twin').hidden = !twin;
  $('k-twin').textContent = twin ? `There is already a model named ${twin.name} here. Saving replaces it.` : '';
  $('k-save').textContent = twin ? 'Replace' : 'Save';
  $('k-save').disabled = !full || !shot;
}
async function readThere() {
  const to = keepIn();
  const list = to === 'file' ? [] : await (to === 'mine' ? mine() : free(MODELS)).catch(() => []);
  if (to === keepIn()) { there = list; paintKeep(); }
}
async function openKeep(then = null) {
  after = then; shot = null; there = [];
  $('k-name').value = fileName();
  document.querySelector('[name=k-to][value=mine]').checked = true;
  $('k-home').hidden = !state.status.owner;
  $('k-photo').checked = false;
  $('k-pic').removeAttribute('src');
  $('d-keep').showModal();
  $('k-name').select();
  readThere();
  for (let n = 0; n < 60 && (stage.playing || !settled()); n++) await sleep(100);      // the picture shows the finished crystal
  if (!$('d-keep').open) return;
  shot = await stage.snap();
  $('k-pic').src = URL.createObjectURL(shot);
  paintKeep();
}
$('p-save').addEventListener('click', () => openKeep());
$('k-pic').addEventListener('load', (e) => URL.revokeObjectURL(e.target.src));
$('k-name').addEventListener('input', paintKeep);
$('k-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('k-save').click(); } });
for (const r of document.querySelectorAll('[name=k-to]')) r.addEventListener('change', () => { there = []; paintKeep(); readThere(); });
const text64 = (blob) => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
$('k-save').addEventListener('click', async () => {
  const name = $('k-name').value.replace(/\s+/g, ' ').trim(), to = keepIn(), list = ready(), word = asWord(), then = after;
  if (!name || !shot || !list.length) return;
  const facts = { name, kind: list.every((o) => o.shape.kind === 'solid') ? 'solid' : 'relief', block: [...state.block], objects: list.length };
  $('k-save').disabled = true;
  try {
    let said;
    if (to === 'file') {
      const as = await toFile(`${plainName(name).replace(/\.atoms$/i, '') || 'model'}.atoms`, () => project(), 'Atoms model');
      if (!as) return;
      title = as.replace(/\.atoms$/i, ''); said = `Saved: ${as}`;
    } else if (to === 'mine') {
      there = await mine().catch(() => []);
      await shelve({ ...facts, picture: shot }, await project(), sameName()?.id);
      title = plainName(name); said = `${name} is in My models.`;
    } else {
      await publish(APP, 'add', { ...facts, picture: await text64(shot), file: await text64(await project(!$('k-photo').checked, name)) });
      title = plainName(name); said = `${name} is on your home page. Everyone sees it after you publish the website.`;
    }
    savedAs = word;
    $('d-keep').close();
    toast(said, true);
    if (then) then();
  } catch (e) { toast(e.message); } finally { paintKeep(); }
});

// Loading a model: from My models, from the free ones, or from a file.
async function paintShelves() {
  const go = (get) => async () => {
    $('d-load').close();
    busy('Opening the model', 0.05);
    try { const { file, name } = await get(); await load(file, loadHow, name); } catch (e) { busy(''); toast(e.message); }
  }, text = loadHow === 'add' ? 'Add' : 'Open';
  const both = await Promise.allSettled([mine(), free(MODELS)]), [my, all] = both.map((r) => r.value ?? []);
  $('l-mine').replaceChildren(...my.map((m) => own(m, { text, go: go(async () => ({ file: await fileOf(m.id), name: m.name })) }, paintShelves, toast)));
  $('l-none').hidden = my.length > 0;
  $('l-none').textContent = both[0].reason ? 'This browser does not keep models, as in a private window. Load them from files.' : 'Nothing saved yet. Save puts your crystal here.';
  $('l-free').replaceChildren(...all.map((m) => modelCard(m, freeFile(MODELS, m, 'webp'), { text, go: go(() => fetchFree(MODELS, m.id)) },
    state.status.owner ? [{ text: 'Take off the home page', sure: 'Take it off for everyone?', go: async () => { try { await publish(APP, 'remove', { id: m.id }); await paintShelves(); } catch (e) { toast(e.message); } } }] : [])));
  $('l-off').hidden = all.length > 0;
}
/** Is there a model to show at once? Chosen on the home page: #mine=ID or #free=ID. */
async function wished() {
  const [, shelf, id] = location.hash.match(/^#(mine|free)=([\w-]{1,80})$/) ?? [];
  if (!shelf) return false;
  history.replaceState(null, '', location.pathname + location.search);      // a reload does not take you back to it
  busy('Opening the model', 0.05);
  try {
    const m = shelf === 'free' ? await fetchFree(MODELS, id) : { ...(await mine()).find((v) => v.id === id), file: await fileOf(id) };
    await load(m.file, undefined, m.name);
  } catch (e) { busy(''); toast(e.message); }
  return true;
}
addEventListener('hashchange', wished);

// The name at the top leads to the home page, where the models are. What is not saved would be gone.
$('b-logo').href = `${HOME}#models`;
$('b-logo').addEventListener('click', async (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || !unsaved()) return;
  e.preventDefault();
  const leave = () => { location.href = $('b-logo').href; }, can = ready().length > 0 && !building();
  const answer = await ask('Save before you leave?', building() ? 'A shape is still being built. If you leave now, it is lost.' : 'This crystal has changes that are not saved. On the home page they are gone.', [...(can ? [['Save', 'save']] : []), ['Leave without saving', 'go']]);
  if (answer === 'go') leave(); else if (answer === 'save') openKeep(leave);
});
/** A file from any Load button, or dropped on the page: a project, or laser settings as an earlier version saved them. how: 'add' puts what is in a project into this crystal; not said: the user is asked. */
async function load(file, how, name) {
  if (!file) return;
  try {
    const [a, b] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if (a === 0x1f && b === 0x8b) { await openProject(file, how, name ?? file.name?.replace(/\.atoms$/i, '') ?? ''); return; }
    let got = null;
    try { got = JSON.parse(await file.text()); } catch { /* something else */ }
    if (!SAFE[got?.laser?.type]) throw new Error('This is not a project file of this app.');
    setMachine(clean(later(got.laser)));
    showMachine();
    toast('The laser settings are loaded.', true);
  } catch (e) { busy(''); toast(e.message); }
}
/** Settings from a file: only what the page knows, inside what its controls allow. */
function tame(raw, base) {
  const s = same(base), num = (k, a, b) => { if (Number.isFinite(raw?.[k])) s[k] = Math.min(b, Math.max(a, raw[k])); };
  num('size', 0.1, CRYSTAL.most); num('depth', ...RANGE.depth); num('width', ...RANGE.width); num('deep', ...RANGE.deep); num('turn', -180, 180); num('dots', 0, state.machine.free ? DOTS.most : DOTS.safe);
  num('contrast', -2, 5); num('sculpt', 0, 2); num('sharp', 0, 2); num('texture', 0, 2); num('folds', 0, 2); num('brightness', -1, 1); num('dark', -1, 1); num('bright', -1, 1);
  if (raw?.detail >= 0) for (const k of ['sharp', 'texture', 'folds']) if (Number.isFinite(raw[k])) s[k] = Math.min(2, s[k] * raw.detail);      // projects from when one more slider turned these three together
  s.layers = Number.isInteger(raw?.layers) ? Math.min(LAYERS.most, Math.max(1, raw.layers)) : null;
  s.rear = Boolean(raw?.rear);
  for (const [k, n, most] of [['light', 2, 0.98], ['at', 3, CRYSTAL.most]]) if (Array.isArray(raw?.[k]) && raw[k].length === n && raw[k].every((v) => Math.abs(v) <= most)) s[k] = [...raw[k]];
  return s;
}
/** What a project says about an enhanced object: the list, if every entry of it makes sense. */
function touched(raw, start) {
  if (!Array.isArray(raw.touch) || !raw.touch.length) return {};
  try { return { touch: raw.touch.slice(0, 400).map(entry), was: Object.fromEntries(Object.keys(FINE.relief).map((k) => [k, tame(raw.was, start)[k]])) }; } catch { return {}; }
}
async function openProject(file, how, name) {
  if (!state.objects.length) how = 'new';
  how ??= await ask('Where should this project go?', 'Add its objects to the crystal you have now, or open it in place of that crystal.', [['Add to this crystal', 'add'], ['Open it instead', 'new']]);
  if (!how || (how === 'add' && full())) { busy(''); return; }
  busy('Opening the model', 0.2);
  const p = await unpack(file), list = Array.isArray(p.objects) ? p.objects.slice(0, MOST) : [];
  if (p.app !== APP_NAME || !list.length || !list.every((o) => o.bytes instanceof Uint8Array)) throw new Error('This is not a project file of this app.');
  if (![1, 2].includes(p.version)) throw new Error('This project was made with a newer version of the app.');
  state.turn++;
  const sides = Array.isArray(p.block) && p.block.length === 3 && p.block.every((v) => v > 0) ? p.block : CRYSTAL.start, shapes = new Map(), made = [];
  for (const [i, raw] of list.entries()) {                    // the shapes first: a broken file changes nothing. A project from before Sharpness was there keeps its look
    if (!shapes.has(raw.bytes)) shapes.set(raw.bytes, await shapeIn(raw.bytes.slice().buffer));
    const shape = shapes.get(raw.bytes), start = tame(raw.start, { ...START, sharp: 0 }), edits = Array.isArray(raw.edits) ? raw.edits.filter((e) => e?.near) : [];
    strokesFrom(Math.max(0, ...edits.map((e) => e.id || 0)));
    made.push(object({ name: String(raw.name ?? 'object').slice(0, 120), photo: raw.photo instanceof Uint8Array ? new Blob([raw.photo], { type: /^image\/[\w.+-]+$/.test(raw.photoType) ? raw.photoType : 'image/webp' }) : null, kind: shape.kind, shape, bytes: raw.bytes, start,
      set: tame(raw.set, start), want: Number.isFinite(raw.want) ? raw.want : 40, auto: Boolean(raw.auto) && list.length === 1, share: raw.share > 0 && raw.share <= 100 ? raw.share : 0.5, edits, ...touched(raw, start) }));
    busy('Opening the model', 0.2 + (0.6 * (i + 1)) / list.length);
  }
  if (how === 'add') { for (const s of shapes.values()) coming.delete(s.key); await join(made); return; }
  const least = leastSide();
  state.block = sides.map((v) => Math.min(CRYSTAL.most, Math.max(least, v)));
  state.over = p.over !== false;
  for (const [i, o] of made.entries()) enter(o, i ? 'add' : 'new');
  for (const s of shapes.values()) coming.delete(s.key);
  for (const o of made) fitIn(o);
  choose(made[p.me] ?? made[0], false);
  await lay({ play: made });
  now = null; steps.length = undone.length = 0;
  mark();
  paint();
  title = plainName(name); savedAs = asWord();
}
/** Objects of a saved project come into the crystal that is there, each with its own settings: at its saved size if there is room beside the others, else smaller. */
async function join(made) {
  const come = made.slice(0, MOST - state.objects.length), left = made.length - come.length;
  for (const o of come) {
    const usual = o.start, others = ready();
    o.auto = false;
    state.objects.push(o);
    place(o, o.set.size);
    const a = stands(o);
    if (others.map(stands).some((b) => a.min.every((v, k) => v < b.max[k] - 0.5 && b.min[k] < a.max[k] - 0.5))) { o.share = 0.5; place(o, Math.min(o.set.size, usualSize(o))); }
    o.start = { ...usual, at: [...o.set.at], size: o.start.size };
  }
  if (come.length) choose(come[0], false);
  paint();
  await lay({ play: come });
  if (come.length && state.objects.includes(come[0])) choose(come[0]);
  mark();
  paint();
  if (left) toast(`A crystal can hold ${MOST} objects: ${left} of the project ${left > 1 ? 'were' : 'was'} left out.`);
}
let loadHow;
function openShelves(how) { loadHow = how; $('t-load').textContent = how === 'add' ? 'Add a saved model' : 'Load a model'; $('d-load').showModal(); $('d-load').scrollTop = 0; paintShelves(); }
for (const id of ['p-load', 'start-load']) $(id).addEventListener('click', () => openShelves());
$('l-file').addEventListener('click', () => { $('d-load').close(); $('loads').click(); });
$('loads').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; load(f, loadHow); });

// ------------------------------------------------------------------------------------------------ the machine
/** Laser settings from a file or an earlier visit: only what the page knows, inside what its fields allow. */
function clean(raw) {
  const type = SAFE[raw?.type] ? raw.type : MACHINE.type, s = SAFE[type], num = (v, a, b, or) => (v >= a && v <= b ? +v : or);
  return keep({ ...MACHINE, type, free: Boolean(raw?.free), strength: num(raw?.strength, STRENGTH.least, STRENGTH.most, 1), limitXY: num(raw?.limitXY, 0.02, 0.5, s.limitXY), limitZ: num(raw?.limitZ, 0.02, 1, s.limitZ), wall: num(raw?.wall, 1, 20, s.wall) });
}
/** Laser settings to keep. `v`: 2 since the limits moved closer; settings from before that hold the usual limits of then, not the user's own, move along. */
function kept(m) { return { v: 2, ...m }; }
function later(m) {
  const was = !m?.v && BEFORE[m?.type];
  return was && m.limitXY === was[0] && m.limitZ === was[1] ? { ...m, limitXY: SAFE[m.type].limitXY, limitZ: SAFE[m.type].limitZ } : m;
}
/** What this browser remembers. A machine kept by an early version has no laser type: limits it had below the safe ones stay, but are marked as such. */
function known(old) {
  if (old.type || !Object.keys(old).length) return clean(later(old));
  const m = clean({ ...later({ ...SAFE.green, ...old, type: 'green' }), free: true }), s = SAFE.green;
  return { ...m, free: m.limitXY < s.limitXY || m.limitZ < s.limitZ || m.wall < s.wall };
}
function showMachine() {
  const m = state.machine;
  $('m-type').value = m.type; $('m-hold').checked = !m.free;
  $('m-xy').value = m.limitXY; $('m-z').value = m.limitZ; $('m-wall').value = m.wall;
  paintStrength();
  noteMachine();
}
/** The slider and the six grey steps beside it: how white this laser's dots come out. */
function paintStrength() {
  const m = state.machine, x = Math.log2(m.strength), full = (0.56 * LAYERS.relief) / (1.02 * m.limitXY) ** 2;       // dots per mm2 of the full step, as testblock.js lays it
  $('m-strength').value = x; $('m-strength').style.setProperty('--at', `${50 + 50 * x}%`);
  $('o-strength').textContent = `${Math.round(100 * m.strength)}%`;
  STEPS.forEach((share, k) => { const v = Math.round(255 * Math.min(1, 1.055 * white(full * share, m) ** (1 / 2.4) - 0.055)); $('m-steps').children[k].style.background = `rgb(${v} ${v} ${v})`; });
}
$('m-strength').addEventListener('input', (e) => { state.machine.strength = 2 ** e.target.value; stage.setLaser(state.machine); paintStrength(); });
$('m-strength').addEventListener('change', () => store('machine', kept(state.machine)));
function noteMachine(raised) {
  const { type, free } = state.machine, s = SAFE[type], values = `${s.limitXY} mm across, ${s.limitZ} mm along the beam, ${s.wall} mm to the glass`;
  $('m-note').className = free ? 'risk' : 'hint';
  for (const [id, least] of [['m-xy', s.limitXY], ['m-z', s.limitZ], ['m-wall', s.wall]]) $(id).classList.toggle('under', free && +$(id).value < least);
  $('m-note').textContent = free ? `Safe limits are off: closer gaps count here, and Dot count can go past its red line. Below ${values}, dots can join up, turn cloudy or break the crystal. Use a spare piece, low power and laser glasses.`
    : `${raised ? `${raised} ` : ''}The closest reported to work with ${type === 'uv' ? 'UV' : 'green'} lasers: ${values}. Wider is safer.`;
  $('m-gaps').textContent = type === 'uv' ? '0.03 to 0.08 mm' : '0.05 to 0.12 mm';
  if (win.open) putWindow();                                  // its height has changed
}
/** New laser settings count at once, for every object in the crystal. */
function setMachine(m) {
  const old = JSON.stringify(state.machine), most = Math.max(1, (Math.min(...state.block) - 10) / 2);      // something has to fit between the walls
  state.machine = { ...m, wall: Math.min(m.wall, Math.max(most, m.free ? 0 : SAFE[m.type].wall)) };
  store('machine', kept(state.machine));
  stage.setLaser(state.machine);
  if (JSON.stringify(state.machine) === old) return;
  if (!state.machine.free) for (const o of state.objects) o.set.dots = Math.min(DOTS.safe, o.set.dots);
  for (const o of ready()) fitIn(o);
  if (box.on) stage.setRoom(safeIn());
  change({});
  mark();
}
$('m-type').addEventListener('change', () => { setMachine(clean({ type: $('m-type').value })); showMachine(); });
for (const id of ['m-hold', 'm-xy', 'm-z', 'm-wall']) $(id).addEventListener('change', () => {
  const asked = { type: $('m-type').value, strength: state.machine.strength, free: !$('m-hold').checked, limitXY: +$('m-xy').value, limitZ: +$('m-z').value, wall: +$('m-wall').value };
  setMachine(clean(asked));
  const m = state.machine;
  showMachine();
  noteMachine(asked.limitXY < m.limitXY || asked.limitZ < m.limitZ || asked.wall < m.wall ? 'Raised to the safe limit.' : asked.wall > m.wall ? `At most ${mm(m.wall)} mm in this crystal, so that something still fits.` : '');
});
// Its window leaves the page in use, so that the crystal shows every change. It opens under its button, near the pointer, and is moved by its top bar; on a phone it is a sheet below the crystal (style.css).
const win = $('d-machine'), grip = $('m-grab'), EDGE = 8;
let winAt = null, pulls = null;                               // null: not moved since it was opened
const underButton = () => { const r = $('b-machine').getBoundingClientRect(); return [r.right - win.offsetWidth, r.bottom + EDGE]; };
function putWindow([x, y] = winAt ?? underButton()) {
  const at = [Math.max(EDGE, Math.min(x, innerWidth - win.offsetWidth - EDGE)), Math.max(EDGE, Math.min(y, innerHeight - win.offsetHeight - EDGE))];
  win.style.setProperty('--x', `${at[0]}px`); win.style.setProperty('--y', `${at[1]}px`);
  return at;
}
const moveWindow = (at) => { winAt = putWindow(at); };
grip.addEventListener('pointerdown', (e) => {
  if (e.button || phone.matches || e.target.closest('button')) return;
  const r = win.getBoundingClientRect();
  pulls = [e.clientX - r.left, e.clientY - r.top];
  grip.setPointerCapture(e.pointerId);
});
grip.addEventListener('pointermove', (e) => { if (pulls) moveWindow([e.clientX - pulls[0], e.clientY - pulls[1]]); });
grip.addEventListener('lostpointercapture', () => { pulls = null; });
grip.addEventListener('keydown', (e) => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], r = win.getBoundingClientRect(), by = e.shiftKey ? 60 : 12;
  if (!d || e.target !== grip || phone.matches) return;
  e.preventDefault();
  moveWindow([r.left + d[0] * by, r.top + d[1] * by]);
});
addEventListener('resize', () => { if (win.open) putWindow(); });
$('m-about').addEventListener('toggle', () => { if (win.open) putWindow(); if ($('m-about').open) $('m-test').scrollIntoView({ block: 'nearest' }); });
win.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); win.close(); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && win.open && !e.defaultPrevented && !document.querySelector('dialog:modal')) win.close(); });      // after the brush and the box, which take Escape first
$('b-machine').addEventListener('click', () => { if (win.open) { win.close(); return; } winAt = null; win.show(); showMachine(); });
$('m-test').addEventListener('click', async () => { const r = await engine('test', { machine: state.machine }); download(r.blob, 'test-crystal-80x50x50.ply'); });

// ------------------------------------------------------------------------------------------------ start
/** Before the first picture: an atom made of dots in the glass. */
function atom() {
  const xyz = [], normal = [], lum = [], rank = [], put = (x, y, z, l) => { xyz.push(x, y, z); normal.push(0, 0, 127); lum.push(l); rank.push(Math.random() * 0.6); };
  for (let i = 0; i < 9000; i++) {                            // nucleus
    const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = 5.2 * Math.cbrt(0.55 + 0.45 * Math.random()), s = Math.sqrt(1 - u * u);
    put(r * s * Math.cos(a), r * u, r * s * Math.sin(a), 255);
  }
  for (let k = 0; k < 3; k++) {
    const t = (k * Math.PI) / 3 + 0.26, c = Math.cos(t), s = Math.sin(t), ring = (a, w, l) => {
      const x = 20 * Math.cos(a) + (Math.random() - 0.5) * w, y = 7.5 * Math.sin(a) + (Math.random() - 0.5) * w, z = 15 * Math.sin(a) + (Math.random() - 0.5) * w;
      put(x * c - y * s, (x * s + y * c) * 1.32, z, l);
    };
    for (let i = 0; i < 15000; i++) ring(Math.random() * 6.283, 0.8, 190);
    for (let i = 0; i < 2600; i++) { const a = k * 2.1 + 0.6; ring(a, 3.4 * Math.cbrt(Math.random()), 255); }
  }
  return { count: rank.length, xyz: Float32Array.from(xyz), normal: Int8Array.from(normal), lum: Uint8Array.from(lum), rank: Float32Array.from(rank) };
}
arrange();
paint();
paintTools();
stage.setLaser(state.machine);
stage.setBlock([60, 80, 50], true);
stage.setTone({ brightness: 0.3, contrast: 0, sculpt: 0, light: [0, 0] });
stage.setDots(atom(), true);
stage.idle = true;
if (!HERE) $('how').textContent = 'or drop it anywhere, or paste it. The app on your computer converts it: the picture is not sent to this website.';
if (!SITE) connect().then((ok) => { if (!ok) toast('The app on this computer is not answering. Start it again.'); });
wished().then((does) => (does ? [] : take())).then((files) => {
  if (files.length) open(files);                              // chosen on the home page
  else if (SITE && (HERE || stored('linked', false))) connect();        // have the app's abilities ready
});
