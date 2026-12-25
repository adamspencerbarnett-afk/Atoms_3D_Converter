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

const LASER = new THREE.Color(0x4dff2e);
const LABEL = 6;                                              // px kept free beside the block and its plinth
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
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.07, enablePan: false, minPolarAngle: 0.35, maxPolarAngle: 1.85, autoRotateSpeed: 0.9 });
    this.controls.addEventListener('start', () => { this.touched = performance.now(); });

    this.block = new THREE.Group();
    this.glass = new THREE.Mesh(undefined, glass(THREE.FrontSide, 1));
    this.back = new THREE.Mesh(undefined, glass(THREE.BackSide, 0.42));
    this.glass.renderOrder = 3; this.back.renderOrder = 0;
    this.block.add(this.back, this.glass);
    this.scene.add(this.block);

    this.uniforms = { lamp: { value: new THREE.Vector3(0, 0, 1) }, sculpt: { value: 0.3 }, gain: { value: 1 }, lift: { value: 0 }, level: { value: 1 }, curve: { value: 1.5 }, limb: { value: 0 }, rear: { value: 0 },
      solid: { value: 0 }, eye: { value: new THREE.Vector2(0, 1) }, near: { value: null }, slack: { value: 1 }, wide: { value: 0.5 }, planes: { value: new THREE.Vector2(1, 4000) },
      px: { value: 1 }, spot: { value: 0.075 }, reveal: { value: 1 }, span: { value: new THREE.Vector2(-1, 1) }, laser: { value: LASER }, glow: { value: 1.9 } };
    this.points = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 n; attribute float lum, rank, hid;
        uniform float px, spot, reveal, solid, slack, wide; uniform vec2 span, eye, planes; uniform highp sampler2D near; varying float a; varying float hot;
        ${GLSL}
        float covered(vec2 at, float far) {                        // 1 where the figure has something nearer to the eye than this dot
          float z = planes.x * planes.y / (planes.y - texture2D(near, at).x * (planes.y - planes.x));
          return step(z, far - slack);
        }
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = spot * px / -mv.z, size = max(d, 1.5);          // real size on screen, never under 1.5 pixels
          float level = mix(span.x, span.y, reveal);               // the laser works from the back to the front
          vec3 m = mix(n, vec3(n.x * eye.y - n.z * eye.x, n.y, n.x * eye.x + n.z * eye.y), solid);   // a solid figure is lit from where you stand
          float share = density(lum, m, hid * (1.0 - solid)), seen = 1.0;
          if (solid > 0.5) {
            vec2 at = gl_Position.xy / gl_Position.w * 0.5 + 0.5, r = 0.25 * wide * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) / -mv.z;
            seen = 1.0 - 0.2 * (covered(at, -mv.z) + covered(at + vec2(r.x, 0.0), -mv.z) + covered(at - vec2(r.x, 0.0), -mv.z) + covered(at + vec2(0.0, r.y), -mv.z) + covered(at - vec2(0.0, r.y), -mv.z));
          }
          if (solid > 0.5) seen *= smoothstep(0.0, 0.12, (share - rank) / max(share, 0.001));   // its light moves with you: dots fade in and out, never blink
          bool on = seen > 0.01 && rank < share && position.z <= level + 0.001;
          hot = reveal < 1.0 ? smoothstep(1.6, 0.0, level - position.z) : 0.0;
          a = seen * min(1.0, (d * d) / (size * size));                   // a dot drawn larger is drawn fainter: zoom keeps the brightness
          gl_PointSize = on ? size : 0.0;
          if (!on) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float a; varying float hot; uniform vec3 laser; uniform float glow;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float s = smoothstep(0.5, 0.25, length(c));
          gl_FragColor = vec4(mix(vec3(0.86, 0.95, 1.0), laser * 2.2, hot) * glow, a * s);
        }` }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.block.add(this.points);

    // Every dot as a small disc, depth only: what the figure itself covers, seen from the camera.
    this.cover = new THREE.Points(this.points.geometry, new THREE.ShaderMaterial({
      uniforms: this.uniforms, colorWrite: false,
      vertexShader: /* glsl */ `
        uniform float px, wide, reveal; uniform vec2 span;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = position.z <= mix(span.x, span.y, reveal) + 0.001 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = max(1.0, 0.5 * wide * px / -mv.z);       // the picture of the depths is half the size
        }`,
      fragmentShader: /* glsl */ `void main() { if (length(gl_PointCoord - 0.5) > 0.5) discard; gl_FragColor = vec4(1.0); }` }));
    this.cover.frustumCulled = false;
    this.depths = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.uniforms.near.value = this.depths.depthTexture;

    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: LASER, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    this.sheet.renderOrder = 5;
    this.block.add(this.sheet);
    this.plinth = plinth();
    this.scene.add(this.plinth);

    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.5, 0.72);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.size = [60, 80, 50];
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
  }

  /** Dots from the engine. `play`: run the engraving, back to front. */
  setDots(dots, play) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(dots.xyz, 3));
    g.setAttribute('n', new THREE.BufferAttribute(dots.normal, 3, true));
    g.setAttribute('lum', new THREE.BufferAttribute(dots.lum, 1, true));
    g.setAttribute('rank', new THREE.BufferAttribute(dots.rank, 1));
    g.setAttribute('hid', new THREE.BufferAttribute(dots.hidden ?? new Uint8Array(dots.rank.length), 1));
    this.points.geometry.dispose();
    this.points.geometry = this.cover.geometry = g;
    this.stretch(1, 1, 1);
    let lo = Infinity, hi = -Infinity;
    for (let i = 2; i < dots.xyz.length; i += 3) { const z = dots.xyz[i]; if (z < lo) lo = z; if (z > hi) hi = z; }
    this.uniforms.span.value.set(lo - 0.5, hi + 0.5);
    if (play && !calm) { this.uniforms.reveal.value = 0; this.playing = true; } else if (!this.playing) this.uniforms.reveal.value = 1;
    this.scanning = false;
  }

  /** While a slider moves: the last dots simply stretched on screen. The real ones follow on release. */
  stretch(x, y, z) { this.points.scale.set(x, y, z); this.cover.scale.set(x, y, z); }

  /**
   * How a full 3D figure is shown. Solid: its near side covers its far side, so it can be looked at all the way round. Off: see-through,
   * as dots in glass are. `wide`: a disc (mm) that closes the gaps between dots; `slack`: how far behind the near side (mm) dots still show.
   */
  setSolid(on, wide = 0.5, slack = 1) {
    this.uniforms.solid.value = on ? 1 : 0;
    this.uniforms.wide.value = wide;
    this.uniforms.slack.value = slack;
  }

  setTone(tone) {
    this.uniforms.glow.value = 1.9 * Math.pow(Math.min(1, 200 / (tone.front || 200)), 0.8);   // the eye adapts to a denser cloud
    const u = toneUniforms(tone);
    this.uniforms.lamp.value.fromArray(u.lamp);
    this.uniforms.sculpt.value = u.sculpt;
    this.uniforms.gain.value = u.gain;
    this.uniforms.lift.value = u.lift;
    this.uniforms.level.value = u.level;
    this.uniforms.curve.value = u.curve;
    this.uniforms.limb.value = u.limb;
    this.uniforms.rear.value = u.rear;
  }

  /** The laser sheet sweeping the block while the shape is being made. */
  scan(on) { this.scanning = on; }

  view(yaw, pitch, zoom = 1) {
    this.reachNow = this.reach();
    const r = this.reachNow / zoom;
    this.camera.position.set(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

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
    const dir = this.camera.position.clone().normalize();
    this.camera.position.copy(dir.multiplyScalar(this.reach()));
    this.reachNow = this.reach();
    this.controls.minDistance = this.reach() * 0.25;
    this.controls.maxDistance = this.reach() * 2;
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect(), w = Math.max(1, box.width), h = Math.max(1, box.height);
    const ratio = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.depths.setSize(Math.ceil((w * ratio) / 2), Math.ceil((h * ratio) / 2));
    const css = getComputedStyle(this.canvas.parentElement), pad = (k) => parseFloat(css.getPropertyValue(k)) || 0;
    const l = pad('--free-left'), r = pad('--free-right'), t = pad('--free-top'), b = pad('--free-bottom');
    this.free = { w: Math.max(100, w - l - r), h: Math.max(100, h - t - b), full: h };
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, (r - l) / 2, (b - t) / 2, w, h);   // the block sits in the middle of the free part
    this.uniforms.px.value = (h * ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.view2 = { w, h };
    this.fit();
  }

  frame(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    const gap = Math.max(...this.size.map((v, i) => Math.abs(v - this.goal[i])));
    if (gap > 0.01) {
      const k = gap < 0.15 ? 1 : 1 - Math.exp(-dt * 9), before = this.reachNow;
      this.size = this.size.map((v, i) => v + (this.goal[i] - v) * k);
      this.shapeBlock();
      const far = this.reach();
      this.camera.position.multiplyScalar(1 + (far / before - 1) * k);
      this.reachNow = before + (far - before) * k;
      this.controls.minDistance = far * 0.25; this.controls.maxDistance = far * 2;
    }
    const u = this.uniforms;
    let sheet = 0;
    if (this.playing) {
      u.reveal.value = Math.min(1, u.reveal.value + dt / 1.9);
      sheet = Math.min(1, (1 - u.reveal.value) * 6) * 0.07;
      this.sheet.position.z = u.span.value.x + (u.span.value.y - u.span.value.x) * u.reveal.value;
      if (u.reveal.value >= 1) this.playing = false;
    } else if (this.scanning) {
      sheet = 0.09;
      this.sheet.position.z = Math.sin(t / 700) * this.size[2] * 0.45;
    }
    this.sheet.material.opacity += (sheet - this.sheet.material.opacity) * Math.min(1, dt * 10);
    this.controls.autoRotate = !calm && (this.idle || t - (this.touched ?? -1e9) > 1e12);
    this.controls.update();
    if (u.solid.value) {
      const { x, z } = this.camera.position, l = Math.hypot(x, z) || 1;
      u.eye.value.set(x / l, z / l);
      this.renderer.setRenderTarget(this.depths);
      this.renderer.clear();
      this.renderer.render(this.cover, this.camera);
      this.renderer.setRenderTarget(null);
    }
    this.composer.render();
    this.place();
  }

  /** Put the three size labels beside the edges they measure. */
  place() {
    if (!this.labels || !this.view2) return;
    const [w, h, d] = this.size, c = this.camera.position, sx = c.x >= 0 ? 1 : -1, sz = c.z >= 0 ? 1 : -1, v = new THREE.Vector3();
    const at = { width: [0, -h / 2 - 5, (d / 2 + 5) * sz], height: [(w / 2) * -sx, 0, (d / 2) * sz], depth: [(w / 2 + 6) * sx, -h / 2 - 5, 0] };
    for (const [k, p] of Object.entries(at)) {
      v.set(...p).project(this.camera);
      const out = k === 'height' ? (c.x * sz >= 0 ? -30 : 30) : 0;     // clear of the edge by half its own width
      this.labels[k].style.transform = `translate(-50%, -50%) translate(${Math.min(this.view2.w - 26, Math.max(26, ((v.x + 1) / 2) * this.view2.w + out))}px, ${((1 - v.y) / 2) * this.view2.h}px)`;
    }
  }

  /** A still from the front for the director: the block alone, square. */
  snapshot(side = 720) {
    const cam = new THREE.PerspectiveCamera(20, 1, 1, 3000), [w, h, d] = this.goal, t = new THREE.WebGLRenderTarget(side, side, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    cam.position.z = (Math.max(w, h) * 1.08) / 2 / Math.tan((10 * Math.PI) / 180) + d / 2;
    const u = this.uniforms, keep = [u.px.value, u.reveal.value, u.solid.value];
    u.px.value = side / (2 * Math.tan((10 * Math.PI) / 180));
    u.reveal.value = 1;
    u.solid.value = 0;                                        // it judges the engraving, so as it is in glass
    this.plinth.visible = false;
    const r = this.renderer, px = new Uint8Array(side * side * 4);
    r.setRenderTarget(t);
    r.render(this.scene, cam);
    r.readRenderTargetPixels(t, 0, 0, side, side, px);
    r.setRenderTarget(null);
    this.plinth.visible = true;
    [u.px.value, u.reveal.value, u.solid.value] = keep;
    t.dispose();
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = side;
    const img = g.createImageData(side, side);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const a = (y * side + x) * 4, b = ((side - 1 - y) * side + x) * 4;
      for (let k = 0; k < 3; k++) img.data[a + k] = 255 * Math.pow(px[b + k] / 255, 1 / 2.2);   // targets hold linear light
      img.data[a + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL('image/jpeg', 0.88);
  }
}

function backdrop() {                                         // a dark room with a little light behind the crystal
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1024; c.height = 640;
  g.fillStyle = '#0d1211';
  g.fillRect(0, 0, 1024, 640);
  const r = g.createRadialGradient(512, 300, 10, 512, 300, 560);
  r.addColorStop(0, '#2b3a37'); r.addColorStop(0.5, '#18211f'); r.addColorStop(1, '#0d1211');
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
function glass(side, strength) {
  return new THREE.ShaderMaterial({ side, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { strength: { value: strength } },
    vertexShader: /* glsl */ `
      varying vec3 n, p;
      void main() { n = normal; p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float strength; varying vec3 n, p;
      float lamp(vec3 r, vec3 c, vec2 size, float soft) {                 // a softbox: where the mirrored ray meets it
        vec3 f = normalize(c), u = normalize(cross(vec3(0.0, 1.0, 0.0), f)), v = cross(f, u);
        float k = dot(r, f);
        vec2 q = abs(vec2(dot(r, u), dot(r, v)) / max(k, 0.001)) - size;
        return step(0.0, k) * (1.0 - smoothstep(-soft, soft, max(q.x, q.y)));
      }
      void main() {
        vec3 e = normalize(cameraPosition - p), m = normalize(n) * (gl_FrontFacing ? 1.0 : -1.0), r = reflect(-e, m);
        float edge = pow(1.0 - abs(dot(e, m)), 4.0);
        float light = lamp(r, vec3(-1.0, 0.25, 0.55), vec2(0.16, 0.9), 0.05) * 0.55 + lamp(r, vec3(1.0, 0.1, 0.35), vec2(0.06, 1.1), 0.03) * 0.7
                    + lamp(r, vec3(0.1, 1.0, 0.3), vec2(0.5, 0.16), 0.06) * 0.6 + lamp(r, vec3(0.35, 0.2, -1.0), vec2(0.5, 0.05), 0.04) * 0.4;
        vec3 flat_ = abs(m);
        float bevel = 1.0 - smoothstep(0.965, 0.999, max(flat_.x, max(flat_.y, flat_.z)));   // the polished edges catch the light
        float sky = 0.5 + 0.5 * r.y;
        // only the polished edges mirror the lamps: on a flat side a lamp would light the whole side at once and flash as the block turns
        vec3 c = vec3(0.80, 1.0, 0.95) * (0.012 + 0.10 * edge + bevel * (light * (0.5 + 0.9 * edge) + 0.05 + 0.16 * sky * sky));
        gl_FragColor = vec4(c * strength * smoothstep(40.0, 150.0, distance(cameraPosition, p)), 1.0);   // zoomed in, the near glass would sweep across the view
      }` });
}

function plinth() {                                           // a dark metal foot with a thin line of laser light in it
  const g = new THREE.Group(), metal = new THREE.MeshStandardMaterial({ color: 0x39433f, roughness: 0.55, metalness: 0.3 });
  const slab = (w, h, y, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m); b.position.y = y; g.add(b); };
  slab(100, 1.6, -0.85, metal);
  slab(98.5, 0.5, -1.9, new THREE.MeshBasicMaterial({ color: LASER.clone().multiplyScalar(0.8) }));
  slab(100, 5, -4.65, metal);
  const key = new THREE.DirectionalLight(0xdff5ee, 1.1);
  key.position.set(-60, 90, 80);
  g.add(key, new THREE.HemisphereLight(0x9fb8b0, 0x0a0f0d, 0.35));
  return g;
}
