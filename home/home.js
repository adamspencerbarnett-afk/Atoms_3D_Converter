// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The home page: the example picture as a live crystal, a size slider, and prompts to copy.
import { Stage } from '../web/stage.js';
import { loadShape } from '../web/engine/shape.js';
import { MACHINE } from '../web/engine/auto.js';
import { PROMPTS } from '../web/prompts.js';
import { EXAMPLES } from '../web/example/examples.js';

const $ = (id) => document.getElementById(id);
const stage = new Stage($('view'), { width: $('l-width'), height: $('l-height'), depth: $('l-depth') });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let name = 'portrait', laid = 50, touched = false;

// ---------------------------------------------------------------- the dot engine, in its own thread
const worker = new Worker('web/engine/worker.js', { type: 'module' }), waiting = new Map();
let calls = 0;
worker.onmessage = ({ data }) => {
  if (!data.done) return;
  const w = waiting.get(data.id);
  waiting.delete(data.id);
  if (data.error) w?.no(new Error(data.error)); else w?.yes(data);
};
function engine(job, data = {}, move = []) {
  const id = ++calls;
  return new Promise((yes, no) => { waiting.set(id, { yes, no }); worker.postMessage({ id, job, ...data }, move); });
}

/** Lay the dots for the size on the slider, show them and what the check found. */
async function lay(play = false) {
  const size = +$('size').value, e = EXAMPLES[name];
  $('check').textContent = 'laying dots…';
  const r = await engine('lay', { settings: { size, depth: size * e.depth, detail: 'standard', block: 'auto' }, machine: MACHINE });
  if (r.skipped) return;
  const tone = { ...e, level: r.plan.level, front: r.plan.front };
  laid = size;
  stage.setTone(tone);
  stage.setBlock(r.plan.block);
  stage.setDots(r.dots, play);
  ['width', 'height', 'depth'].forEach((k, i) => { $('l-' + k).textContent = `${r.plan.block[i]} mm`; });
  const { shown } = await engine('count', { tone });
  $('gap').textContent = `${r.plan.gapXY.toFixed(3)} mm`;
  $('count').textContent = shown.toLocaleString('en');
  $('check').textContent = r.check.tooClose === 0 && r.check.wall >= MACHINE.wall ? 'safe' : 'not safe';
}
async function show(which) {
  name = which;
  $('pic').src = `web/example/${which}.jpg`;
  $('pic').alt = which === 'cat' ? 'Example: close photo of a ginger cat' : 'Example: portrait of a woman with dark wavy hair, looking to one side';
  for (const b of document.querySelectorAll('[data-example]')) b.setAttribute('aria-pressed', b.dataset.example === which);
  stage.scan(true);
  const buffer = await loadShape(`web/example/${which}.bin`);
  if (name !== which) return;
  await engine('shape', { buffer }, [buffer]);
  await lay(true);
}
const fail = () => { stage.scan(false); $('check').textContent = 'could not load'; };

// ---------------------------------------------------------------- controls
const slide = () => { const v = +$('size').value; $('o-size').textContent = `${v} mm`; $('size').style.setProperty('--at', `${((v - 25) / 75) * 100}%`); return v; };
$('size').addEventListener('input', () => { const k = slide() / laid; stage.stretch(k, k); });
$('size').addEventListener('change', () => lay().catch(fail));
for (const b of document.querySelectorAll('[data-example]')) b.addEventListener('click', () => show(b.dataset.example).catch(fail));
$('view').addEventListener('pointerdown', () => { touched = true; });
$('view').addEventListener('wheel', (e) => e.stopImmediatePropagation(), { capture: true });   // the wheel scrolls the page here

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
slide();
stage.setBlock([50, 80, 50], true);
show('portrait').catch(fail);

// The crystal swings from side to side until someone takes hold of it.
const start = performance.now();
(function swing(t) {
  if (!touched && !calm) stage.view(Math.sin((t - start) / 2600) * 0.75, 0.1);
  requestAnimationFrame(swing);
}(start));
if (calm) stage.view(-0.4, 0.1);
