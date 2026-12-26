// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The home page: ready-made example crystals to turn and compare, and prompts to copy. Nothing is converted here.
import { Stage } from '../web/stage.js';
import { lightControls } from '../web/light.js';
import { PROMPTS } from '../web/prompts.js';
import { give } from '../web/handoff.js';
import { holdOn } from '../web/line.js';
import { mine, free, freeFile, publish, own, card, plainName } from '../web/shelf.js';
import { read } from './crystal.js';

const RELIEF = 'One picture, photo relief', EXAMPLES = {
  portrait: { how: RELIEF, alt: 'Portrait of a woman with dark wavy hair, looking to one side', pic: 'web/example/portrait.jpg' },
  cat: { how: RELIEF, alt: 'Close photo of a ginger cat', pic: 'web/example/cat.jpg' },
  fantasy: { how: RELIEF, alt: 'Painted portrait of a woman with long purple hair', pic: 'home/pics/fantasy.jpg' },
  soldier: { how: RELIEF, alt: 'Portrait of a soldier in a helmet', pic: 'home/pics/soldier.jpg' },
  robot: { how: 'Front, side and back, full 3D', alt: 'A white robot seen from the front, the side and the back', pic: 'home/robot.jpg', round: true },
  knight: { how: 'One picture, full 3D', alt: 'A knight in armour leaning on his sword', pic: 'home/pics/knight.jpg', round: true },
};
const APP = location.pathname === '/home';                       // the app shows this page too, beside its converter: then it must not stop meanwhile
if (APP) holdOn();
const $ = (id) => document.getElementById(id);
const stage = new Stage($('view'), { width: $('l-width'), height: $('l-height'), depth: $('l-depth') });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
lightControls($('light'), stage);
let name = 'portrait', size = 50, touched = false;

// ---------------------------------------------------------------- the crystals: fetched once, kept, the likely next ones ahead of time
const kept = new Map();
function crystal(which, mm) {
  const key = `${which}-${mm}`;
  if (!kept.has(key)) {
    kept.set(key, (async () => {
      const r = await fetch(`home/crystals/${key}.bin`);
      if (!r.ok) throw new Error('The example could not be loaded.');
      return read(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
    })().catch((e) => { kept.delete(key); throw e; }));
  }
  return kept.get(key);
}
async function ahead() {
  for (const n of Object.keys(EXAMPLES)) { new Image().src = EXAMPLES[n].pic; await crystal(n, 50); }
}
const press = (kind, value) => { for (const b of document.querySelectorAll(`[data-${kind}]`)) b.setAttribute('aria-pressed', b.dataset[kind] === String(value)); };

async function show(which, mm, play = false) {
  const e = EXAMPLES[which], key = `${which}-${mm}`;
  [name, size] = [which, mm];
  press('example', which);
  press('size', mm);
  if (!$('pic').src.endsWith(e.pic)) { $('pic').src = e.pic; $('pic').alt = e.alt; }
  $('how').textContent = e.how;
  const slow = setTimeout(() => stage.scan(true), 150);       // only seen when the file is still on its way
  let c;
  try { c = await crystal(which, mm); } finally { clearTimeout(slow); }
  if (key !== `${name}-${size}`) return;                      // someone clicked on
  stage.setTone({ brightness: 0, contrast: 0, sculpt: 0, light: [0, 0], front: c.front });
  stage.setBlock(c.block);
  stage.cloud().setSkin(8 * c.gap, c.slack);
  stage.setDots({ xyz: c.xyz, normal: new Int8Array(c.xyz.length), lum: new Uint8Array(c.count).fill(255), rank: new Float32Array(c.count) }, play);
  ['width', 'height', 'depth'].forEach((k, i) => { $('l-' + k).textContent = `${c.block[i]} mm`; });
  $('gap').textContent = `${c.gap.toFixed(3)} mm`;
  $('count').textContent = c.count.toLocaleString('en');
  $('check').textContent = 'safe';                            // make.mjs writes no other kind
  for (const other of [30, 80]) crystal(which, other).catch(() => {});
}
const fail = () => { stage.scan(false); $('check').textContent = 'could not load'; };

// ---------------------------------------------------------------- controls
for (const b of document.querySelectorAll('[data-example]')) b.addEventListener('click', () => show(b.dataset.example, size).catch(fail));
for (const b of document.querySelectorAll('[data-size]')) b.addEventListener('click', () => show(name, +b.dataset.size).catch(fail));
$('view').addEventListener('pointerdown', () => { touched = true; });
$('view').addEventListener('wheel', (e) => e.stopImmediatePropagation(), { capture: true });   // the wheel scrolls the page here

/** A picture chosen or dropped here goes on to the converter. */
async function convert(files) {
  if (!files.length) return;
  try { await give(files); } catch { /* private window: choose it again there */ }
  location.href = 'web/';
}
$('file').addEventListener('change', (e) => convert([...e.target.files]));
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); convert([...e.dataTransfer.files]); });

