// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The two shelves of models, for the work area and the home page. My models: kept in this browser only (IndexedDB), never sent anywhere.
// Free models: files of the website (models/), the same for everyone; only the owner's own app can change them (atoms/shelf.py).
const NAME = 'atoms3d-models';

/** One piece of work with the browser's store. `about`: what the lists show, small; `files`: the project files, large, by the same id. */
function work(mode, act) {
  return new Promise((yes, no) => {
    const o = indexedDB.open(NAME, 1);
    o.onupgradeneeded = () => { o.result.createObjectStore('about', { keyPath: 'id' }); o.result.createObjectStore('files'); };
    o.onerror = () => no(o.error);
    o.onsuccess = () => {
      const t = o.result.transaction(['about', 'files'], mode), r = act(t.objectStore('about'), t.objectStore('files'));
      t.oncomplete = () => { o.result.close(); yes(r?.result); };
      t.onerror = t.onabort = () => { o.result.close(); no(t.error); };
    };
  });
}
const kept = (e) => new Error(e?.name === 'QuotaExceededError' ? 'There is no room left in this browser for the model. Save it as a file.' : 'This browser does not keep models, as in a private window. Save it as a file.');

/** My models, the newest first: { id, name, kind, block, objects, size, at, picture (bytes) }. */
export const mine = async () => (await work('readonly', (about) => about.getAll())).sort((a, b) => b.at - a.at);
/** Keeps a model, or puts it in the place of the one with this id. -> its id */
export async function keep(about, file, id = crypto.randomUUID()) {
  navigator.storage?.persist?.().catch(() => {});             // asks the browser not to clear it when the disk gets full
  const picture = about.picture && new Uint8Array(await about.picture.arrayBuffer());
  try { await work('readwrite', (a, f) => { a.put({ ...about, picture, id, size: file.size, at: Date.now() }); f.put(file, id); }); } catch (e) { throw kept(e); }
  return id;
}
export const rename = (id, name) => work('readwrite', (a) => { const r = a.get(id); r.onsuccess = () => { if (r.result) a.put({ ...r.result, name }); }; });
export const drop = (id) => work('readwrite', (a, f) => { a.delete(id); f.delete(id); });
export async function fileOf(id) {
  const file = await work('readonly', (a, f) => f.get(id));
  if (!file) throw new Error('This model is no longer in this browser.');
  return new Blob([await file.arrayBuffer()]);                // a copy: the stored one may be deleted or replaced meanwhile
}

