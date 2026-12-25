// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The page: one state object, the controls that change it, and the three things that answer: the engine (dots), the stage
// (picture) and the server (shapes).
import { Stage } from './stage.js';
import { lightControls } from './light.js';
import { Brush } from './brush.js';
import { MACHINE, SAFE, DOTS, PLANE, safeFor, held as keep, past, pressed, budgetFor, fillFor, LAYERS, blocksFor, largest, blockFor, maxSize } from './engine/auto.js';
import { shapeSize, loadShape } from './engine/shape.js';
import { PROMPTS, USES } from './prompts.js';
import { EXAMPLES } from './example/examples.js';
import { take } from './handoff.js';

// The app serves this page at its root. On the website it is in /web/, and there the app on the visitor's own computer does the work.
const SITE = location.pathname.includes('/web/'), APP = SITE ? 'http://127.0.0.1:8353' : '';

// The app stops when its last tab is gone. One tab at a time holds the line; when it closes, the next takes over.
let held = false;
function holdOn() {
  if (held) return;
  held = true;
  const hold = () => new Promise(() => {
    const line = new EventSource(APP + '/api/tab');
    addEventListener('pagehide', () => { navigator.sendBeacon(APP + '/api/bye', 'bye'); line.close(); });
  });
  if (navigator.locks) navigator.locks.request('atoms-tab', hold); else hold();
}
if (!SITE) holdOn();

const $ = (id) => document.getElementById(id);
// `layers`: null = the usual skin for this kind of shape. `brightness` evens out dark and light pictures; it is set once, from the picture, and has no control of its own.
const START = { size: 50, depth: 0.38, width: 1, deep: 1, block: 'auto', dots: DOTS.start, contrast: 1, sculpt: 1, light: [-0.4, 0.5], layers: null, texture: 0.5, folds: 0.5, dark: 0, brightness: 0 };
const state = {
  id: null, kind: 'relief', cut: true, shape: null, max: 100, plan: null, check: null, edits: [], lit: 0,      // edits: the strokes of Erase and Add dots, oldest first
  set: { ...START }, start: { ...START }, machine: known(stored('machine', {})), status: { solid: false }, turn: 0,
};
const stage = new Stage($('view'), { width: $('l-width'), height: $('l-height'), depth: $('l-depth') });
document.body.classList.add('empty');

// ------------------------------------------------------------------------------------------------ small helpers
function stored(key, other) { try { return JSON.parse(localStorage.getItem('atoms.' + key)) ?? other; } catch { return other; } }
function store(key, v) { try { localStorage.setItem('atoms.' + key, JSON.stringify(v)); } catch { /* private window: settings last until it closes */ } }
const mm = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));
const blockName = (b) => b.map(mm).join(' × ') + ' mm';
let toastTimer;
function toast(text, good = false) { $('toast').textContent = text; $('toast').classList.toggle('good', good); $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 9000); }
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

// ------------------------------------------------------------------------------------------------ the engine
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

const depthMm = () => state.set.size * state.set.depth;
// What asks for new dots. The dot count does so only past the safe mark, or when a large figure has more room than the dots laid so far (`need`).
const PLACED = ['size', 'depth', 'width', 'deep', 'block'];
const layersOf = (s) => s.layers ?? LAYERS[state.kind];
const placed = (s) => JSON.stringify(PLACED.map((k) => s[k]));
const wishOf = (s, need = Infinity) => JSON.stringify([placed(s), layersOf(s), { ...pressed(state.machine, s.dots), free: 0 }, Math.min(need, budgetFor(s.dots))]);
const shaped = () => wishOf(state.set, state.plan?.need);
const form = () => ({ size: state.set.size, depth: depthMm(), width: state.set.width, deep: state.set.deep });
const tone = () => {
  const { brightness, contrast, sculpt, light, texture, folds, dark, dots } = state.set, round = state.kind === 'solid';
  return { brightness, contrast, sculpt, light, texture, folds, dark, fill: fillFor(dots), level: state.plan?.level ?? 1, front: state.plan?.front, dense: state.plan?.dense, limb: round ? 0.45 : 0, rear: round && $('rear').checked ? 0.9 : 0 };
};
let laidFor = null, layNo = 0, layDone = false;        // the wish the dots on the stage answer; is it the final set?

const settled = () => layDone && laidFor?.key === shaped();  // the final dots for the present settings are on the stage

/** In glass, or solid to study a full 3D figure. A relief has no far side, so it has no choice. */
function look() {
  const round = state.shape?.kind === 'solid', p = state.plan;
  $('look').hidden = !state.shape;
  $('see').hidden = !round;
  const way = round ? document.querySelector('[name=look]:checked').value : 'glass';
  $('h-slice').hidden = way !== 'slice';
  $('h-view').hidden = way === 'slice';
  if (p?.gapXY) stage.setLook(way, 5 * p.gapXY, 1 + p.skin);
  paintTools();
}
lightControls($('light'), stage);
for (const r of document.querySelectorAll('[name=look]')) r.addEventListener('change', look);
$('cutat').addEventListener('input', (e) => { e.target.style.setProperty('--at', `${(e.target.value * 50) + 50}%`); stage.cutAt(+e.target.value); });

