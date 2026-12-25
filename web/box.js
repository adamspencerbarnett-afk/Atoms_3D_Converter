// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The box around the chosen object. Drag inside it: the object moves. A corner makes it larger or smaller, an edge stretches it one way, the round handle on
// top turns it. A click on another object chooses that one, a click on empty glass puts the box away; dragging there turns the crystal as always.
// A right-click on an object (without dragging, which moves the view) asks for its menu.
// The page does the sums (engine/scene.js) and answers with what became possible: an object never leaves the safe part of the crystal.
import { turner } from './engine/shape.js';

const NS = 'http://www.w3.org/2000/svg', AXES = [0, 1, 2], CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]], EDGES = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const FACES = [[2, 1], [0, 2], [0, 1]];                       // the two directions of the picture on a side that looks along x, y, z
const TYPED = 'textarea, select, input:not([type=range], [type=checkbox], [type=radio], [type=file])';      // here Delete and Backspace belong to the text
const SNAP = 7, CLICK = 4;                                    // pixels
const EDGE_CUT = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const make = (tag, to, cls) => { const e = document.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); to.append(e); return e; };
const minus = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class Box {
  /**
   * now(): the object the box is for { id, at, turn, dims: [width, height, depth] }, or null.
   * begin(): a drag starts; pull({ axis, k, pin }), move(at), turn(degrees): from where it was at the start, as far as it gets; -> a word to show; end(kept): let go, or taken back.
   * lines(): where the middle of the object snaps to: for each axis [{ to, line }]; click(id or null); menu(id, x, y); nudge(axis, mm); remove(); free(): may the box take the pointer?
   */
  constructor(stage, svg, does) {
    Object.assign(this, { stage, svg, does, on: false, drag: null, press: null, asks: null, fingers: new Set(), was: null });
    this.back = make('path', svg, 'back'); this.face = make('path', svg, 'face'); this.guide = make('path', svg, 'guide');
    this.grips = [...CORNERS, ...EDGES].map((at) => ({ at, e: make('rect', svg, at[0] && at[1] ? 'corner' : 'edge') }));
    this.knob = make('g', svg, 'knob'); make('circle', this.knob).setAttribute('r', 13);
    make('path', this.knob).setAttribute('d', 'M4.6-4.4A6.3 6.3 0 1 0 6.3 .4M5.4-8v4H1.5');
    this.tag = make('text', svg);
    const c = stage.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e), true);      // before the controls get it
    c.addEventListener('pointermove', (e) => this.move(e));
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => this.up(e, k === 'pointercancel'));
    c.addEventListener('dblclick', (e) => { if (this.on && this.find(e)) e.stopImmediatePropagation(); }, true);
    addEventListener('keydown', (e) => this.key(e), true);
    const next = stage.drawn;
    stage.drawn = () => { next?.(); this.step(); };
  }
  show(on) { if (!on) this.cancel(); this.on = on; this.was = null; if (!on) this.stage.canvas.style.cursor = ''; }

  // ---------------------------------------------------------------- where it is on the page
  /** Which side of the object looks most at the eye: { axis, way }. It keeps to the last one until another is clearly more so. */
  side(o) {
    const [c, s] = turner(o.turn), d = minus(this.stage.sight().view.eye, o.at), look = [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c].map((v, k) => v * (this.last?.axis === k ? 1.15 : 1));
    const axis = AXES.reduce((a, b) => (Math.abs(look[b]) > Math.abs(look[a]) ? b : a));
    return (this.last = { axis, way: Math.sign(look[axis]) || 1 });
  }
  /** A spot of the object (-1 to 1 on each axis) in the block. */
  spot(o, p) { const [c, s] = turner(o.turn), [x, y, z] = p.map((v, k) => (v * o.dims[k]) / 2); return [o.at[0] + x * c + z * s, o.at[1] + y, o.at[2] + z * c - x * s]; }
  /** The spot of a grip: at its corner or edge of the near side. */
  gripAt(o, { axis, way }, [u, v]) { const p = [0, 0, 0], [a, b] = FACES[axis]; p[axis] = way; p[a] = u; p[b] = v; return this.spot(o, p); }

  /** Draws the box; called after every frame of the crystal, works only when something has moved. */
  draw() {
    const o = this.on && this.does.free() ? this.does.now() : null, cam = this.stage.camera.matrixWorld.elements, { w, h } = this.stage.view2, name = o ? [...cam, w, h, o.at, o.turn, o.dims, this.says, this.snapped?.map((v) => v?.line)].join() : '';
    if (name === this.was) return;
    this.was = name;
    this.svg.style.display = o ? '' : 'none';
    if (!o) return;
    const at = (p) => this.stage.screen(p), path = (list) => list.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(''), side = this.drag?.side ?? this.side(o);
    const all = Array.from({ length: 8 }, (_, i) => at(this.spot(o, [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1])));
    this.back.setAttribute('d', EDGE_CUT.map(([a, b]) => path([all[a], all[b]])).join(''));
    const near = CORNERS.map((c) => at(this.gripAt(o, side, c)));
    this.face.setAttribute('d', path(near) + 'Z');
    this.hull = hull(all);
    for (const g of this.grips) { g.on = at(this.gripAt(o, side, g.at)); const [x, y] = g.on; g.e.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${this.slope(o, side, g.at).toFixed(1)})`); }
    const top = near.reduce((a, b) => (b[1] < a[1] ? b : a))[1], mid = at(this.spot(o, [0, 1, 0]))[0], roof = this.stage.view2.t + 18;
    this.knobAt = [mid, top - 30 < roof ? Math.max(roof, top + 34) : top - 30];
    this.knob.setAttribute('transform', `translate(${this.knobAt.map((v) => v.toFixed(1)).join(' ')})`);
    const low = all.reduce((a, b) => (b[1] > a[1] ? b : a))[1];
    this.tag.textContent = this.says ?? '';
    this.tag.setAttribute('x', (this.drag?.how === 'turn' ? mid : (near[0][0] + near[1][0]) / 2).toFixed(1));
    this.tag.setAttribute('y', Math.min(low + 24, h - this.stage.view2.b - 8).toFixed(1));
    this.guide.setAttribute('d', this.snapped ? this.guides(o).map((l) => path(l.map(at))).join('') : '');
  }
  /** How the edge a grip sits on lies on the page, degrees. */
  slope(o, side, [u, v]) {
    if (u && v) return 0;
    const at = (p) => this.stage.screen(this.gripAt(o, side, p)), a = at(u ? [u, -1] : [-1, v]), b = at(u ? [u, 1] : [1, v]);
    return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  }
  guides(o) {
    const { plane, half } = this.drag, [a, b] = FACES[plane];
    return [[a, b], [b, a]].flatMap(([k, along]) => {
      if (!this.snapped[k]) return [];
      const from = [...o.at], to = [...o.at];
      from[k] = to[k] = this.snapped[k].line; from[along] = -half[along]; to[along] = half[along];
      return [[from, to]];
    });
  }

  // ---------------------------------------------------------------- what is under the pointer
  find(e) {
    if (!this.hull || !this.does.now()) return null;
    const box = this.stage.canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, reach = e.pointerType === 'touch' ? 24 : 12, far = ([a, b]) => Math.hypot(a - x, b - y);
    if (far(this.knobAt) < reach + 4) return { how: 'turn' };
    let best = null, least = reach;
    for (const g of this.grips) { const d = far(g.on) + (g.at[0] && g.at[1] ? 0 : 2); if (d < least) { least = d; best = g; } }      // a corner before an edge
    if (best) return { how: 'pull', grip: best };
    return this.hull.every((p, i) => { const q = this.hull[(i + 1) % this.hull.length]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) >= 0; }) ? { how: 'move' } : null;
  }
  /** Where the line of sight meets a plane. */
  meet(x, y, spot, normal) {
    const { from, way } = this.stage.ray(x, y), d = dot(way, normal);
    if (Math.abs(d) < 0.02) return null;
    const t = dot(minus(spot, from), normal) / d;
    return t > 0 ? from.map((v, k) => v + t * way[k]) : null;
  }

  // ---------------------------------------------------------------- the pointer
  down(e) {
    if (e.pointerType === 'touch') this.fingers.add(e.pointerId);
    if (!this.does.free()) return;
    if (this.fingers.size > 1) { this.press = null; this.cancel(); return; }      // a second finger moves and zooms
    this.asks = e.button === 2 ? { by: e.pointerId, x: e.clientX, y: e.clientY } : null;
    if (e.button !== 0) return;
    this.press = { by: e.pointerId, x: e.clientX, y: e.clientY };
    const hit = this.on ? this.find(e) : null;
    this.stage.lead(!hit);
    if (!hit) return;
    const o = this.does.now(), side = this.side(o), [c, s] = turner(o.turn), out = [[c, 0, -s], [0, 1, 0], [s, 0, c]];      // the object's own axes in the block
    const d = this.drag = { ...hit, by: e.pointerId, x: e.clientX, y: e.clientY, side, was: o, half: this.stage.goal.map((v) => v / 2) };
    if (hit.how === 'pull') {
      const [a, b] = FACES[side.axis], [u, v] = hit.grip.at, pin = [0, 0, 0];
      pin[a] = -u; pin[b] = -v;
      const from = this.gripAt(o, side, hit.grip.at), held = this.gripAt(o, side, [-u, -v]), normal = out[side.axis];
      Object.assign(d, { axis: u && v ? null : u ? a : b, pin, from, held, normal, grab: this.meet(e.clientX, e.clientY, from, normal) });
    } else if (hit.how === 'move') {
      const { fwd, eye } = this.stage.sight().view, plane = AXES.reduce((a, b) => (Math.abs(fwd[b]) > Math.abs(fwd[a]) ? b : a)), normal = AXES.map((k) => (k === plane ? 1 : 0)), from = [...o.at];
      from[plane] += (Math.sign(eye[plane] - o.at[plane]) * o.dims[plane]) / 2;
      Object.assign(d, { plane, normal, from, grab: this.meet(e.clientX, e.clientY, from, normal) });
    } else { const xs = this.hull.map((p) => p[0]); d.wide = Math.max(40, (Math.max(...xs) - Math.min(...xs)) / 2); }
    this.stage.freeze(true);
    this.stage.canvas.setPointerCapture(e.pointerId);
  }
  move(e) {
    const d = this.drag;
    if (this.press?.by === e.pointerId && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > (e.pointerType === 'touch' ? 2 * CLICK : CLICK)) this.press = null;
    if (this.asks && Math.hypot(e.clientX - this.asks.x, e.clientY - this.asks.y) > CLICK) this.asks = null;
    if (!d) {
      if (e.buttons || e.pointerType === 'touch' || !this.does.free()) return;
      const hit = this.on ? this.find(e) : null;
      this.stage.canvas.style.cursor = !hit ? '' : hit.how === 'move' ? 'move' : hit.how === 'turn' ? 'ew-resize' : this.arrow(hit.grip);
    } else if (d.by === e.pointerId && !this.press) this.next = [e.clientX, e.clientY];
  }
  /** The arrow that shows which way a grip goes. */
  arrow({ on }) {
    const mid = this.hull.reduce((a, p) => [a[0] + p[0] / this.hull.length, a[1] + p[1] / this.hull.length], [0, 0]), a = (((Math.atan2(on[1] - mid[1], on[0] - mid[0]) * 180) / Math.PI + 202.5) % 180) / 45;
    return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][Math.floor(a)];
  }
  /** After each frame: the pointer's last place counts, however often it was reported. */
  step() {
    const d = this.drag, to = this.next;
    this.next = null;
    if (d && to) {
      if (!d.moves) { d.moves = true; this.does.begin(); }
      this.snapped = null;
      if (d.how === 'turn') {
        let deg = d.was.turn + ((to[0] - d.x) / d.wide) * 57.3;
        const right = Math.round(deg / 45) * 45;
        deg = Math.abs(deg - right) < 4 ? right : Math.round(deg);
        this.says = this.does.turn((((deg + 180) % 360) + 360) % 360 - 180);
      } else {
        const at = d.grab && this.meet(...to, d.from, d.normal);
        if (at && d.how === 'pull') {
          const arm = minus(d.from, d.held), by = minus(at, d.grab), k = 1 + dot(by, arm) / dot(arm, arm);
          this.says = this.does.pull({ axis: d.axis, pin: d.pin, k: Math.max(0.02, k) });
        } else if (at) {
          const want = d.was.at.map((v, k) => (k === d.plane ? v : v + at[k] - d.grab[k])), lines = this.does.lines(), snap = (SNAP / this.stage.scale) * Math.hypot(...minus(this.stage.sight().view.eye, want));
          this.snapped = want.map((v, k) => (k === d.plane ? null : lines[k].reduce((best, l) => (Math.abs(l.to - v) < Math.abs((best?.to ?? v + snap) - v) ? l : best), null)));
          this.says = this.does.move(want.map((v, k) => this.snapped[k]?.to ?? v));
        }
      }
    }
    this.draw();
  }
  up(e, dropped) {
    this.fingers.delete(e.pointerId);
    const click = this.press?.by === e.pointerId ? this.press : null, d = this.drag, asks = this.asks;
    this.asks = null;
    if (asks?.by === e.pointerId && !dropped && this.does.free()) {      // in the box, but on a dark part of its object: that one is meant
      const id = this.stage.hit(e.clientX, e.clientY) ?? (this.on && this.find(e) ? this.does.now().id : null);
      if (id !== null) this.does.menu(id, e.clientX, e.clientY);
      return;
    }
    if (click) this.press = null;
    if (d?.by === e.pointerId) {
      if (dropped) { this.cancel(); return; }
      if (this.next) this.step();
      this.let(true);
    }
    if (!click || dropped || !this.does.free()) return;
    const id = this.stage.hit(e.clientX, e.clientY, e.pointerType === 'touch' ? 16 : 9);
    if (id !== null || !d) this.does.click(id);               // on the box, but beside its object: nothing
  }
  let(kept) {
    const d = this.drag;
    this.drag = this.next = this.snapped = null;
    this.says = undefined;
    this.was = null;
    this.stage.freeze(false);
    this.stage.lead(true);
    if (d.moves) this.does.end(kept);
  }
  cancel() { if (this.drag) this.let(false); }

  key(e) {
    if (!this.on || !this.does.free() || document.querySelector('dialog:modal')) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && !e.target.matches(TYPED)) {      // also right after a slider or a button was used
      if (!e.repeat && !this.drag) this.does.remove();        // held down it takes out one, not all
      e.preventDefault(); e.stopPropagation();
      return;
    }
    if (!(e.target === this.stage.canvas || e.target === document.body || e.target.matches('.tile > [aria-pressed=true]'))) return;
    if (e.key === 'Escape') { if (this.drag) this.cancel(); else this.does.click(null); }
    else if (/^Arrow/.test(e.key) && !e.ctrlKey && !e.metaKey && !this.drag) {
      const { right } = this.stage.sight().view, across = Math.abs(right[0]) >= Math.abs(right[2]) ? 0 : 2, step = e.shiftKey ? 5 : 0.5;
      const [axis, by] = { ArrowLeft: [across, -Math.sign(right[across])], ArrowRight: [across, Math.sign(right[across])], ArrowUp: [1, 1], ArrowDown: [1, -1] }[e.key];
      this.does.nudge(axis, by * step);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
}

/** The outline around some spots of the page, clockwise as seen. */
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (list) => {
    const out = [];
    for (const q of list) { while (out.length > 1 && turn(out.at(-2), out.at(-1), q) <= 0) out.pop(); out.push(q); }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}
