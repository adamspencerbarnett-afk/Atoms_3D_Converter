// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The crystal on its stage: a glass block, the dots glowing inside it, and the measurements drawn on it.
import * as THREE from './vendor/three/three.module.js';
import { OrbitControls } from './vendor/three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from './vendor/three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from './vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/three/addons/postprocessing/OutputPass.js';
import { GLSL, toneUniforms } from './engine/tone.js';
import { untouched } from './engine/edit.js';
import { SPOT, LONG, VEIL, SIDE } from './engine/auto.js';
import { turner } from './engine/shape.js';

const LASER = new THREE.Color(0x4dff2e);
const LABEL = 6;                                              // px kept free beside the block and its plinth
const clamp = (v, most) => Math.max(-most, Math.min(most, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Stage {
  constructor(canvas, labels) {
    this.canvas = canvas;
    this.labels = labels;                                     // { width, height, depth }: elements that follow the block
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene();
    this.scene.background = backdrop();
    this.camera = new THREE.PerspectiveCamera(22, 1, 1, 4000);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.07, screenSpacePanning: true, minPolarAngle: 0.35, maxPolarAngle: 1.85, autoRotateSpeed: 0.9 });
    // left button or one finger turns; right button or two fingers move what is in the middle; the wheel zooms; double-click shows it all
    this.controls.zoomToCursor = true;
    this.controls.listenToKeyEvents(canvas);                  // the arrow keys move too
    this.controls.addEventListener('start', () => { this.homing = false; });
    canvas.addEventListener('dblclick', () => this.home());

    this.tint = { value: new THREE.Color(0xffc88a) };          // the light base: its colour and strength, shared by all it falls on
    this.power = { value: 1 };
    this.block = new THREE.Group();
    this.shine = { tint: this.tint, power: this.power, tall: { value: 80 } };
    this.glass = new THREE.Mesh(undefined, glass(THREE.FrontSide, 1, this.shine));
    this.back = new THREE.Mesh(undefined, glass(THREE.BackSide, 0.42, this.shine));
    this.glass.renderOrder = 3; this.back.renderOrder = 0;
    this.block.add(this.back, this.glass);
    this.scene.add(this.block);

    // shared by all objects; what each has for itself: Cloud
    this.uniforms = { near: { value: null }, veil: { value: null }, planes: { value: new THREE.Vector2(1, 4000) },
      tall: { value: 80 }, tint: this.tint, power: this.power, px: { value: 1 }, spot: { value: SPOT.uv }, along: { value: LONG.uv }, strong: { value: 1 }, laser: { value: LASER }, upto: { value: 1e6 } };
    this.clouds = new Map();
    this.covers = new THREE.Scene();
    this.hazes = new THREE.Scene();
    // Which dots there are is decided by `density` alone, exactly as in the file. All that follows is only how light meets them.
    const dot = /* glsl */ `
        attribute vec3 n, mark; attribute vec2 edit; attribute float lum, rank, hid;
        uniform float px, spot, along, strong, upto, fresh, slack, wide, tall; uniform vec2 planes; uniform highp sampler2D near;
        ${GLSL}
        float covered(vec2 at, float far) {                        // 1 where the figure has something nearer to the eye than this dot
          float z = planes.x * planes.y / (planes.y - texture2D(near, at).x * (planes.y - planes.x));
          return step(z, far - slack);
        }
        float behind(vec4 mv, vec2 at) {                           // 0 on the near side of the figure, 1 behind it
          vec2 r = 0.25 * wide * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) / -mv.z;
          return 0.2 * (covered(at, -mv.z) + covered(at + vec2(r.x, 0.0), -mv.z) + covered(at - vec2(r.x, 0.0), -mv.z) + covered(at + vec2(0.0, r.y), -mv.z) + covered(at - vec2(0.0, r.y), -mv.z));
        }
        // A dot is a tiny crack, long along the beam, which runs through the depth of the crystal. aside: 0 looking along the beam, 1 from the side
        float aside(vec4 mv) { float c = dot(viewMatrix[2].xyz, normalize(mv.xyz)); return 1.0 - c * c; }
        float body(float s) { return strong * sqrt(1.0 + ${(SIDE * SIDE - 1).toFixed(2)} * s); }      // from the side it is whiter and hides more
        bool there(vec4 at) { return shows(rank, density(lum, n, hid, mark), edit, hid) && at.z <= max(upto, 1e6 * (1.0 - fresh)) + 0.001; }`;      // an object that is new is engraved from the back to the front
    this.paints = {};
    this.paints.points = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `${dot}
        uniform highp sampler2D veil; uniform float power; varying float a, hot, soft, lit, slim; varying vec2 way;
        void main() {
          vec4 real = modelMatrix * vec4(position, 1.0), mv = viewMatrix * real;
          gl_Position = projectionMatrix * mv;
          bool on = there(real);
          vec2 at = gl_Position.xy / gl_Position.w * 0.5 + 0.5;
          float through = exp(-texture2D(veil, at).x);   // what the near side lets through of the far side
          float seen = on ? mix(1.0, through, behind(mv, at)) : 0.0;
          float k = px / -mv.z, d = spot * k, s = aside(mv), size = max(d, 2.6);      // real size on screen; smaller ones melt together as they do for the eye
          float reach = max(size, k * sqrt(spot * spot * (1.0 - s) + along * along * s));      // and its length, as seen from here
          vec2 to = viewMatrix[2].xy * -mv.z + mv.xy * viewMatrix[2].z;
          way = to / max(length(to), 0.0001);
          slim = reach / size;
          soft = smoothstep(4.0, 2.6, size);
          hot = fresh * smoothstep(1.6, 0.0, upto - real.z);
          a = seen * body(s) * (d * d) / (size * reach);           // a dot drawn larger is drawn fainter: zoom keeps the brightness
          lit = 0.16 + power * (0.62 + 0.75 * exp(-3.0 * clamp(real.y / tall + 0.5, 0.0, 1.0)));   // room light, and the base from below
          gl_PointSize = reach;
          if (seen < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float a, hot, soft, lit, slim; varying vec2 way; uniform vec3 laser, tint; uniform float glow, power;
        void main() {
          vec2 q = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y), c = vec2(dot(q, way), slim * (q.y * way.x - q.x * way.y));
          float r = dot(c, c), s = mix(smoothstep(0.5, 0.25, sqrt(r)), 2.4 * exp(-18.0 * r) * step(r, 0.25), soft);
          vec3 white = mix(vec3(0.86, 0.95, 1.0), mix(tint, vec3(1.0), 0.3), clamp(power * 4.0, 0.0, 1.0));
          gl_FragColor = vec4(mix(white * lit, laser * 2.2, hot) * glow, a * s);
        }` };

    // Two small pictures made before each frame. depths: every dot as a disc, so where the near sides of the objects are.
    // veils: how thick a near side is with dots. A dense side hides what is behind it, a thin one lets it through.
    const disc = 'if (length(gl_PointCoord - 0.5) > 0.5) discard;';
    this.paints.cover = { colorWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 edit; attribute float hid; uniform float px, wide, upto, fresh;
        void main() {
          vec4 real = modelMatrix * vec4(position, 1.0), mv = viewMatrix * real;
          gl_Position = real.z <= max(upto, 1e6 * (1.0 - fresh)) + 0.001 && edit.x + edit.y > 0.001 && hid < 3.5 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = max(1.0, 0.5 * wide * px / -mv.z);       // these pictures are half the size
        }`,
      fragmentShader: `void main() { ${disc} gl_FragColor = vec4(1.0); }` };
    this.paints.haze = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `${dot}
        varying float t;
        void main() {
          vec4 real = modelMatrix * vec4(position, 1.0), mv = viewMatrix * real;
          gl_Position = projectionMatrix * mv;
          float on = there(real) ? 1.0 - behind(mv, gl_Position.xy / gl_Position.w * 0.5 + 0.5) : 0.0;
          float d = 0.5 * spot * px / -mv.z;
          gl_PointSize = max(2.0, 2.0 * 0.5 * wide * px / -mv.z);
          t = ${VEIL.toFixed(2)} * on * body(aside(mv)) * (d * d) / (gl_PointSize * gl_PointSize);
          if (on < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `varying float t; void main() { ${disc} gl_FragColor = vec4(t); }` };
    this.depths = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.veils = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.uniforms.near.value = this.depths.depthTexture;
    this.uniforms.veil.value = this.veils.texture;

    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: LASER, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    this.sheet.renderOrder = 5;
    this.block.add(this.sheet);
    this.room = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x8fb3aa, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    this.room.renderOrder = 4;
    this.block.add(this.room);
    this.plinth = plinth(this.tint, this.power);
    this.scene.add(this.plinth);

    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.5, 0.72);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.size = [60, 80, 50];
    this.way = new THREE.Vector3();
    this.goal = this.size.slice();
    this.setBlock(this.size, true);
    this.view(-0.5, 0.12, 1);
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  /** The glass takes its new size over a few frames. */
  setBlock(size, now = false) {
    this.reachNow ||= this.reach();
    this.goal = size.slice();
    if (now || calm) { this.size = size.slice(); this.shapeBlock(); this.fit(); }
  }

  shapeBlock() {
    const [w, h, d] = this.size, bevel = Math.min(w, h, d) * 0.045;
    this.glass.geometry.dispose();
    this.glass.geometry = this.back.geometry = new RoundedBoxGeometry(w, h, d, 4, bevel);
    const y = h / 2;
    this.sheet.scale.set(w * 0.98, h * 0.98, 1);
    this.plinth.position.y = -y;
    this.plinth.scale.set((w + 10) / 100, 1, (d + 10) / 100);
    this.uniforms.tall.value = this.shine.tall.value = h;
  }

  /** The dots of one object. The home page and the start page have only one: 0. */
  cloud(id = 0) {
    let c = this.clouds.get(id);
    if (!c) this.clouds.set(id, c = new Cloud(this));
    return c;
  }
  /** Takes objects out of the crystal: all but these. */
  only(ids) { for (const [id, c] of this.clouds) if (!ids.includes(id)) { c.leave(); this.clouds.delete(id); } }
  setDots(dots, play) { this.cloud().setDots(dots); if (play) this.play([0]); }
  setTone(tone) { this.cloud().setTone(tone); }
  /** How this laser's dots look: their size, and how strong they are (1 = usual). */
  setLaser({ type, strength }) { const u = this.uniforms; u.spot.value = SPOT[type]; u.along.value = LONG[type]; u.strong.value = strength; }
  /** Runs the engraving of these objects, back to front. */
  play(ids) {
    this.scanning = false;
    if (calm) return;
    for (const [id, c] of this.clouds) c.uniforms.fresh.value = ids.includes(id) ? 1 : 0;
    const boxes = ids.map((id) => this.clouds.get(id).box);
    this.playing = { from: Math.min(...boxes.map((b) => b.min.z)) - 0.5, to: Math.max(...boxes.map((b) => b.max.z)) + 0.5, share: 0 };
    this.uniforms.upto.value = this.playing.from;
  }
  /** The part of the block that objects may use, as faint lines: { min, max } or null; touched: an object is held back by it. */
  setRoom(room, touched = false) {
    if (room) for (const [k, a] of ['x', 'y', 'z'].entries()) { this.room.scale[a] = room.max[k] - room.min[k]; this.room.position[a] = (room.max[k] + room.min[k]) / 2; }
    this.roomLight = room ? (touched ? 0.75 : 0.22) : 0;
    this.room.material.color.set(touched ? 0xffb43a : 0x8fb3aa);
  }

  /** The present view, for the brush. */
  sight() {
    const c = this.camera, m = c.matrixWorld.elements, eye = c.position.toArray();
    return { view: { eye, right: [m[0], m[1], m[2]], up: [m[4], m[5], m[6]], fwd: [-m[8], -m[9], -m[10]] } };
  }
  /** A spot on the page -> the spot of the picture plane at distance 1 (mm across for each mm away from the eye). */
  spotAt(x, y) {
    const box = this.canvas.getBoundingClientRect(), v = this.way.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2, 0.5).applyMatrix4(this.camera.projectionMatrixInverse);
    return [v.x / -v.z, v.y / -v.z];
  }
  /** Where on the page the view is centred. */
  middle() { const box = this.canvas.getBoundingClientRect(), v = this.way.copy(this.controls.target).project(this.camera); return [box.left + ((v.x + 1) / 2) * box.width, box.top + ((1 - v.y) / 2) * box.height]; }
  /** Where a place in the block (mm) is on the page: [x, y], from the canvas's corner. */
  screen(p) { const v = this.way.set(...p).project(this.camera); return [((v.x + 1) / 2) * this.view2.w, ((1 - v.y) / 2) * this.view2.h]; }
  /** What the eye sees at a spot of the page: a line { from, way }. */
  ray(x, y) { const [u, v] = this.spotAt(x, y), { view: { eye, right: R, up: U, fwd: F } } = this.sight(); return { from: eye, way: F.map((f, k) => f + u * R[k] + v * U[k]) }; }
  /** The object under a spot of the page, the nearest one if there are several: its id, or null. */
  hit(x, y, reach = 9) {
    const box = this.canvas.getBoundingClientRect(), { w, h } = this.view2, M = new THREE.Matrix4(), X = x - box.left, Y = y - box.top;
    let best = null, near = Infinity;
    for (const [id, c] of this.clouds) {
      if (!c.dots) continue;
      const m = M.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).multiply(c.points.matrix).elements, { xyz, count, edit, hidden } = c.dots, step = Math.max(1, Math.floor(count / 60000));
      const [a, b] = [w / 2, h / 2];
      let far = Infinity;
      for (let i = 0; i < count; i += step) {
        if (edit[i * 2] + edit[i * 2 + 1] === 0 || hidden[i] > 3) continue;
        const px = xyz[i * 3], py = xyz[i * 3 + 1], pz = xyz[i * 3 + 2], d = m[3] * px + m[7] * py + m[11] * pz + m[15];
        if (d <= 0 || d >= far) continue;
        const u = a + (a * (m[0] * px + m[4] * py + m[8] * pz + m[12])) / d - X, v = b - (b * (m[1] * px + m[5] * py + m[9] * pz + m[13])) / d - Y;
        if (u * u + v * v < reach * reach) far = d;
      }
      if (far < near) { near = far; best = id; }
    }
    return best;
  }
  /** Do the left button and one finger turn the crystal? Otherwise they are the brush's or the box's. */
  lead(turns) { Object.assign(this.controls, { touches: { ONE: turns ? THREE.TOUCH.ROTATE : null, TWO: THREE.TOUCH.DOLLY_PAN } }).mouseButtons.LEFT = turns ? THREE.MOUSE.ROTATE : null; }
  /** Page pixels for one unit of that plane. */
  get scale() { return this.view2.h / (2 * Math.tan((this.camera.fov * Math.PI) / 360)); }
  /** The view stands still while a stroke is drawn. */
  freeze(on) { this.still = on; this.controls.enableZoom = !on; }

  /** The base under the crystal. It changes what you see, never which dots there are. color: '#rrggbb', power: 0 (off) to 2. */
  setLight({ color, power }) {
    this.tint.value.set(color);
    this.power.value = power;
  }

  /** The laser sheet sweeping the block while the shape is being made. */
  scan(on) { this.scanning = on; }

  view(yaw, pitch, zoom = 1) {
    this.reachNow = this.reach();
    const r = this.reachNow / zoom;
    this.camera.position.set(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r);
    this.controls.target.set(0, 0, 0);
    this.homing = false;
    this.near();
    this.controls.update();
  }

  /** Back to the whole crystal, from the side it is seen from now. */
  home() { this.homing = true; }
  /** Zoomed in or moved: there is something to come back from. */
  away() { return this.controls.target.length() > 1 || this.camera.position.distanceTo(this.controls.target) < 0.93 * this.reachNow; }
  /** Moves the camera nearer to or farther from what it looks at. */
  range(k) { this.camera.position.sub(this.controls.target).multiplyScalar(k).add(this.controls.target); }
  near() { this.controls.minDistance = this.reachNow * 0.12; this.controls.maxDistance = this.reachNow * 2; }

  /** The distance from which block, plinth and size labels stay inside the free part of the page, however it is turned. */
  reach() {
    const [w, h, d] = this.goal, half = Math.tan((this.camera.fov * Math.PI) / 360), f = this.free ?? { w: 1, h: 1, full: 1 };
    const wide = (half * (f.w - 2 * LABEL)) / f.full, high = (half * f.h) / f.full, turn = Math.hypot(w / 2 + 6, d / 2 + 6), tilt = 0.2;
    let r = 0;
    for (let a = 0; a < 6.283; a += 0.1) {
      const x = Math.cos(a) * turn, z = Math.sin(a) * turn;
      for (const y of [-h / 2 - 7, h / 2]) {
        const near = z * Math.cos(tilt) + y * Math.sin(tilt), up = y * Math.cos(tilt) - z * Math.sin(tilt);
        r = Math.max(r, near + Math.abs(x) / wide, near + Math.abs(up) / high);
      }
    }
    return r;
  }

  fit() {
    const far = this.reach();                                 // a new window keeps what you were looking at, and how near
    this.range(far / (this.reachNow || far));
    this.reachNow = far;
    this.near();
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect(), w = Math.max(1, box.width), h = Math.max(1, box.height);
    const ratio = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    for (const t of [this.depths, this.veils]) t.setSize(Math.ceil((w * ratio) / 2), Math.ceil((h * ratio) / 2));
    const css = getComputedStyle(this.canvas.parentElement), pad = (k) => parseFloat(css.getPropertyValue(k)) || 0;
    const l = pad('--free-left'), r = pad('--free-right'), t = pad('--free-top'), b = pad('--free-bottom');
    this.free = { w: Math.max(100, w - l - r), h: Math.max(100, h - t - b), full: h };
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, (r - l) / 2, (b - t) / 2, w, h);   // the block sits in the middle of the free part
    this.uniforms.px.value = (h * ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.view2 = { w, h, l, r, t, b };
    this.fit();
  }

  frame(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    const gap = Math.max(...this.size.map((v, i) => Math.abs(v - this.goal[i])));
    if (gap > 0.01) {
      const k = gap < 0.15 ? 1 : 1 - Math.exp(-dt * 9), before = this.reachNow, was = this.size, at = this.controls.target, move = at.clone();
      this.size = was.map((v, i) => v + (this.goal[i] - v) * k);
      this.shapeBlock();
      this.reachNow = before + (this.reach() - before) * k;
      this.range(this.reachNow / before);
      at.set(...this.size.map((v, i) => (at.getComponent(i) * v) / was[i]));      // the same part of the crystal stays in the middle
      this.camera.position.add(move.subVectors(at, move));
      this.near();
    }
    const u = this.uniforms;
    let sheet = 0;
    if (this.playing) {
      const p = this.playing;
      p.share = Math.min(1, p.share + dt / 1.9);
      sheet = Math.min(1, (1 - p.share) * 6) * 0.07;
      this.sheet.position.z = u.upto.value = p.from + (p.to - p.from) * p.share;
      if (p.share >= 1) { this.playing = null; for (const c of this.clouds.values()) c.uniforms.fresh.value = 0; }
    } else if (this.scanning) {
      sheet = 0.09;
      this.sheet.position.z = Math.sin(t / 700) * this.size[2] * 0.45;
    }
    this.sheet.material.opacity += (sheet - this.sheet.material.opacity) * Math.min(1, dt * 10);
    this.room.material.opacity += ((this.roomLight ?? 0) - this.room.material.opacity) * Math.min(1, dt * 12);
    this.room.visible = this.room.material.opacity > 0.005;
    this.controls.autoRotate = !calm && Boolean(this.idle);
    if (!this.still) { this.controls.update(); this.hold(dt); }
    this.look();
    this.composer.render();
    this.place();
    this.drawn?.();
  }

  /** The whole crystal seen from the front, as a small square picture (Blob), for the list of models; id: with only this object in it. What is on the page stays as it is. */
  async snap(side = 480, id) {
    const c = this.camera, at = this.controls.target, was = { from: c.position.clone(), at: at.clone(), homing: this.homing, room: this.room.visible, sheet: this.sheet.material.opacity };
    if (this.size.some((v, i) => v !== this.goal[i])) this.setBlock(this.goal, true);
    this.view(-0.26, 0.09);
    c.updateMatrixWorld();
    this.room.visible = false; this.sheet.material.opacity = 0;
    const off = [];
    if (id !== undefined) for (const [k, o] of this.clouds) if (k !== id) o.each((p) => { if (p.visible) { p.visible = false; off.push(p); } });
    this.look();
    this.composer.render();
    for (const p of off) p.visible = true;
    const [w, h, d] = this.size, x = [], y = [];
    for (const i of [-1, 1]) for (const j of [-h / 2 - 5, h / 2]) for (const k of [-1, 1]) { const p = this.screen([(i * (w + 6)) / 2, j, (k * (d + 6)) / 2]); x.push(p[0]); y.push(p[1]); }
    const [l, r, t, b] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)], wide = Math.max(r - l, b - t) * 1.05, ratio = this.canvas.width / this.view2.w;
    const out = document.createElement('canvas'), g = out.getContext('2d');
    out.width = out.height = side;
    g.fillStyle = '#060808'; g.fillRect(0, 0, side, side);
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.canvas, ((l + r - wide) / 2) * ratio, ((t + b - wide) / 2) * ratio, wide * ratio, wide * ratio, 0, 0, side, side);      // in the same moment as it was drawn, or the canvas is empty
    c.position.copy(was.from); at.copy(was.at); this.homing = was.homing; this.room.visible = was.room; this.sheet.material.opacity = was.sheet;
    this.controls.update();
    return new Promise((yes) => out.toBlob(yes, 'image/webp', 0.86));
  }

  /** What the camera looks at stays inside the crystal; `home` brings it back to the middle. */
  hold(dt) {
    const at = this.controls.target, was = at.clone(), [w, h, d] = this.size;
    if (this.homing) {
      const k = calm ? 1 : 1 - Math.exp(-dt * 9), far = this.camera.position.distanceTo(at), left = this.reachNow - far;
      this.range((far + left * k) / far);
      at.multiplyScalar(1 - k);
      if (at.length() < 0.05 && Math.abs(left) < 0.3) this.homing = false;
    }
    at.set(clamp(at.x, w / 2), clamp(at.y, h / 2), clamp(at.z, d / 2));
    if (at.equals(was)) return;
    this.camera.position.add(was.subVectors(at, was));
    this.camera.updateMatrixWorld();
  }

  /** Where the objects' near sides are, and how thick it is with dots, seen from the camera. */
  look() {
    const r = this.renderer;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.depths);
    r.render(this.covers, this.camera);
    r.setRenderTarget(this.veils);
    r.render(this.hazes, this.camera);
    r.setRenderTarget(null);
  }

  /** Put the three size labels beside the edges they measure. */
  place() {
    if (!this.labels || !this.view2) return;
    const [w, h, d] = this.size, c = this.camera.position, sx = c.x >= 0 ? 1 : -1, sz = c.z >= 0 ? 1 : -1, v = new THREE.Vector3();
    const at = { width: [0, -h / 2 - 5, (d / 2 + 5) * sz], height: [(w / 2) * -sx, 0, (d / 2) * sz], depth: [(w / 2 + 6) * sx, -h / 2 - 5, 0] };
    for (const [k, p] of Object.entries(at)) {
      v.set(...p).project(this.camera);
      const out = k === 'height' ? (c.x * sz >= 0 ? -30 : 30) : 0;     // clear of the edge by half its own width
      const { w: wide, h: high, l, r, t, b } = this.view2, y = ((1 - v.y) / 2) * high, x = Math.min(wide - 26, Math.max(26, ((v.x + 1) / 2) * wide + out));
      this.labels[k].style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      this.labels[k].style.visibility = x > l && x < wide - r && y > t && y < high - b ? '' : 'hidden';   // zoomed in: not under the controls
    }
  }
}

