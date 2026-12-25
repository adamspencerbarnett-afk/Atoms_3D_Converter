// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The light base under the crystal: colour and strength. For looking only; it never changes which dots there are.
const COLOURS = [['Warm', '#ffc88a'], ['White', '#fff3e2'], ['Cool', '#c4dcff'], ['Blue', '#4f8dff'], ['Green', '#5dff8a'], ['Red', '#ff5a48']];
const START = { color: COLOURS[0][1], power: 1 }, KEY = 'atoms.light';

/** Puts the controls into `box` and keeps `stage` lit by them. The choice is remembered in this browser. */
export function lightControls(box, stage) {
  let now = { ...START };
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (/^#[0-9a-f]{6}$/i.test(old?.color) && old.power >= 0 && old.power <= 2) now = { color: old.color, power: old.power };
  } catch { /* nothing kept */ }
  const make = (tag, set) => Object.assign(document.createElement(tag), set), spots = make('div', { className: 'spots' });
  const list = COLOURS.map(([name, color]) => {
    const b = make('button', { type: 'button', title: `${name} light` });
    b.setAttribute('aria-label', `${name} light`);
    b.style.setProperty('--c', color);
    b.addEventListener('click', () => set({ color }));
    return [b, color];
  });
  const any = make('input', { type: 'color', title: 'Any colour' }), power = make('input', { type: 'range', min: 0, max: 2, step: 0.05, title: 'Light strength' });
  any.setAttribute('aria-label', 'Any colour of light');
  power.setAttribute('aria-label', 'Light strength');
  any.addEventListener('input', () => set({ color: any.value }));
  power.addEventListener('input', () => set({ power: +power.value }));
  spots.append(...list.map(([b]) => b), any);
  box.append(spots, power);
  function set(change) {
    now = { ...now, ...change };
    stage.setLight(now);
    for (const [b, color] of list) b.setAttribute('aria-pressed', color === now.color);
    any.classList.toggle('on', !list.some(([, color]) => color === now.color));
    any.value = now.color;
    power.value = now.power;
    power.style.setProperty('--at', `${now.power * 50}%`);
    try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* private window */ }
  }
  set({});
}
