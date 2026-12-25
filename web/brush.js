// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The brush: Erase and Add dots on the model. The circle follows the pointer, the dots of the model under it change at once; a finished stroke goes to
// the engine, which checks every gap. Beside the model there is nothing to change: the circle fades there, and a little farther out dragging turns the crystal.
import * as THREE from './vendor/three/three.module.js';
import { nearSide, reach, distanceAt, touched, press, finish } from './engine/edit.js';

const NEAR = 40;                                              // pixels: a stroke may begin this far beside the model
let ids = 0;
/** Strokes of an opened project have numbers of their own: new ones go on after them. */
export const from = (n) => { ids = Math.max(ids, n); };

export class Brush {
  /**
   * targets(): the objects it can draw on, the one to prefer first: [{ id, cloud (stage.js), at: its place, frame: { extent, shift, turn }, gap: mm, deep: mm, how thick its near side is }].
   * ready(): may a stroke begin? done(stroke, id): it is finished; size(mm): the circle's width on the figure. A stroke is kept as seen from the middle of its object, so it moves with it.
   */
  constructor(stage, svg, { targets, ready, done, size }) {
    Object.assign(this, { stage, targets, ready, done, size, mode: null, amount: 1, px: 60, stroke: null, fingers: new Set(), seen: new Map() });
    this.svg = svg; this.ring = svg.querySelector('circle');
    const c = stage.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e), true);      // before the controls get it
    c.addEventListener('dblclick', (e) => { if (this.mode && this.under(e.clientX, e.clientY).draws) e.stopImmediatePropagation(); }, true);      // two quick dabs, not "show it all"
    c.addEventListener('pointermove', (e) => this.move(e));
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => this.up(e, k === 'pointercancel'));
    c.addEventListener('pointerleave', () => { this.at = null; this.draw(); });
    stage.controls.addEventListener('change', () => { clearTimeout(this.turning); this.turning = setTimeout(() => { this.turning = 0; this.draw(); }, 120); });
  }

  /** null: the pointer turns the crystal. */
  use(mode) {
    this.cancel();
    this.mode = mode;
    this.stage.lead(!mode);
    this.stage.controls.mouseButtons.MIDDLE = mode ? THREE.MOUSE.ROTATE : THREE.MOUSE.DOLLY;
    this.svg.dataset.mode = mode ?? '';
    this.draw();
  }
  /** New dots are on the stage, or an object has moved. */
  fit() { this.seen.clear(); this.draw(); }

  /** Where an object's near side is in the present view: worked out once for each view. */
  look(o) {
    const all = this.mode === 'add', dots = o.cloud.dots, key = [...this.stage.camera.matrixWorld.elements, ...o.at, all].join(), had = this.seen.get(o.id);
    if (had?.key === key && had.dots === dots) return had;
    const { view, slab } = this.stage.sight(), own = { ...view, eye: view.eye.map((v, k) => v - o.at[k]) }, cell = Math.max(0.4, 4 * o.gap);
    const raw = nearSide(dots, own, cell, all), body = raw.gone ? nearSide(dots, own, cell, true) : raw, now = { view: own, slab, key, dots, body, near: slab ? null : reach(raw) };
    this.seen.set(o.id, now);
    return now;
  }
  /** What is under the circle at a spot of the page? { on: the object, far: mm from the eye, touches: does the circle touch it, draws: may a stroke begin there }.
   *  Where all is erased is still the model. */
  under(x, y) {
    const k = this.stage.scale, spot = this.stage.spotAt(x, y), r = this.px / 2 / k;
    let best = { far: Infinity, away: Infinity };
    for (const [i, o] of (this.stroke ? [this.stroke.on] : this.targets()).entries()) {
      const { far, on, away } = distanceAt((this.stroke?.seen ?? this.look(o)).body, ...spot, r);
      if (on ? !best.touches || far < best.far : !best.touches && away < best.away) best = { on: o, far, touches: on, away };
      if (on && !i) break;                                    // the chosen one goes first, then the nearest one
    }
    return { ...best, draws: Boolean(this.mode) && best.away * k < NEAR };
  }

  down(e) {
    if (e.pointerType === 'touch') this.fingers.add(e.pointerId);
    if (!this.mode) return;
    if (this.fingers.size > 1) { this.cancel(); return; }     // a second finger moves and zooms
    if (e.button !== 0) return;
    const { on, draws } = this.under(e.clientX, e.clientY);
    this.stage.lead(!draws);
    if (!draws) { this.spin = e.pointerId; this.draw(); return; }
    if (!this.ready()) return;
    const s = this.look(on), { dots } = on.cloud;
    this.at = [e.clientX, e.clientY];
    this.stroke = { on, seen: s, by: e.pointerId, path: [], hits: 0, marked: new Uint8Array(dots.count), before: dots.edit.slice(),
      one: { mode: this.mode, amount: this.amount, view: s.view, r: this.px / 2 / this.stage.scale, near: s.near, slab: s.slab, slack: on.deep, frame: on.frame } };
    this.stage.freeze(true);
    this.stage.canvas.setPointerCapture(e.pointerId);
    this.add(e.clientX, e.clientY);
    this.draw();
  }
  move(e) {
    if (!this.mode || (this.stroke && e.pointerId !== this.stroke.by)) return;
    this.at = e.pointerType === 'touch' && !this.stroke ? null : [e.clientX, e.clientY];
    if (this.stroke) this.add(e.clientX, e.clientY);
    this.draw();
  }
  /** The next piece of the stroke: the dots it passes over change now. */
  add(x, y, last) {
    const { path, one } = this.stroke, [u, v] = this.stage.spotAt(x, y), n = path.length;
    if (n && Math.hypot(u - path[n - 2], v - path[n - 1]) < (last ? 1e-9 : 0.2 * one.r)) return;
    path.push(u, v);
    const s = this.stroke;
    s.todo = (s.todo ?? 0) + 1;
    s.tick ||= requestAnimationFrame(() => { if (this.stroke === s) this.paint(); });
  }
  paint() {
    const s = this.stroke, d = s.on.cloud.dots, path = s.path.slice(Math.max(0, s.path.length - 2 * s.todo - 2));
    s.tick = 0; s.todo = 0;
    const picks = touched(s.one, path, d, s.on.frame).filter((i) => !s.marked[i]);
    for (const i of picks) s.marked[i] = 1;
    s.hits += picks.length;
    press(d.edit, picks, s.one);
    s.on.cloud.edited();
  }
  up(e, dropped) {
    this.fingers.delete(e.pointerId);
    if (this.spin === e.pointerId) { this.spin = null; this.draw(); }
    const s = this.stroke;
    if (!s || e.pointerId !== s.by) return;
    if (dropped) { this.cancel(); return; }
    this.add(e.clientX, e.clientY, true);
    if (s.todo) { cancelAnimationFrame(s.tick); this.paint(); }
    this.stroke = null;
    this.stage.freeze(false);
    this.seen.clear();                                        // erased for good: what is behind is the near side now
    if (s.hits) this.done({ id: ++ids, ...finish(s.one, Float32Array.from(s.path)) }, s.on.id);      // beside the model: nothing has happened
    if (e.pointerType === 'touch') this.at = null;
    this.draw();
    this.free?.();
  }
  cancel() {
    if (!this.stroke) return;
    const s = this.stroke;
    cancelAnimationFrame(s.tick);
    s.on.cloud.setEdit(s.before);
    this.stroke = null;
    this.stage.freeze(false);
    this.draw();
    this.free?.();
  }

  /** The circle's size is being changed: show it on the middle of the view for a moment. */
  show() {
    clearTimeout(this.shown);
    this.shown = setTimeout(() => { this.shown = 0; this.draw(); }, 900);
    this.draw();
  }
  /** The circle, and its width in mm on the model. */
  draw() {
    if (this.spin != null) { this.svg.style.display = 'none'; return; }      // the crystal is being turned
    const { canvas } = this.stage, box = canvas.getBoundingClientRect(), at = (this.mode && this.at) || (this.shown && this.stage.middle());
    this.svg.style.display = at ? '' : 'none';
    if (at) for (const [k, v] of [['cx', at[0] - box.left], ['cy', at[1] - box.top], ['r', this.px / 2]]) this.ring.setAttribute(k, v);
    if ((this.turning && !this.shown) || !this.targets().length) return;
    if (!this.mode && !at) { this.size((this.px / this.stage.scale) * this.stage.controls.getDistance()); canvas.classList.remove('draws'); return; }
    const slab = this.stage.sight().slab, under = this.under(...(at || this.stage.middle())), far = slab ? (slab[0] + slab[1]) / 2 : under.far;
    this.ring.classList.toggle('off', !under.touches);
    canvas.classList.toggle('draws', under.draws || Boolean(this.stroke));
    if (far < Infinity) this.size((this.px / this.stage.scale) * far);
  }
  /** Resolves when no stroke is being drawn. */
  idle() { return this.stroke ? new Promise((r) => { this.free = r; }) : Promise.resolve(); }
}