/** Lay the real dots for the present size. Resolves when they are on the stage and checked. */
async function lay({ play = false, draft = true } = {}) {
  if (!state.shape) return;
  const no = ++layNo, s = state.set;
  layDone = false;
  safe('wait', 'Laying dots…');
  $('b-save').disabled = true;
  document.body.classList.add('busy');
  brush.cancel();
  const set = { ...s }, wish = { ...form(), block: s.block, dots: s.dots, layers: s.layers, set }, edits = state.edits.slice();
  let now = ['Laying dots', 0.03], shown = !$('busy').hidden;
  const soon = setTimeout(() => { shown = true; if (no === layNo) busy(...now); }, 120);      // quick answers need no bar
  const put = (d) => {
    const first = !stage.points.visible;
    state.plan = d.plan;
    stage.setTone(tone());
    stage.setBlock(d.plan.block, first && !play);
    stage.setDots(d.dots, play && !d.draft);
    stage.points.visible = true;
    laidFor = d.draft ? wish : { ...wish, key: wishOf(set, d.plan.need) };
    look();
    restretch();
    labels(d.plan.block);
    brush.fit({ frame: { extent: d.extent, shift: d.plan.shift }, gap: d.plan.gapXY, deep: state.shape.kind === 'solid' ? 1 + d.plan.skin : Infinity });
  };
  try {
    const r = await engine('lay', { settings: wish, machine: state.machine, draft: draft && !play, edits }, (d) => {
      if (no !== layNo) return;
      if (d.dots) put(d); else { now = [d.step, d.share]; if (shown) busy(...now); }
    });
    if (r.skipped || no !== layNo) return;
    state.plan = r.plan;
    if (!r.plan.block) { safe('bad', 'This size does not fit the largest crystal.'); return; }
    state.check = r.check;
    layDone = true;
    readings();
    if (shown) busy('Counting', 0.97);
    await count();
    if (edits.length !== state.edits.length || edits.some((e, i) => e !== state.edits[i])) respace();
  } catch (e) { if (no === layNo) { safe('bad', 'The dots could not be laid.'); toast(e.message); } } finally {
    clearTimeout(soon);
    if (no === layNo) { document.body.classList.remove('busy'); if (shown && !spacing) unbusy(500); }
  }
}
/** If a slider moved on while dots were being laid, show the old ones stretched to the new size. */
function restretch() {
  if (!laidFor) return;
  const now = shapeSize(state.shape, form()), then = shapeSize(state.shape, laidFor);
  stage.stretch(now[0] / then[0], now[1] / then[1], now[2] / then[2]);
}
/** The dots the file will have. One question at a time; a slider that has moved on asks again. */
let counting = false, stale = false;
async function count() {
  if (counting) { stale = true; return; }
  counting = true;
  do {
    stale = false;
    const r = await engine('count', { tone: tone() });
    if (!layDone) break;                                      // new dots are on their way: they are counted when they come
    state.lit = r.shown;
    $('g-count').textContent = $('o-dots').textContent = r.shown.toLocaleString('en');
  } while (stale);
  counting = false;
}
function relight() { stage.setTone(tone()); if (settled()) count(); }

function safe(kind, text) { $('safe').className = 'safe ' + kind; $('safe').lastElementChild.textContent = text; }
function readings() {
  const c = state.check, m = state.machine, p = state.plan;
  const good = c.count > 0 && c.tooClose === 0 && !c.broken && c.clipped < 0.001 && c.wall >= m.wall - 1e-3;
  $('g-gap').innerHTML = `${p.gapXY.toFixed(3)} mm <small>limit ${m.limitXY}</small>`;
  $('g-wall').innerHTML = `${c.wall.toFixed(1)} mm <small>limit ${m.wall}</small>`;
  state.over = good ? past(m, { ...p, wall: c.wall }) : [];
  if (state.over.length) safe('risk', 'Past the safe limits: the crystal may crack.');
  else safe(good ? 'ok' : 'bad', !good ? 'Not safe. Use a smaller size.' : 'Dots keep the safe gap.' + (state.set.size < 25 ? ' Fine features will be lost this small.' : p.faint ? ' This size will look faint.' + (state.set.dots < DOTS.safe ? ' Raise Dot count.' : '') : p.widened ? ' Gaps widened for this size.' : ''));
  $('b-save').disabled = !good;
  paintDots();
  return good;
}
/** What the Dot count means where it stands now. */
function paintDots() {
  const { dots } = state.set, free = state.machine.free, small = $('n-dots'), sure = settled(), risky = dots > DOTS.safe && !(sure && !state.over?.length);
  small.className = risky ? 'warn' : '';
  small.textContent = risky ? 'Closer than is safe: dots can join, turn milky or crack the glass.' : dots > DOTS.safe ? 'Closer dots, still within the safe gap at this size.'
    : dots < DOTS.safe ? 'More dots look whiter. Past the red line they are closer than is safe.' : free ? 'This is the safe limit. Past the red line, dots are closer than is safe.' : 'This is the safe limit. ';
  if (dots >= DOTS.safe && !free) {
    const b = document.createElement('button');
    b.textContent = 'Go past it';
    b.addEventListener('click', () => { hold(false); change({ dots: DOTS.safe + 0.1 }); });
    small.append(b);
  }
  const n = sure ? state.plan.layers : layersOf(state.set);
  $('o-layers').textContent = n === 1 ? '1 layer' : `${n} layers`;
  $('n-layers').textContent = `${n === 1 ? 'Only the surface.' : !sure ? 'From the surface in.' : state.kind === 'solid' ? `Parts under ${mm(2 * state.plan.skin)} mm thick fill up.` : `${state.plan.skin.toFixed(1)} mm deep.`} Fewer: sharper. More: whiter, softer. Always safe.`;
}
function labels(b) { $('l-width').textContent = `${mm(b[0])} mm`; $('l-height').textContent = `${mm(b[1])} mm`; $('l-depth').textContent = `${mm(b[2])} mm`; }