/** The dots of one object: what glows, and what tells how much of the rest it hides (`cover`, `haze`). They stand around its own middle; `pose` puts them in the block. */
class Cloud {
  constructor(stage) {
    const own = { lamp: new THREE.Vector3(0, 0, 1), sculpt: 0.3, gain: 1, lift: 0, dark: 0, high: 0, cloth: 0, folds: 0, fine: 0, fill: 1, level: 1, curve: 1.5, limb: 0, rear: 0, over: 0, glow: 4.4, wide: 0.5, slack: 1, fresh: 0 };
    this.uniforms = { ...stage.uniforms, ...Object.fromEntries(Object.entries(own).map(([k, value]) => [k, { value }])) };
    this.matrix = new THREE.Matrix4();
    Object.assign(this, { laid: 0, glow: 4.4, crowd: 1 });
    for (const [name, to] of [['points', stage.block], ['cover', stage.covers], ['haze', stage.hazes]]) {
      const p = this[name] = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: this.uniforms, ...stage.paints[name] }));
      p.frustumCulled = p.matrixAutoUpdate = p.visible = false;
      p.renderOrder = 2;
      to.add(p);
    }
  }
  each(act) { for (const p of [this.points, this.cover, this.haze]) act(p); }
  leave() { this.points.geometry.dispose(); this.each((p) => { p.removeFromParent(); p.material.dispose(); }); }

  /** dots: { count?, xyz, normal, lum, rank, mark?, hidden?, edit? }; turn: how it was turned when they were laid, degrees */
  setDots(dots, turn = 0) {
    const g = new THREE.BufferGeometry(), n = dots.count ??= dots.rank.length, put = (name, list, each, share) => g.setAttribute(name, new THREE.BufferAttribute(list, each, share));
    put('position', dots.xyz, 3); put('n', dots.normal, 3, true); put('lum', dots.lum, 1, true); put('rank', dots.rank, 1);
    put('mark', dots.mark ?? new Int8Array(n * 3), 3, true);
    put('hid', dots.hidden ??= new Uint8Array(n), 1); put('edit', dots.edit ??= untouched(n), 2, true);
    this.dots = dots;
    this.laid = turn;
    this.points.geometry.dispose();
    this.each((p) => { p.geometry = g; p.visible = true; });
    g.computeBoundingBox();
    this.pose([0, 0, 0], turn);
  }
  /** What became of the dots among the other objects (engine/scene.js), and what was changed by hand (engine/edit.js): shown at once, without new dots. */
  setState(hidden) { this.dots.hidden.set(hidden); this.points.geometry.attributes.hid.needsUpdate = true; }
  setEdit(edit) { this.dots.edit.set(edit); this.edited(); }
  edited() { this.points.geometry.attributes.edit.needsUpdate = true; }

  /** Its place and turn. grow: how much wider, taller and deeper it is than when its dots were laid. While something moves the last dots are simply stretched; the real ones follow. */
  pose(at, turn = 0, grow = [1, 1, 1]) {
    const m = this.matrix, spin = new THREE.Matrix4(), ry = (deg) => { const [c, s] = turner(deg); return spin.set(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1); };
    m.makeTranslation(...at).multiply(ry(turn)).scale(new THREE.Vector3(...grow)).multiply(ry(-this.laid));
    this.each((p) => { p.matrix.copy(m); p.matrixWorldNeedsUpdate = true; });
    this.crowd = Math.min(1.5, grow[0] * grow[1]);            // squeezed together, the same dots would shine brighter
    this.uniforms.glow.value = this.glow * this.crowd;
    this.box = this.points.geometry.boundingBox?.clone().applyMatrix4(m);
  }
  /** wide: a disc (mm) that closes the gaps between dots; slack: how deep (mm) the near side is with its layers of dots. */
  setSkin(wide = 0.5, slack = 2.6) { this.uniforms.wide.value = wide; this.uniforms.slack.value = slack; }
  setTone(tone) {
    // the eye adapts to a denser cloud; more dots than usual in the same place cover each other, so the light grows more slowly than their number
    const full = 0.43 / this.uniforms.spot.value ** 2;       // dots per mm2 of a usual crystal: a smaller dot sends out less light
    this.glow = 4.4 * Math.pow(Math.min(1, full / (tone.front || full)), 0.8) * Math.pow(tone.dense || 1, -0.6);
    this.uniforms.glow.value = this.glow * this.crowd;
    for (const [k, v] of Object.entries(toneUniforms(tone))) if (k === 'lamp') this.uniforms.lamp.value.fromArray(v); else this.uniforms[k].value = v;
  }
}

