// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// AI Chat: the window at the lower left, and the tools the AI works with. The AI runs on this computer (atoms/chat.py); each tool it uses arrives here, is done on the page
// in plain sight, and is answered with words and a picture. The guide for the AI: atoms/skill/.
// Limits of building by hand: the AI adds parts and repairs, it does not model whole objects. Those come from a picture (ask_for_picture), which is faster and far better.
import { START, entry, added } from './engine/detail.js';

const $ = (id) => document.getElementById(id);
const ENHANCE = 'Enhance the whole figure: make it stand out in the glass, full and crisp, with the fades and fine lines of the picture.';
const BUILDS = ['add', 'copy', 'bend', 'cut'], READS = ['look', 'view', 'ask_for_picture'];
const SHAPES = 60, SOON = 240, LAST = 330, OVER = 600;        // for one message with new parts in it: how many shapes; seconds until the AI hears that time runs out, may change nothing more, and is stopped
const WHOLE = 'Whole objects are not built by hand here. Take back what does not look good, and use ask_for_picture.';
const pct = (v) => (v === undefined ? undefined : v / 100);

/**
 * page: what app.js offers: { me(): the chosen object, alive(o): is it still there, good(): are all gaps safe, facts(o): it in words, start(o): its settings at the start, touch(o, list), set(o, patch),
 *   build(o, tool, args): build.js, undo(o, steps): takes back what these three did, look(o, how): look.js, view(o, ways, dots): view.js, done(o): waits for the dots, offer(): the window of the plus button,
 *   mark(): a step for Undo, opened(on), api(path, body) }.
 * touch and set resolve when the new dots are on the stage and checked, or throw; build when the new shape is there, its dots come later.
 */