/** The free models: { id, name, kind, block, objects, size, v }. base: where models/ is, seen from the page. */
export async function free(base) {
  const r = await fetch(`${base}index.json`, { cache: 'no-cache' });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error('The free models could not be loaded.');
  return r.json();
}
export const freeFile = (base, m, end = 'atoms') => `${base}${m.id}.${end}?v=${m.v}`;
export async function fetchFree(base, id) {
  const m = (await free(base)).find((v) => v.id === id);
  const r = m && await fetch(freeFile(base, m));
  if (!r?.ok) throw new Error('This free model is no longer here.');
  return { ...m, file: await r.blob() };
}
/** Free models are changed by the owner's own app only. app: its address */
export async function publish(app, what, body) {
  const r = await fetch(`${app}/api/models/${what}`, { method: 'POST', headers: { 'X-Atoms': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { throw new Error('The app on this computer is not answering. Start it again.'); });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Something went wrong.');
  return r.json();
}

// ------------------------------------------------------------------------------------------------ files
export const plainName = (s) => s.normalize('NFC').replace(/[^\p{L}\p{N} ._()-]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 80).trim();
/** Can this browser ask for a folder and a name itself? (Chrome and Edge; Firefox and Safari save to their download folder.) */
export const picks = 'showSaveFilePicker' in globalThis;
export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
/** Saves a file where the user wants it. make: gives the Blob, asked for after the place is chosen (the browser allows the question only right after a click). -> its name, or null: changed their mind */
export async function toFile(name, make, says = 'File') {
  const end = name.slice(name.lastIndexOf('.'));
  let at = null;
  if (picks) {
    try { at = await showSaveFilePicker({ id: end === '.atoms' ? 'atoms-models' : 'atoms-engrave', suggestedName: name, types: [{ description: says, accept: { 'application/octet-stream': [end] } }] }); } catch (e) { if (e.name === 'AbortError') return null; }
  }
  const blob = await make();
  if (!at) { download(blob, name); return name; }
  const out = await at.createWritable();
  await out.write(blob);
  await out.close();
  return at.name;
}

// ------------------------------------------------------------------------------------------------ the cards
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
const about = (m) => [m.objects > 1 ? `${m.objects} objects` : m.kind === 'solid' ? 'Full 3D' : 'Photo relief', `${m.block.map((v) => +(+v).toFixed(1)).join(' × ')} mm`, mb(m.size)].join(', ');
const make = (tag, set = {}, ...inside) => { const e = Object.assign(document.createElement(tag), set); e.append(...inside); return e; };
const urls = new WeakMap();                                   // one address for each stored picture, however often the list is painted
/** One model as a card. view: { text, href } or { text, go }; acts: [{ text, go, title, sure }], sure: the words that ask again before it is done, or { href, name } for a plain download */
export function card(m, picture, view, acts) {
  const src = typeof picture === 'string' ? picture : picture ? urls.get(picture) ?? urls.set(picture, URL.createObjectURL(new Blob([picture]))).get(picture) : '';
  const opens = (props, ...inside) => (view.href ? make('a', { href: view.href, ...props }, ...inside) : make('button', { type: 'button', onclick: view.go, ...props }, ...inside));
  const img = make('img', { alt: '', loading: 'lazy', decoding: 'async', width: 320, height: 320 });
  if (src) img.src = src;
  const look = opens({ className: 'look', tabIndex: -1 }, img);
  look.setAttribute('aria-hidden', 'true');                   // the button below does the same
  const main = opens({ className: 'view' }, view.text);
  main.setAttribute('aria-label', `${view.text}: ${m.name}`);
  return make('article', { className: 'model' }, look, make('h3', { textContent: m.name, title: m.name }), make('small', { textContent: about(m) }), make('div', { className: 'acts' }, main, ...acts.map(({ text, go, href, name, title = '', sure }) => {
    if (href) return Object.assign(make('a', { href, download: name, title, textContent: text }), { ariaLabel: `${text}: ${m.name}` });
    const b = make('button', { type: 'button', title, textContent: text });
    b.setAttribute('aria-label', `${text}: ${m.name}`);
    const calm = () => { b.textContent = text; b.classList.remove('sure'); b.setAttribute('aria-label', `${text}: ${m.name}`); };
    b.addEventListener('blur', calm);
    b.addEventListener('click', () => {
      if (sure && !b.classList.contains('sure')) { b.textContent = sure; b.classList.add('sure'); b.setAttribute('aria-label', `${sure} ${m.name}`); b.focus(); return; }
      calm();
      go(b.closest('.model'));
    });
    return b;
  })));
}
/** The name on a card becomes a field. done(name) is asked once, with a new name only. */
export function retitle(at, name, done) {
  const h = at.querySelector('h3'), box = make('input', { type: 'text', value: name, maxLength: 80, ariaLabel: 'New name', autocomplete: 'off', spellcheck: false });
  let over = false;
  const end = (ok) => { if (over) return; over = true; const now = box.value.replace(/\s+/g, ' ').trim(); box.replaceWith(h); if (ok && now && now !== name) { h.textContent = now; done(now); } };
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') { e.preventDefault(); end(false); } });
  box.addEventListener('blur', () => end(true));
  h.replaceWith(box);
  box.focus(); box.select();
}
/** My models as cards, with what can be done to them. again: paint the list anew; say(text): tells the user what went wrong */
export function own(m, view, again, say) {
  const does = (act) => async (at) => { try { await act(at); } catch (e) { say(e.message); } };
  return card(m, m.picture, view, [
    { text: 'Download', title: 'Save it as a file, in a place you choose', go: does(() => toFile(`${plainName(m.name) || 'model'}.atoms`, () => fileOf(m.id), 'Atoms model')) },
    { text: 'Rename', go: (at) => retitle(at, m.name, does(async (name) => { await rename(m.id, name); await again(); })) },
    { text: 'Delete', sure: 'Delete for good?', go: does(async () => { await drop(m.id); await again(); }) },
  ]);
}