function backdrop() {                                         // a dark room with a little light behind the crystal
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1024; c.height = 640;
  g.fillStyle = '#0a0b0b';
  g.fillRect(0, 0, 1024, 640);
  const r = g.createRadialGradient(512, 300, 10, 512, 300, 560);
  r.addColorStop(0, '#1d2021'); r.addColorStop(0.5, '#121415'); r.addColorStop(1, '#0a0b0b');
  g.fillStyle = r;
  g.fillRect(0, 0, 1024, 640);
  const n = g.getImageData(0, 0, 1024, 640);                  // a grain of noise: no bands in the dark
  for (let i = 0; i < n.data.length; i += 4) { const v = Math.random() * 3 - 1.5; n.data[i] += v; n.data[i + 1] += v; n.data[i + 2] += v; }
  g.putImageData(n, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Polished crystal, drawn as light only: what it reflects from three studio lamps, and a glow where it is seen edge-on. */
function glass(side, strength, shine) {
  return new THREE.ShaderMaterial({ side, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { strength: { value: strength }, ...shine },
    vertexShader: /* glsl */ `
      varying vec3 n, p;
      void main() { n = normal; p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float strength, power, tall; uniform vec3 tint; varying vec3 n, p;
      float lamp(vec3 r, vec3 c, vec2 size, float soft) {                 // a softbox: where the mirrored ray meets it
        vec3 f = normalize(c), u = normalize(cross(vec3(0.0, 1.0, 0.0), f)), v = cross(f, u);
        float k = dot(r, f);
        vec2 q = abs(vec2(dot(r, u), dot(r, v)) / max(k, 0.001)) - size;
        return step(0.0, k) * (1.0 - smoothstep(-soft, soft, max(q.x, q.y)));
      }
      void main() {
        vec3 e = normalize(cameraPosition - p), m = normalize(n) * (gl_FrontFacing ? 1.0 : -1.0), r = reflect(-e, m);
        float edge = pow(max(0.0, 1.0 - abs(dot(e, m))), 4.0);      // max: a hair below 0 gives no number, and the bloom makes a black square of that one pixel
        float light = lamp(r, vec3(-1.0, 0.25, 0.55), vec2(0.16, 0.9), 0.05) * 0.55 + lamp(r, vec3(1.0, 0.1, 0.35), vec2(0.06, 1.1), 0.03) * 0.7
                    + lamp(r, vec3(0.1, 1.0, 0.3), vec2(0.5, 0.16), 0.06) * 0.6 + lamp(r, vec3(0.35, 0.2, -1.0), vec2(0.5, 0.05), 0.04) * 0.4;
        vec3 flat_ = abs(m);
        float bevel = 1.0 - smoothstep(0.965, 0.999, max(flat_.x, max(flat_.y, flat_.z)));   // the polished edges catch the light
        float sky = 0.5 + 0.5 * r.y;
        // only the polished edges mirror the lamps: on a flat side a lamp would light the whole side at once and flash as the block turns
        vec3 c = vec3(0.80, 1.0, 0.95) * (0.012 + 0.10 * edge + bevel * (light * (0.5 + 0.9 * edge) + 0.05 + 0.16 * sky * sky));
        // light from the base runs up inside the block and leaves at its polished edges; low down the glass itself has a faint glow
        float up = clamp(p.y / tall + 0.5, 0.0, 1.0);
        c = c * mix(vec3(1.0), tint, 0.5) * 0.6 + tint * power * (bevel * (0.04 + 0.34 * exp(-5.0 * up)) + 0.035 * exp(-9.0 * up) + 0.015 * edge);
        gl_FragColor = vec4(c * strength * smoothstep(40.0, 150.0, distance(cameraPosition, p)), 1.0);   // zoomed in, the near glass would sweep across the view
      }` });
}

/** The light base: a dark body with a glowing plate the crystal stands on, and the pool of light around it on the table. */
function plinth(tint, power) {
  const g = new THREE.Group(), metal = new THREE.MeshStandardMaterial({ color: 0x2b2c2d, roughness: 0.5, metalness: 0.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(100, 6, 100), metal);
  body.position.y = -3.35;
  const flat = (size, y, code) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tint, power },
      vertexShader: 'varying vec2 q; void main() { q = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 tint; uniform float power; varying vec2 q; void main() { ${code} }` }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    g.add(m);
  };
  // the plate: brightest under the crystal, sharp towards the rim
  flat(100, -0.3, 'float e = max(abs(q.x), abs(q.y)); gl_FragColor = vec4(tint * power * (0.42 * (1.0 - smoothstep(0.78, 0.86, e)) * (1.0 - 0.6 * dot(q, q) * 0.5) + 0.05 * (1.0 - e)), 1.0);');
  flat(700, -6.5, 'vec2 k = max(abs(q) - 0.143, 0.0); float d = length(k); gl_FragColor = vec4(tint * (0.012 + 0.20 * power * exp(-13.0 * d)) * (1.0 - smoothstep(0.2, 0.86, d)), 1.0);');
  const key = new THREE.DirectionalLight(0xdff5ee, 1.1);
  key.position.set(-60, 90, 80);
  g.add(body, key, new THREE.HemisphereLight(0x9fb0b0, 0x0a0f0d, 0.35));
  return g;
}