// ------------------------------------------------------------------------------------------------ changes by hand
const brush = new Brush(stage, $('brush'), {
  ready: () => settled() && !stage.playing,
  done: (stroke) => { state.edits.push(stroke); respace(); },
  size: (d) => { $('o-ring').textContent = `${d < 9.95 ? d.toFixed(1) : Math.round(d)} mm`; },
});
/** The strokes go to the engine, which checks every gap again. One question at a time; what is drawn meanwhile is asked next. */
let spacing = false, again = false, told = false;
async function respace() {
  paintTools();
  if (!settled()) return;                                     // dots are being laid: the strokes follow right after
  if (spacing) { again = true; return; }
  const tell = (share) => busy('Adjusting dot spacing…', share, { more: 'So that no two dots are too close.' });
  spacing = true;
  safe('wait', 'Adjusting dot spacing…');
  $('b-save').disabled = true;
  tell(0.15);
  cardSince = performance.now();
  const no = layNo, before = state.lit;
  let fine = null;
  try {
    do {
      again = false;
      const r = await engine('edit', { edits: state.edits.slice() }, (d) => { if (no === layNo) tell(d.share); });
      await brush.idle();                                     // never change the dots under a stroke that is being drawn
      if (no !== layNo || r.skipped) break;
      if (again) continue;
      stage.setEdit(r.edit);
      state.check = r.check;
      tell(1);
      fine = readings() && {};
      await count();
    } while (again);
  } catch (e) { toast(e.message); }
  spacing = false;
  const one = state.edits.at(-1);
  if (fine && one?.mode === 'add' && state.lit === before) fine.more = one.amount === 1 ? 'It is full here: more dots would be too close.' : 'Hardly any room is left here. A higher percentage fills it up.';
  if (fine && !told && one?.mode === 'erase' && one.amount === 1 && !one.slab && state.shape.kind === 'solid') { told = true; fine.more = 'What you see there now is the back of the figure. Erase again to remove it too.'; }
  if (no === layNo) unbusy(900, fine);
}
const TOOLS = [...document.querySelectorAll('[data-tool]')].map((box) => ({ box, name: box.dataset.tool, button: box.querySelector('button'), share: box.querySelector('input') }));
/** 'erase', 'add' or '' for none: dragging turns the crystal again. */
function pick(tool) { brush.use(tool || null); paintTools(); }
function paintTools() {
  for (const { box, name, button, share } of TOOLS) {
    const on = brush.mode === name;
    box.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on);
    share.style.setProperty('--at', `${((share.value - share.min) / (share.max - share.min)) * 100}%`);
    box.querySelector('output').textContent = `${share.value}%`;
    if (on) brush.amount = share.value / 100;
  }
  $('t-undo').disabled = $('t-clear').disabled = !state.edits.length;
  brush.px = 8 * 50 ** $('t-size').value;                     // 8 to 400 pixels
  $('t-size').style.setProperty('--at', `${$('t-size').value * 100}%`);
  const [mouse, touch, rest] = $('h-view').childNodes, add = brush.mode === 'add';
  mouse.textContent = brush.mode ? `Drag on the figure to ${add ? 'add dots' : 'erase'}, beside it to turn. Right-drag moves, wheel zooms. Click ${add ? 'Add dots' : 'Erase'} again to stop.` : 'Drag to turn, right-drag to move, wheel to zoom.';
  touch.textContent = brush.mode ? `One finger on the figure ${add ? 'adds dots' : 'erases'}, beside it turns. Two fingers move and zoom.` : 'One finger turns, two fingers move and zoom.';
  rest.textContent = brush.mode ? '' : ' The view never changes the file.';
}
const phone = matchMedia('(max-width: 820px)'), seat = () => (phone.matches ? $('look').after($('tools')) : $('advanced').before($('tools')));      // on a phone right under the crystal
phone.addEventListener('change', seat);
seat();
const undoStroke = () => { if (!state.edits.length || brush.stroke) return; state.edits.pop(); respace(); };
const resize = () => { paintTools(); brush.show(); };
for (const { name, button, share } of TOOLS) {
  button.addEventListener('click', () => pick(brush.mode === name ? '' : name));
  for (const does of ['pointerdown', 'input']) share.addEventListener(does, () => pick(name));      // touching its slider picks the tool
}
$('t-size').addEventListener('input', resize);
$('t-undo').addEventListener('click', undoStroke);
$('t-clear').addEventListener('click', () => { state.edits = []; respace(); });
addEventListener('keydown', (e) => {
  if (!state.shape || document.querySelector('dialog[open]') || e.target.matches('input[type=text], input[type=number], textarea')) return;
  if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey) { e.preventDefault(); undoStroke(); } else if (e.key === 'Escape' && brush.mode) pick('');
  else if ((e.key === '[' || e.key === ']') && brush.mode) { $('t-size').value = +$('t-size').value + (e.key === ']' ? 0.05 : -0.05); resize(); }
});