export function chat(page) {
  const win = $('chat'), log = $('c-log'), box = $('c-text'), said = [];
  let ai = '', run = null;                                    // run: { id, o, began, steps, shapes: how many were added, built: were there new parts, unit: mm of one unit at the start }

  const say = (who, text) => {
    const e = document.createElement('p');
    e.className = who; e.textContent = text;
    log.append(e);
    log.scrollTop = log.scrollHeight;
    return e;
  };
  const paint = () => {
    const o = page.me(), there = Boolean(o.shape), on = Boolean(run);
    $('b-chat').setAttribute('aria-expanded', !win.hidden);
    $('b-chat').classList.toggle('works', on);
    for (const id of ['c-send', 'c-text', 'c-all']) $(id).disabled = !ai || on || !there;
    $('c-quick').disabled = on || !there;
    $('c-quick').hidden = Boolean(o.touch);
    $('c-plain').hidden = !o.touch;
    $('c-plain').disabled = on;
    $('c-send').hidden = on; $('c-stop').hidden = !on;
    $('c-none').hidden = Boolean(ai);
    $('c-ask').hidden = !ai;
    $('c-hint').textContent = ai ? `What you type and pictures of ${o.shape ? `“${o.name}”` : 'the figure'} go to ${ai}, your original too. It can only work the tools of this window.` : '';
  };

  // ---------------------------------------------------------------------------------------------- the tools
  /** Pictures side by side, with rulers, as a JPEG in base64. list: [{ W, H, name, grey or rgb, across, down }], across and down: { from, to }: what a ruler says at its two ends, null: none; photo: goes first, as it is */
  function sheet(list, photo) {
    const edge = 34, top = 44, high = Math.max(...list.map((v) => v.H)), size = photo ? Math.min(560 / photo.width, high / photo.height) : 0, first = photo ? Math.round(photo.width * size) + 12 : 0;
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = first + list.reduce((n, v) => n + v.W + edge + 4, 0) + 4; c.height = high + top + 12;
    g.fillStyle = '#14181a'; g.fillRect(0, 0, c.width, c.height);
    g.font = '13px sans-serif'; g.textBaseline = 'middle';
    if (photo) { g.drawImage(photo, 4, top, photo.width * size, photo.height * size); g.fillStyle = '#ffffff'; g.fillText('ORIGINAL', 4, 9); photo.close(); }
    let x = first + edge;
    for (const { W, H, name, grey, rgb, across, down } of list) {
      const rgba = new ImageData(W, H), most = Math.max(...[across, down].map((r) => (r ? Math.abs(r.to - r.from) : 0))), step = [5, 10, 20, 50, 100, 200].find((s) => most / s <= 11) ?? 200;
      for (let p = 0, q = 0; q < rgba.data.length; p++, q += 4) { for (let e = 0; e < 3; e++) rgba.data[q + e] = grey ? grey[p] : rgb[p * 3 + e]; rgba.data[q + 3] = 255; }
      g.putImageData(rgba, x, top);
      g.fillStyle = '#ffffff'; g.textAlign = 'left';
      g.fillText(name, x, 9);
      g.strokeStyle = 'rgba(90, 200, 255, 0.28)'; g.fillStyle = '#7fd4ff';
      g.beginPath();
      const marks = (r, long, draw) => { if (r) for (let s = Math.ceil(Math.min(r.from, r.to) / step) * step; s <= Math.max(r.from, r.to); s += step) draw(s, ((s - r.from) / (r.to - r.from)) * long); };
      marks(across, W, (s, at) => { g.moveTo(x + at, top); g.lineTo(x + at, top + H); g.textAlign = 'center'; g.fillText(s, x + at, top - 9); });
      marks(down, H, (s, at) => { g.moveTo(x, top + at); g.lineTo(x + W, top + at); g.textAlign = 'right'; g.fillText(s, x - 4, top + at); });
      g.stroke();
      x += W + edge + 4;
    }
    return c.toDataURL('image/jpeg', 0.86).split(',')[1];
  }
  /** The figure's light and its dots side by side. Of the whole front also the picture as the user gave it: only there are its colours, and what is see-through. */
  async function shot(o, how) {
    const r = await page.look(o, how), photo = !how.area && how.side !== 'back' && o.photo ? await createImageBitmap(o.photo).catch(() => null) : null, { x, y, w, h } = r.area;
    const rulers = { W: r.W, H: r.H, across: { from: x, to: x + w }, down: { from: y, to: y + h } };
    return { image: sheet([{ ...rulers, name: 'LIGHT', grey: r.picture }, { ...rulers, name: 'CRYSTAL', grey: r.crystal }], photo), alike: r.alike };
  }
  /** The figure from any side, with rulers in x, y and z. */
  async function round(o, views, area, dots) {
    const r = await page.view(o, views.map((from) => ({ from, area, most: views.length > 2 ? 440 : 560 })), dots), says = (v) => (v ? `${v.name} ${v === 'y' ? 'down' : ''}`.trim() : '');
    return sheet(r.map((v, i) => ({ ...v, name: `${Array.isArray(views[i]) ? `TURN ${views[i].join(', TILT ')}` : String(views[i]).toUpperCase()}${v.across || v.down ? `  (${v.across ? `across: ${says(v.across)}` : ''}${v.across && v.down ? ', ' : ''}${v.down ? `down: ${says(v.down)}` : ''})` : ''}` })));
  }
  const near = (a, more) => (a ? { x: a.x - more, y: a.y - more, w: a.w + 2 * more, h: a.h + 2 * more } : undefined);
  /** The box around what an entry changes, with room around it. */
  function spot(e) {
    const P = e.points ?? e.area?.points;
    if (!P) return e.area && near(e.area, 0.35 * Math.max(e.area.w, e.area.h));
    const x = P.map((p) => p[0]), y = P.map((p) => p[1]), a = { x: Math.min(...x), y: Math.min(...y), w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) };
    return near(a, Math.max(30, 0.35 * Math.max(a.w, a.h)));
  }
  const numbers = (a) => (a ? ` full ${a.full}, empty ${a.empty}, fades ${a.fades}, lines ${a.lines}.` : '');
  const count = (o) => ` The figure has ${o.lit.toLocaleString('en')} dots${o.full ? `; the plain conversion had ${o.full.toLocaleString('en')}` : ''}.`;
  async function change(o, e) {
    const how = { side: e.side === 'back' ? 'back' : 'front', area: spot(e), most: 560 }, before = await page.look(o, { ...how, most: 300 });
    await page.touch(o, added(o.touch, e, o.shape.kind));
    const now = await shot(o, how), after = await page.look(o, { ...how, most: 300 });
    return { text: `Done, and the dot spacing is ${page.good() ? 'checked and safe' : 'NOT safe: undo this or make the figure smaller'}. Here before:${numbers(before.alike)} Now:${numbers(after.alike)}${count(o)}`, image: now.image };
  }
  const wide = (b, more) => b && Object.fromEntries(Object.entries(b).map(([k, [from, to]]) => [k, [from - more, to + more]]));
  /** Mm of one unit: it falls when a figure with its new parts has to become smaller to fit. */
  const unit = (o) => o.set.size / o.shape.across, shrunk = (o) => Math.round(100 * (1 - unit(o) / run.unit));
  /** New parts, or a piece of the figure changed. Its surface comes back at once; the dots are laid meanwhile. */
  async function built(o, tool, args) {
    const more = tool === 'add' && Array.isArray(args.shapes) ? args.shapes.length : 0;
    if (run.shapes + more > SHAPES) throw new Error(`That would be more than ${SHAPES} new shapes for one message. ${WHOLE}`);
    const r = await page.build(o, tool, args), less = shrunk(o);
    run.shapes += more; run.built = true;
    return { text: `${r.say}${less > 3 ? `\nAll together is larger now, so the figure itself had to become ${less} % smaller to fit into the crystal. Keep new parts closer to it if they need not reach so far. The user is told this at the end; do not repeat it.` : ''}`, image: await round(o, ['front', 'right'], wide(r.box, 40)) };
  }
  const tools = {
    async look(o, { area, side }) {
      if (side === 'back' && o.shape.kind !== 'solid') throw new Error('A photo relief has no back.');
      const r = await shot(o, { area, side });
      return { image: r.image, text: `Here:${numbers(r.alike)}${count(o)}` };
    },
    async view(o, { views, area, show }) {
      const list = Array.isArray(views) && views.length ? views.slice(0, 4) : ['front', 'right'];
      return { image: await round(o, list, area, show === 'crystal'), text: show === 'crystal' ? `The dots as they will be engraved.${count(o)}` : 'The surface. Added parts are orange.' };
    },
    ...Object.fromEntries(BUILDS.map((tool) => [tool, (o, args) => built(o, tool, args)])),
    async ask_for_picture() { run.asked = true; return { text: 'The user now sees a button that adds a picture. End here: say in one or two sentences what they should add a picture of, and that you can go on with it once it is in the crystal.' }; },
    retouch: (o, args) => change(o, entry({ ...args, tool: 'retouch' })),
    draw_line: (o, args) => change(o, entry({ ...args, tool: 'line' })),
    async settings(o, a) {
      const s = page.start(o), patch = { dots: pct(a.dots), contrast: pct(a.contrast), sculpt: pct(a.lamp), light: a.lamp_from, brightness: pct(a.brightness), dark: pct(a.dark_parts), bright: pct(a.bright_parts), layers: a.layers, size: a.size_mm,
        [o.shape.kind === 'solid' ? 'deep' : 'depth']: a.depth === undefined ? undefined : (o.shape.kind === 'solid' ? 1 : s.depth) * (a.depth / 100), width: pct(a.width), turn: a.turn, rear: a.fade_back };
      await page.set(o, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
      return { ...await tools.look(o, {}), text: `Done. ${page.facts(o)}` };
    },
    async undo(o, { steps = 1 }) {
      const n = page.undo(o, steps);
      run.steps = Math.max(0, run.steps - n);
      return { text: n ? `Took back ${n}.` : 'There is nothing of yours to take back.' };
    },
  };
  /** Does what the AI asks for. Building by hand has its limits in time: it hears of them, and they hold. */
  async function use(o, { tool, call }, args) {
    const s = (Date.now() - run.began) / 1000, builds = run.built || BUILDS.includes(tool);
    if (builds && s > LAST && !READS.includes(tool) && tool !== 'undo' && tool !== 'cut') throw new Error('The time is up: no more changes. Take back what does not look good, and end with your answer.');
    const r = await tools[tool](o, args);
    if (!READS.includes(tool) && tool !== 'undo') run.steps++;
    if (builds && s > SOON) r.text += '\nThe time is nearly up. Finish this part, look once, and end.';
    return r;
  }

  // ---------------------------------------------------------------------------------------------- one message
  async function send(text) {
    const o = page.me();
    text = text.trim();
    if (!text || run || !ai || !o.shape) return;
    page.mark();
    const mine = run = { o, began: Date.now(), steps: 0, shapes: 0, unit: unit(o), id: null }, line = say('you', text), doing = say('works', 'Starting…'), tick = setInterval(() => { doing.dataset.time = `${Math.floor((Date.now() - mine.began) / 60000)}:${String(Math.floor((Date.now() - mine.began) / 1000) % 60).padStart(2, '0')}`; }, 500);
    box.value = '';
    paint();
    let end = null;
    try {
      const before = said.slice(-10).map(([who, t]) => `${who}: ${t}`).join('\n');
      mine.id = (await (await page.api('/api/chat', { text: `${page.facts(o)}${before ? `\n\nEarlier in this conversation:\n${before}` : ''}\n\nThe user says:\n${text}` })).json()).id;
      if (mine.quit) await page.api(`/api/chat/${mine.id}/stop`, {});
      for (let n = 0; !end;) {
        if (mine.built && Date.now() - mine.began > OVER * 1000) { stop(); mine.late = true; }
        const { events } = await (await page.api(`/api/chat/${mine.id}/${n}`)).json();
        for (const e of events) {
          n++;
          if (e.end) { end = e; break; }
          let answer;
          const { note, ...args } = e.args ?? {};
          doing.textContent = typeof note === 'string' && note ? note.slice(0, 200) : 'Working…';
          log.scrollTop = log.scrollHeight;
          const row = !READS.includes(e.tool) && say('step', doing.textContent);
          log.append(doing);
          try {
            if (mine.quit || !page.alive(o)) throw new Error('The user has stopped this. Say so and end.');
            answer = await use(o, e, args);
          } catch (err) { answer = { error: err.message }; if (row) row.remove(); }
          await page.api(`/api/chat/${mine.id}/${e.call}`, answer);
        }
      }
    } catch (e) { end = { error: e.message }; }
    if (mine.built && page.alive(o)) { doing.textContent = 'Laying the dots of the new shape…'; await page.done(o).catch(() => {}); }
    const less = mine.built && mine.steps && page.alive(o) ? shrunk(o) : 0;
    clearInterval(tick);
    doing.remove();
    run = null;
    if (page.alive(o)) page.mark();
    if (end.stopped || mine.quit) say('note', mine.late ? 'This took too long, so it was stopped. For something large or detailed, add a picture of it with the plus button. Undo takes back what was changed.' : mine.steps ? 'Stopped. What was changed so far is there; Undo takes it back.' : 'Stopped.');
    else if (end.error) say('note bad', `${ai} could not finish: ${end.error}`);
    else { const answer = end.text || 'Done.'; say('ai', answer); said.push(['User', line.textContent], ['You', answer]); if (mine.steps) say('note', `${mine.steps} change${mine.steps > 1 ? 's' : ''}. Undo takes all of them back at once.`); }
    if (less > 3) say('note', `With its new parts the figure is larger, so it became ${less} % smaller to fit. A larger crystal gives it its size back.`);
    if (mine.asked) {
      const b = document.createElement('button');
      b.className = 'quiet'; b.textContent = 'Add a picture';
      b.addEventListener('click', page.offer);
      say('note', 'It becomes an object of its own, next to this one.').append(b);
      log.scrollTop = log.scrollHeight;
    }
    paint();
    focus();
  }
  /** Ends what the AI is doing. */
  function stop() {
    if (!run || run.quit) return;
    run.quit = true;
    if (run.id) page.api(`/api/chat/${run.id}/stop`, {}).catch(() => {});
  }
  /** The first step of every enhancement, without an AI. */
  async function quick() {
    const o = page.me();
    if (run || !o.shape || o.touch) return;
    page.mark();
    run = { o, steps: 0 };
    paint();
    const doing = say('works', 'Matching the dots to the picture…');
    try { await page.touch(o, [START[o.shape.kind]]); say('note', `Done: every part has body now, with the picture’s own fades, and its fine lines as rows of dots.${ai ? ' Now ask for anything you want to see better.' : ''}`); } catch (e) { say('note bad', e.message); }
    doing.remove();
    run = null;
    page.mark();
    paint();
    focus();
  }
  async function plain() { const o = page.me(); if (run || !o.touch) return; page.mark(); await page.touch(o, null).catch((e) => say('note bad', e.message)); page.mark(); say('note', 'Back to the plain conversion.'); paint(); focus(); }

  /** Ready to type; on a touch screen without its keyboard over everything. */
  const focus = () => { if (!win.hidden) (box.disabled || $('c-ask').hidden || matchMedia('(pointer: coarse)').matches ? log : box).focus({ preventScroll: true }); };
  const open = (on) => { win.hidden = !on; paint(); focus(); page.opened(on); };
  $('b-chat').addEventListener('click', () => open(win.hidden));
  $('c-close').addEventListener('click', () => { open(false); $('b-chat').focus(); });
  win.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); open(false); $('b-chat').focus(); } });
  $('c-send').addEventListener('click', () => send(box.value));
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(box.value); } });
  $('c-stop').addEventListener('click', stop);
  $('c-all').addEventListener('click', () => send(ENHANCE));
  $('c-quick').addEventListener('click', quick);
  $('c-plain').addEventListener('click', plain);
  return { paint, stop, working: () => Boolean(run), use: (name) => { ai = name || ''; paint(); } };
}
