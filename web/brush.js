// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The brush: Erase and Add dots on the model. The circle follows the pointer, the dots of the model under it change at once; a finished stroke goes to
// the engine, which checks every gap. Beside the model there is nothing to change: the circle fades there, and a little farther out dragging turns the crystal.
import * as THREE from './vendor/three/three.module.js';
import { nearSide, reach, distanceAt, touched, press, finish } from './engine/edit.js';

const NEAR = 40;                                              // pixels: a stroke may begin this far beside the model
let ids = 0;

export class Brush {
  /** ready(): may a stroke begin? done(stroke): it is finished; size(mm): the circle's width on the figure */
  constructor(stage, svg, { ready, done, size }) {
    Object.assign(this, { stage, ready, done, size, mode: null, amount: 1, px: 60, frame: null, cell: 0.4, deep: 2, stroke: null, fingers: new Set() });
    this.svg = svg; this.ring = svg.querySelector('circle');
    const c = stage.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e), true);      // before the controls get it
    c.addEventListener('dblclick', (e) => { if (this.draws(e.clientX, e.clientY)) e.stopImmediatePropagation(); }, true);      // two quick dabs, not "show it all"
    c.addEventListener('pointermove', (e) => this.move(e));
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => this.up(e, k === 'pointercancel'));
    c.addEventListener('pointerleave', () => { this.at = null; this.draw(); });
    stage.controls.addEventListener('change', () => { clearTimeout(this.turning); this.turning = setTimeout(() => { this.turning = 0; this.draw(); }, 120); });
  }

  /** null: the pointer turns the crystal. */
  use(mode) {
    this.cancel();
    this.mode = mode;
    this.lead(!mode);
    this.stage.controls.mouseButtons.MIDDLE = mode ? THREE.MOUSE.ROTATE : THREE.MOUSE.DOLLY;
    this.svg.dataset.mode = mode ?? '';
    this.draw();
  }
  /** Does the left button, or one finger, turn the crystal? Otherwise it draws. */
  lead(turns) { Object.assign(this.stage.controls, { touches: { ONE: turns ? THREE.TOUCH.ROTATE : null, TWO: THREE.TOUCH.DOLLY_PAN } }).mouseButtons.LEFT = turns ? THREE.MOUSE.ROTATE : null; }
  /** New dots are on the stage: { frame: { extent, shift }, gap: mm, deep: mm, how thick the near side is } */
  fit({ frame, gap, deep }) { Object.assign(this, { frame, deep }); this.cell = Math.max(0.4, 4 * gap); this.seen = null; this.draw(); }

  /** Where the figure's near side is in the present view: worked out once for each view. */
  look() {
    const all = this.mode === 'add', key = [...this.stage.camera.matrixWorld.elements, all].join();
    if (this.seen?.key !== key || this.seen.dots !== this.stage.dots) {
      const s = this.stage.sight(), raw = nearSide(this.stage.dots, s.view, this.cell, all), body = raw.gone ? nearSide(this.stage.dots, s.view, this.cell, true) : raw;
      this.seen = { ...s, key, dots: this.stage.dots, body, near: s.slab ? null : reach(raw) };
    }
    return this.seen;
  }
  /** What is under the circle at a spot of the page? { far: mm from the eye, on: does it touch the model, draws: may a stroke begin there }.
   *  Where all is erased is still the model. */
  under(x, y) {
    const k = this.stage.scale, { far, on, away } = distanceAt((this.stroke ? this.seen : this.look()).body, ...this.stage.spotAt(x, y), this.px / 2 / k);
    return { far, on, draws: Boolean(this.mode) && away * k < NEAR };
  }
  draws(x, y) { return Boolean(this.mode && this.frame && this.stage.dots) && this.under(x, y).draws; }

  down(e) {
    if (e.pointerType === 'touch') this.fingers.add(e.pointerId);
    if (!this.mode) return;
    if (this.fingers.size > 1) { this.cancel(); return; }     // a second finger moves and zooms
    if (e.button !== 0) return;
    const draws = this.draws(e.clientX, e.clientY);
    this.lead(!draws);
    if (!draws) { this.spin = e.pointerId; this.draw(); return; }
    if (!this.ready()) return;
    const s = this.look();
    this.at = [e.clientX, e.clientY];
    this.stroke = { by: e.pointerId, path: [], hits: 0, marked: new Uint8Array(this.stage.dots.count), before: this.stage.dots.edit.slice(),
      one: { mode: this.mode, amount: this.amount, view: s.view, r: this.px / 2 / this.stage.scale, near: s.near, slab: s.slab, slack: this.deep, frame: this.frame } };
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
    const s = this.stroke, d = this.stage.dots, path = s.path.slice(Math.max(0, s.path.length - 2 * s.todo - 2));
    s.tick = 0; s.todo = 0;
    const picks = touched(s.one, path, d, this.frame).filter((i) => !s.marked[i]);
    for (const i of picks) s.marked[i] = 1;
    s.hits += picks.length;
    press(d.edit, picks, s.one);
    this.stage.edited();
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
    this.seen = null;                                         // erased for good: what is behind is the near side now
    if (s.hits) this.done({ id: ++ids, ...finish(s.one, Float32Array.from(s.path)) });      // beside the model: nothing has happened
    if (e.pointerType === 'touch') this.at = null;
    this.draw();
    this.free?.();
  }
  cancel() {
    if (!this.stroke) return;
    const s = this.stroke;
    cancelAnimationFrame(s.tick);
    this.stage.dots.edit.set(s.before);
    this.stage.edited();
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
    const { canvas, dots } = this.stage, box = canvas.getBoundingClientRect(), at = (this.mode && this.at) || (this.shown && this.stage.middle());
    this.svg.style.display = at ? '' : 'none';
    if (at) for (const [k, v] of [['cx', at[0] - box.left], ['cy', at[1] - box.top], ['r', this.px / 2]]) this.ring.setAttribute(k, v);
    if ((this.turning && !this.shown) || !this.frame || !dots) return;
    if (!this.mode && !at) { this.size((this.px / this.stage.scale) * this.stage.controls.getDistance()); canvas.classList.remove('draws'); return; }
    const slab = this.stage.sight().slab, under = this.under(...(at || this.stage.middle())), far = slab ? (slab[0] + slab[1]) / 2 : under.far;
    this.ring.classList.toggle('off', !under.on);
    canvas.classList.toggle('draws', under.draws || Boolean(this.stroke));
    if (far < Infinity) this.size((this.px / this.stage.scale) * far);
  }
  /** Resolves when no stroke is being drawn. */
  idle() { return this.stroke ? new Promise((r) => { this.free = r; }) : Promise.resolve(); }
}