// ------------------------------------------------------------------------------------------------ the controls
function limits() {
  state.max = maxSize(state.shape, state.set, state.set.block, state.machine);
  $('size').max = state.max;
  $('size').min = Math.min(15, state.max);
  state.set.size = Math.min(state.max, Math.max(15, Math.round(state.set.size)));
}
/** The sliders, and where each stands for given settings. The ball belongs to Light and shadow. */
const DIALS = { size: (s) => Math.min(state.max, s.size), depth: (s) => s.depth, width: (s) => Math.log2(s.width), deep: (s) => Math.log2(s.deep), dots: (s) => s.dots, contrast: (s) => s.contrast,
  sculpt: (s) => s.sculpt, layers: layersOf, texture: (s) => s.texture, folds: (s) => s.folds, dark: (s) => s.dark };
const moved = (k) => Math.abs(DIALS[k](state.set) - DIALS[k](state.start)) > 0.004 || (k === 'sculpt' && state.set.light.some((v, i) => Math.abs(v - state.start.light[i]) > 0.004));
for (const k of Object.keys(DIALS)) {                         // beside a value that was changed: back to its default
  const b = document.createElement('button'), name = $(k).parentElement.querySelector('label').textContent;
  b.className = 'undo'; b.hidden = true; b.title = 'Back to its default'; b.setAttribute('aria-label', `${name}: back to its default`);
  b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 6.2A5.2 5.2 0 1 1 2.8 9.4M3 2.4v4h4"/></svg>';
  b.addEventListener('click', () => { $(k).focus(); change({ [k]: state.start[k], ...(k === 'sculpt' ? { light: [...state.start.light] } : {}) }); });
  $(k).before(b);
}
function paint() {
  const s = state.set, pct = (v) => (Math.round(v * 100) > 0 ? '+' : '') + Math.round(v * 100);
  for (const [k, read] of Object.entries(DIALS)) {
    const e = $(k), at = (v) => (v - e.min) / (e.max - e.min), usual = read(state.start);
    e.value = read(s);
    e.style.setProperty('--at', `${at(e.value) * 100}%`);
    e.style.setProperty('--start', Math.min(1, Math.max(0, at(usual))));
    e.parentElement.querySelector('.undo').hidden = !moved(k);
  }
  $('b-reset').disabled = !Object.keys(DIALS).some(moved) && s.block === state.start.block && !$('rear').checked && !state.machine.free;
  $('o-size').textContent = mm(s.size);
  $('o-depth').textContent = `${mm(depthMm())} mm`;
  const real = state.shape && shapeSize(state.shape, form());
  for (const [k, i] of [['width', 0], ['deep', 2]]) { $('o-' + k).textContent = real ? `${mm(real[i])} mm` : ''; }
  $('hold').checked = !state.machine.free;
  $('n-hold').className = state.machine.free ? 'warn' : 'hint';
  $('n-hold').textContent = state.machine.free ? 'Off. Dot count can go past the red line. For a spare piece only.' : 'Dots never come closer than is safe for your laser.';
  paintDots();
  for (const k of ['texture', 'folds']) $('o-' + k).textContent = Math.round(s[k] * 100);
  $('o-dark').textContent = pct(s.dark);
  $('o-contrast').textContent = pct(s.contrast);
  $('o-sculpt').textContent = Math.round(s.sculpt * 100);
  const key = Array.isArray(s.block) ? s.block.join('x') : 'auto', list = $('block');
  if (![...list.options].some((o) => o.value === key)) list.add(new Option(s.block.map(mm).join(' × '), key));
  list.value = key;
  $('f-depth').hidden = state.kind === 'solid';
  $('f-deep').hidden = state.kind !== 'solid';
  paintViews();
  const own = Boolean(state.id);                              // an example is a finished shape: nothing to build from
  $('cut').parentElement.hidden = !own;
  document.querySelector('[name=kind][value=solid]').disabled = !own || !state.status.solid;
  $('b-tries').hidden = own || !state.shape;
  $('f-rear').hidden = state.kind !== 'solid';
  const [x, y] = s.light;
  $('pad').style.setProperty('--x', `${50 + x * 42}%`);
  $('pad').style.setProperty('--y', `${50 - y * 42}%`);
  $('pad').setAttribute('aria-valuetext', `${x < -0.15 ? 'left' : x > 0.15 ? 'right' : 'middle'}, ${y > 0.15 ? 'above' : y < -0.15 ? 'below' : 'level'}`);
}
/** Every change goes through here, whoever makes it. `live`: a slider is still moving. */
function change(patch, { live = false, play = false } = {}) {
  const before = shaped();
  Object.assign(state.set, patch);
  if (state.shape) limits();
  paint();
  relight();
  if (!state.shape) return Promise.resolve();
  const moved = before !== shaped();
  if (live) {
    if (moved) {
      restretch();
      const b = blockFor(shapeSize(state.shape, form()), state.set.block, state.machine);
      if (b) { stage.setBlock(b); labels(b); }
      safe('wait', 'Release to lay the dots.');
      $('b-save').disabled = true;
    }
    return Promise.resolve();
  }
  if (settled() && !play) {                                   // moved and brought back, or only the light has changed
    restretch();
    stage.setBlock(state.plan.block);
    labels(state.plan.block);
    readings();
    return Promise.resolve();
  }
  return lay({ play, draft: !laidFor || placed(laidFor.set) !== placed(state.set) });
}
for (const id of ['size', 'depth', 'contrast', 'sculpt', 'layers', 'texture', 'folds', 'dark']) $(id).addEventListener('input', (e) => change({ [id]: +e.target.value }, { live: true }));
$('dots').addEventListener('input', (e) => change({ dots: state.machine.free ? +e.target.value : Math.min(DOTS.safe, e.target.value) }, { live: true }));
for (const id of ['size', 'depth', 'layers', 'dots']) $(id).addEventListener('change', () => change({}));
for (const id of ['width', 'deep']) {                         // half to double, true in the middle, which a drag finds easily
  $(id).addEventListener('input', (e) => change({ [id]: Math.abs(e.target.value) < 0.05 && e.target.matches(':active') ? 1 : 2 ** e.target.value }, { live: true }));
  $(id).addEventListener('change', () => change({}));
}
$('block').addEventListener('change', (e) => change({ block: e.target.value === 'auto' ? 'auto' : e.target.value.split('x').map(Number) }));
function fillBlocks() {
  $('block').replaceChildren(new Option('Automatic', 'auto'), ...blocksFor(state.machine).map((b) => new Option(b.map(mm).join(' × '), b.join('x'))));
}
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
pad.addEventListener('keydown', (e) => {
  const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
  if (!d) return;
  e.preventDefault();
  change({ light: state.set.light.map((v, i) => Math.max(-0.9, Math.min(0.9, v + d[i]))) }, { live: true });
});
for (const r of document.querySelectorAll('[name=kind]')) r.addEventListener('change', () => { state.kind = r.value; state.set.layers = null; paint(); build(); });
$('rear').addEventListener('change', () => change({}));
$('cut').addEventListener('change', () => { state.cut = $('cut').checked; build(); });
/** The safe limits on or off, wherever it is asked. Back on, nothing stays past them. */
function hold(on) {
  state.machine = keep({ ...state.machine, free: !on });
  store('machine', state.machine);
  if (on) state.set.dots = Math.min(DOTS.safe, state.set.dots);
  change({});
}
$('hold').addEventListener('change', () => hold($('hold').checked));
$('b-reset').addEventListener('click', () => {
  const m = state.machine, s = safeFor(m);
  $('rear').checked = false;
  if (m.limitXY >= s.limitXY && m.limitZ >= s.limitZ && m.wall >= s.wall) { m.free = false; store('machine', m); }      // closer gaps typed under Machine are the user's own: they stay
  change({ ...state.start, light: [...state.start.light] });
});
$('advanced').open = stored('advanced', false);
$('advanced').addEventListener('toggle', () => store('advanced', $('advanced').open));
$('b-home').addEventListener('click', () => stage.home());
stage.controls.addEventListener('change', () => { $('b-home').hidden = !stage.away(); });