// ---------------------------------------------------------------- the models
let mayChange = false;                                        // the owner's own app: free models can be taken off here
async function paintFree() {
  try {
    const list = await free('models/');
    $('free').replaceChildren(...list.map((m) => card(m, freeFile('models/', m, 'webp'), { text: 'View object', href: `web/#free=${m.id}` }, [
      { text: 'Download', href: freeFile('models/', m), name: `${plainName(m.name) || m.id}.atoms`, title: 'The model as a file for the work area (.atoms)' },
      ...(mayChange ? [{ text: 'Take off', title: 'Take it off the home page', sure: 'Take it off for everyone?', go: async () => { try { await publish('', 'remove', { id: m.id }); await paintFree(); } catch (e) { said(e.message); } } }] : [])])));
    $('free-none').hidden = list.length > 0;
    $('free-none').textContent = 'There are none here at the moment.';
  } catch { $('free-none').hidden = false; $('free-none').textContent = 'The free models could not be loaded. Reload the page.'; }
}
async function paintOwn() {
  let list = [], none = 'Nothing saved yet. Open the converter, make a crystal and choose Save.';
  try { list = await mine(); } catch { none = 'This browser does not keep models, as in a private window. Save them as files instead.'; }
  $('own').replaceChildren(...list.map((m) => own(m, { text: 'View object', href: `web/#mine=${m.id}` }, paintOwn, said)));
  $('own-none').hidden = list.length > 0;
  $('own-none').textContent = none;
}
$('load').addEventListener('change', (e) => convert([...e.target.files]));
Promise.all([paintFree(), paintOwn()]).then(() => { if (/^#(models|mine|prompts|laser|get)$/.test(location.hash)) $(location.hash.slice(1)).scrollIntoView(); });      // the lists made the page longer
if (APP) fetch('api/status').then((r) => r.json()).then((s) => { if (s.owner) { mayChange = true; paintFree(); } }).catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('own').contains(document.activeElement)) paintOwn(); });      // saved in another tab meanwhile

let timer;
function said(text) { $('said').textContent = text; $('said').hidden = false; clearTimeout(timer); timer = setTimeout(() => { $('said').hidden = true; }, 5000); }
for (const b of document.querySelectorAll('[data-prompt]')) {
  const text = PROMPTS[b.dataset.prompt];
  $('p-' + b.dataset.prompt).textContent = text;
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); said('Copied. Change the words in [brackets] to your subject.'); } catch { said('Could not copy. Select the text instead.'); }
  });
}

// ---------------------------------------------------------------- layout: keep the crystal beside the picture
function room() {
  const wide = innerWidth > 900, p = $('photo').getBoundingClientRect(), s = $('stage');
  s.style.setProperty('--free-left', wide ? Math.round(p.right) + 10 : 0);
  s.style.setProperty('--free-right', wide ? 20 : 0);
  s.style.setProperty('--free-top', wide ? 60 : 10);
  s.style.setProperty('--free-bottom', wide ? 110 : 20);
  stage.resize();
}
addEventListener('resize', room);
$('pic').addEventListener('load', room);
room();
stage.setBlock([50, 80, 50], true);
show('portrait', 50, true).then(ahead).catch(fail);

// Until someone takes hold of it, a relief swings from side to side and a full 3D shape turns all the way round.
let yaw = -0.4, last = performance.now();
(function turn(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (!touched && !calm) {
    if (EXAMPLES[name].round) yaw += dt * 0.6;
    else {
      const off = Math.sin(t / 2600) * 0.75 - yaw, near = off - Math.round(off / (2 * Math.PI)) * 2 * Math.PI;   // the short way round
      yaw += near * Math.min(1, dt * 4);
    }
    stage.view(yaw, 0.1);
  }
  requestAnimationFrame(turn);
}(last));
if (calm) stage.view(-0.4, 0.1);