// ------------------------------------------------------------------------------------------------ picture -> shape
const isPicture = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|bmp|tiff?|gif)$/i.test(f.name || '');
/** One picture, or several of the same subject: the first is the front. */
async function open(files) {
  const [file, ...sides] = files instanceof File ? [files] : [...(files || [])];
  if (!file) return;
  if (![file, ...sides].every(isPicture)) { toast('That file is not a picture. Use JPG, PNG or WebP.'); return; }
  const turn = ++state.turn;
  $('toast').hidden = true;
  if (!await reach(turn)) return;
  busy('Opening the picture', 0.02);
  try {
    const p = await (await api('/api/picture', file, true)).json();
    for (const f of sides.slice(0, 5)) await api('/api/view/' + p.id, f, true);
    if (turn !== state.turn) return;
    const img = $('photo').firstElementChild;
    URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(file);
    Object.assign(state, { id: p.id, name: (file.name || 'crystal').replace(/\.[^.]+$/, ''), kind: 'relief', cut: true, shape: null, views: [], set: { ...START, light: [...START.light] } });
    document.querySelector('[name=kind][value=relief]').checked = true;
    $('cut').checked = true;
    note('');
    laidFor = null;
    await build(true);
  } catch (e) { if (turn === state.turn) { busy(''); toast(e.message); } }
}
/** From the start page to the crystal. */
function enter(first) {
  document.body.classList.remove('empty');
  document.body.classList.add('ready');
  for (const k of ['panel', 'advanced', 'gauge', 'b-new', 'photo', 'tools']) $(k).hidden = false;
  if (first) state.edits = [];
  pick('');
  $('drop').hidden = true;
  if (first) scrollTo(0, 0);                                  // on a phone the crystal is above the controls
  stage.idle = false;
  stage.resize();
  stage.view(-0.26, 0.09);
  if (first) { stage.points.visible = false; for (const k of ['g-gap', 'g-wall', 'g-count']) $(k).textContent = '–'; $('o-dots').textContent = ''; paint(); }
  stage.scan(true);
  busy('Building the shape', 0.02);
  safe('wait', 'Building the shape…');
  $('b-save').disabled = true;
}
async function build(first = false) {
  if (!state.id) return;
  const turn = ++state.turn, id = state.id;
  enter(first);
  try {
    const { job } = await (await api('/api/shape', { id, kind: state.kind, cut: state.cut })).json();
    let j;
    do {
      await new Promise((r) => setTimeout(r, 350));
      if (turn !== state.turn) return;
      j = await (await api('/api/job/' + job)).json();
      if (j.state === 'running') busy(j.step, j.share);
    } while (j.state === 'running');
    if (j.state === 'failed') throw new Error(j.error);
    busy('Reading the shape', 1);
    const buffer = await (await api(j.shape)).arrayBuffer();
    if (turn !== state.turn) return;
    state.shape = await engine('shape', { buffer }, null, [buffer]);
    state.views = state.shape.views || [];
    if (state.edits.length) { state.edits = []; paintTools(); toast('This is a new shape, so what you drew by hand is gone.', true); }
    laidFor = null;
    if (first) Object.assign(state.set, fromPicture(state.shape.facts));
    if (first) state.start = { ...state.set };
    await change({}, { play: true });
    if (state.kind === 'solid' && turn === state.turn) note('');
    if (first && turn === state.turn && state.kind === 'relief' && state.views.length > 1) allRound();
  } catch (e) {
    if (turn !== state.turn) return;
    busy('');
    stage.scan(false);
    if (state.shape) {                                        // keep what was there
      state.kind = state.shape.kind;
      document.querySelector(`[name=kind][value=${state.kind}]`).checked = true;
      paint();
      lay({ draft: false });
    } else safe('bad', 'No shape yet.');
    toast(e.message);
  }
}

/** The start settings the picture itself asks for: how light it is, and how deep its subject is. */
const fromPicture = ({ mean = 0.5, depth = START.depth } = {}) => ({ brightness: Math.max(-0.35, Math.min(0.4, (0.5 - mean) * 0.9)), depth: Math.min(0.8, Math.max(0.08, depth)) });

/** Several views were found or given: the relief of the front is there at once, the full 3D shape follows by itself. */
function allRound() {
  const found = state.views.map((v) => SIDES[v].toLowerCase()).join(', ');
  if (!state.status.views) { note(`Found these views: ${found}. This relief uses the front. To build full 3D from all of them, run ./setup.sh --full3d in the app's folder.`); return; }
  note(`Found these views: ${found}. Building full 3D from them now, which takes a few minutes. For the front relief, choose Photo relief.`);
  document.querySelector('[name=kind][value=solid]').checked = true;
  state.kind = 'solid';
  state.set.layers = null;
  paint();
  build();
}
/** A line under the picture, until the next picture. */
function note(text) { $('note').textContent = text; $('note').hidden = !text; }
const SIDES = { front: 'Front', left: 'Left side', back: 'Back', right: 'Right side', none: 'Not used' };
function paintViews() {
  const many = state.views?.length > 1;
  $('views').hidden = !state.id || !state.status.views || !(many || state.kind === 'solid');
  const key = [state.id, state.kind, ...(state.views || [])].join();
  if ($('views').hidden || $('views').dataset.key === key) return;      // painted already: sliders call this often
  $('views').dataset.key = key;
  $('views').firstElementChild.textContent = many ? 'Views of the subject. Correct a side if it is wrong.' : 'Full 3D guesses the sides it cannot see. More pictures make them true.';
  const row = $('views').querySelector('.row');
  row.replaceChildren(...(many ? state.views : []).map((side, at) => {
    const l = document.createElement('label'), img = new Image(), s = document.createElement('select');
    if (SITE) img.crossOrigin = 'anonymous';
    img.src = `${APP}/api/view/${state.id}/${at}`; img.alt = '';
    s.append(...Object.entries(SIDES).map(([v, t]) => new Option(t, v)));
    s.value = side; s.setAttribute('aria-label', `View ${at + 1} shows the`);
    s.addEventListener('change', async () => {
      try { state.views = (await (await api('/api/side', { id: state.id, at, side: s.value })).json()).sides; paintViews(); build(); } catch (e) { toast(e.message); s.value = side; }
    });
    l.append(img, s);
    return l;
  }));
  $('b-side').hidden = state.views.length >= 6;
}
$('b-side').addEventListener('click', () => $('side').click());
$('side').addEventListener('change', async (e) => {
  const files = [...e.target.files], id = state.id;
  e.target.value = '';
  if (!files.length) return;
  if (!files.every(isPicture)) { toast('That file is not a picture. Use JPG, PNG or WebP.'); return; }
  try {
    let v;
    for (const f of files) v = await (await api('/api/view/' + id, f, true)).json();
    if (id !== state.id) return;
    state.views = v.sides;
    document.querySelector('[name=kind][value=solid]').checked = true;
    state.kind = 'solid';
    state.set.layers = null;
    paint();
    build();
  } catch (err) { toast(err.message); }
});

// Examples are finished shapes, on the website and in the app: nothing is converted.
async function example(name) {
  const turn = ++state.turn;
  $('photo').firstElementChild.src = `example/${name}.jpg`;
  Object.assign(state, { id: null, name, kind: 'relief', shape: null, views: [], set: { ...START, ...EXAMPLES[name] } });
  state.start = { ...state.set };
  note('');
  document.querySelector('[name=kind][value=relief]').checked = true;
  laidFor = null;
  enter(true);
  busy('Opening the example', 0.5);
  try {
    const buffer = await loadShape(`example/${name}.bin`);
    if (turn !== state.turn) return;
    state.shape = await engine('shape', { buffer }, null, [buffer]);
    limits();
    paint();
    await lay();
  } catch (e) { stage.scan(false); toast(e.message); if (turn === state.turn) busy(''); }
}
for (const b of document.querySelectorAll('[data-example]')) b.addEventListener('click', () => example(b.dataset.example));

// ------------------------------------------------------------------------------------------------ the app on this computer
/** Ask the app what it can do. False when it is not running. */
async function connect() {
  try {
    const r = await fetch(APP + '/api/status');
    if (!r.ok) return false;
    state.status = await r.json();
  } catch { return false; }
  holdOn();
  if (SITE) store('linked', true);
  paint();
  document.querySelector('[name=kind][value=solid]').parentElement.title = state.status.solid ? '' : 'Not installed. Run ./setup.sh --full3d in the app\'s folder.';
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
$('b-tries').addEventListener('click', () => location.reload());
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('over'); });
// The ready prompts
for (const b of document.querySelectorAll('[data-prompt]')) b.addEventListener('click', async () => {
  const box = $('prompt');
  box.hidden = false;
  box.value = PROMPTS[b.dataset.prompt];
  $('use').hidden = false;
  $('use').textContent = USES[b.dataset.prompt];
  box.select();
  box.scrollIntoView({ block: 'nearest' });
  try { await navigator.clipboard.writeText(box.value); toast('Copied. Change the words in [brackets] to your subject.', true); } catch { toast('Press Ctrl+C to copy the prompt.', true); }
});
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('over'); open(e.dataTransfer.files); });
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f) { e.preventDefault(); open(f); } });

// ------------------------------------------------------------------------------------------------ files
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const HOW = {
  ply: 'In xTool Studio: Inner Engraving, import as a point cloud, choose Keep Size.',
  stl: 'Each dot is one tiny triangle. Import at scale 1.00, as dots, not as a model to fill. Enter the crystal size first.',
  dxf: 'Points only (DXF R12), in mm. Import at scale 1.',
  xyz: 'One dot on each line: x y z.',
};
/** The only measured speed found: 875 dots a second, xTool F2 Ultra UV (docs/RESEARCH.md). */
const took = (n) => { const min = n / 875 / 60; return `about ${min < 1.5 ? 'a minute' : min < 90 ? `${Math.round(min)} minutes` : `${(min / 60).toFixed(1)} hours`} at 875 dots a second, as measured on an xTool F2 Ultra UV. Other lasers differ`; };
let ready = null;
async function prepare() {
  const format = $('format').value;
  ready = null;
  $('s-save').disabled = true;
  $('s-check').textContent = 'Checking every dot…';
  $('s-check').className = '';
  try {
    const r = await engine('file', { tone: tone(), format });
    if (format !== $('format').value) return;
    const m = state.machine, p = state.plan, c = r.check;
    if (!r.safe) { $('s-check').textContent = c.count ? `Not saved: ${c.tooClose.toLocaleString('en')} pairs of dots are too close, or dots are too near the glass. Use a smaller size.` : 'No dots are lit. Raise Dot count.'; $('s-check').className = 'warn'; return; }
    const span = r.span.max.map((v, i) => (v - r.span.min[i]).toFixed(2)).join(' × ');
    const s = safeFor(m), count = c.count.toLocaleString('en'), risk = r.over.length && `Past the safe limits: ${r.risky ? `${r.risky.toLocaleString('en')} pairs of dots are closer than ${s.limitXY} mm across and ${s.limitZ} mm along the beam` : `the dots come within ${c.wall.toFixed(1)} mm of the glass (safe: ${s.wall} mm)`}. The crystal may crack or turn cloudy.`;
    const mb = r.blob.size / 1e6, much = c.count / (r.block[0] * r.block[1] * r.block[2]) > 5 && 'Very many dots for this crystal: it may turn milky.', big = format === 'ply' && mb > 30 && `The file is ${Math.round(mb)} MB. Some users report that xTool Studio stops at 30 MB.`;
    $('s-check').textContent = [risk ? `${risk} Use a spare piece and low power.` : `Checked: all ${count} dots keep the gaps set for your machine.`, much, big].filter(Boolean).join(' ');
    $('s-check').className = risk ? 'risk' : much || big ? 'warn' : '';
    $('s-sheet').textContent = [
      risk && `WARNING. ${risk} For a spare piece only.`,
      `Laser: ${m.type === 'uv' ? 'UV, 355 nm' : 'green, 532 nm'}.`,
      `Crystal: ${blockName(r.block)} as it sits in the machine (width × depth × height).`,
      `Place it: ${m.beam === 'z' ? 'on its back, so the front of the picture looks up at the laser.' : 'standing upright, front towards you.'}`,
      `Zero point: ${m.origin === 'centre' ? 'middle of the crystal' : 'corner of the crystal'}. Units: mm.`,
      HOW[format],
      `Layer height: ${PLANE} mm, if your software asks. Every dot lies on such a layer, deepest first.`,
      `Laser dots: ${count}, all inside ${span} mm. If the laser software shows other measures or another count, stop.`,
      `Gaps: ${p.gapXY.toFixed(3)} mm across, ${p.gapZ.toFixed(3)} mm along the beam. Skin: ${p.layers > 1 ? `${p.skin.toFixed(1)} mm deep${p.shells === p.layers ? `, in ${p.layers} layers` : ''}` : 'the outer layer only'}.`,
      `Time: ${took(c.count)}.`,
      'Do not scale or turn this file there. For another size, change Size here and save again.',
      'These are true positions inside the glass: set the glass index (K9: about 1.5) once, in the laser software only.',
      'Clean the glass. Try low pulse energy on a spare piece first.'].filter(Boolean).join('\n');
    ready = { blob: r.blob, name: `${state.name}-${mm(state.set.size)}mm${risk ? '-past-safe-limits' : ''}.${format}` };
    $('s-save').disabled = false;
  } catch (e) { $('s-check').textContent = e.message; $('s-check').className = 'warn'; }
}
$('b-save').addEventListener('click', () => { $('s-sheet').textContent = ''; $('d-save').showModal(); prepare(); });
$('format').addEventListener('change', prepare);
$('s-save').addEventListener('click', () => { if (ready) download(ready.blob, ready.name); });
$('s-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('s-sheet').textContent); $('s-copy').textContent = 'Copied'; } catch { $('s-copy').textContent = 'Could not copy'; }
  setTimeout(() => { $('s-copy').textContent = 'Copy sheet'; }, 1800);
});

// ------------------------------------------------------------------------------------------------ the machine
/** A machine kept by an earlier version has no laser type. Limits it had below the safe ones stay, but are marked as such. */
function known(old) {
  const m = { ...MACHINE, ...old };
  if (!SAFE[m.type]) m.type = 'green';
  const s = safeFor(m);
  return old.type ? keep(m) : { ...m, free: m.limitXY < s.limitXY || m.limitZ < s.limitZ || m.wall < s.wall };
}
function showMachine() {
  const m = state.machine;
  $('m-type').value = m.type; $('m-hold').checked = !m.free;
  $('m-xy').value = m.limitXY; $('m-z').value = m.limitZ; $('m-wall').value = m.wall; $('m-beam').value = m.beam; $('m-origin').value = m.origin; $('m-area').value = m.area.join(' x ');
  noteMachine();
}
function noteMachine(raised) {
  const type = $('m-type').value, s = SAFE[type], on = $('m-hold').checked, values = `${s.limitXY} mm across, ${s.limitZ} mm along the beam, ${s.wall} mm to the glass`;
  const from = type === 'uv' ? 'From what makers and users of UV lasers report, not from a laboratory test' : 'From a laboratory test on BK7 crystal glass';
  $('m-note').className = on ? 'hint' : 'risk';
  for (const [id, least] of [['m-xy', s.limitXY], ['m-z', s.limitZ], ['m-wall', s.wall]]) $(id).classList.toggle('under', !on && +$(id).value < least);
  $('m-note').textContent = on ? `${raised ? 'Raised to the safe limit. ' : ''}Safe for this laser: ${values}. ${from}. Wider is always fine.`
    : `Safe limits are off. Below ${values}, dots can join up, turn cloudy or break the crystal. Use a spare piece, low power and laser glasses.`;
  $('m-gaps').textContent = type === 'uv' ? '0.04 to 0.10 mm' : '0.07 to 0.14 mm';
}
function readMachine() {
  const s = SAFE[$('m-type').value], num = (id, a, b, or) => { const v = parseFloat($(id).value); return v >= a && v <= b ? v : or; };
  const area = $('m-area').value.split(/[x×,\s]+/i).map(Number).filter((v) => v >= 50 && v <= 300);
  return keep({ type: $('m-type').value, free: !$('m-hold').checked, limitXY: num('m-xy', 0.02, 0.5, s.limitXY), limitZ: num('m-z', 0.02, 1, s.limitZ), wall: num('m-wall', 1, 20, s.wall),
    beam: $('m-beam').value, origin: $('m-origin').value, area: area.length === 3 ? area : state.machine.area });
}
$('m-type').addEventListener('change', () => { state.machine = { ...readMachine(), ...SAFE[$('m-type').value], free: false }; showMachine(); });
for (const id of ['m-hold', 'm-xy', 'm-z', 'm-wall']) $(id).addEventListener('change', () => {
  const typed = ['m-xy', 'm-z', 'm-wall'].map((k) => +$(k).value), m = readMachine(), now = [m.limitXY, m.limitZ, m.wall];
  state.machine = m;
  showMachine();
  noteMachine(typed.some((v, i) => v < now[i]));
});
$('b-machine').addEventListener('click', () => { showMachine(); $('d-machine').showModal(); });
$('m-reset').addEventListener('click', () => { const type = $('m-type').value; state.machine = { ...MACHINE, type, ...SAFE[type] }; showMachine(); });
$('m-ok').addEventListener('click', () => $('d-machine').close());
$('m-test').addEventListener('click', async () => { state.machine = readMachine(); const r = await engine('test', { machine: state.machine }); download(r.blob, 'test-crystal-80x50x50.ply'); });
$('d-machine').addEventListener('close', () => {
  const before = JSON.stringify(stored('machine', MACHINE));
  state.machine = readMachine();
  store('machine', state.machine);
  fillBlocks();
  if (Array.isArray(state.set.block) && state.set.block.some((v, i) => v > largest(state.machine)[i])) state.set.block = 'auto';
  if (!state.machine.free) state.set.dots = Math.min(DOTS.safe, state.set.dots);
  if (state.shape && before !== JSON.stringify(state.machine)) { laidFor = null; change({}); } else paint();
});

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
fillBlocks();
paint();
stage.setBlock([60, 80, 50], true);
stage.setTone({ brightness: 0.3, contrast: 0, sculpt: 0, light: [0, 0] });
stage.setDots(atom(), true);
stage.idle = true;
if (SITE) $('how').textContent = 'or drop it anywhere, or paste it. The app on your computer converts it: the picture is not sent to this website.';
if (!SITE) connect().then((ok) => { if (!ok) toast('The app on this computer is not answering. Start it again.'); });
take().then((files) => {
  if (files.length) open(files);                              // chosen on the home page
  else if (SITE && stored('linked', false)) connect();        // it worked before: have the app's abilities ready
});
