// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The dot engine: a surface in millimetres -> laser dots that are never closer than the crystal allows.
//
// One laser pulse makes one tiny crack, about ten times longer along the beam than across it. Two cracks that touch can
// run together and split the block. The gaps known to be safe were tested on a grid: `gapXY` across the beam, `gapZ`
// along it. The rule here is as strict as that grid: two dots must be `gapXY` apart across the beam OR `gapZ` apart along
// it. (An ellipsoid between the two would let long cracks lie side by side closer than the test ever tried.) Distances
// are measured in "gap units" (x / gapXY, y / gapXY, z / gapZ); a dot keeps a cylinder of radius 1 and height +-1 free.
//
// layDots() fills the surface with the fullest safe set in coarse-to-fine passes, so the first N dots of the result
// are evenly spread for every N. A dot's place in that order is its rank. Lighting (tone.js) shows a dot when its
// rank is below the wanted density: light only ever removes dots from a safe set, so it cannot make it unsafe.
// A large surface is cut into strips (`laying`). Every other strip is filled at the same time, by as many helpers as there are, then the strips
// between them, which keep clear of what their neighbours have. The strips depend on the surface alone, so every computer makes the same dots.
// Pure module: no DOM, runs in a worker, in the page and in Node tests.
import { evenly } from './order.js';

export function rng(seed) {                                   // mulberry32: small, fast, repeatable
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Is a point inside a closed surface? Looks along z from the point and counts the walls in front of it: entering +1, leaving -1.
 * `cell` (mm): the walls are kept for one line of sight per cell.
 */
export function insideOf({ position: V, index: T }, cell) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < V.length; i += 3) { x0 = Math.min(x0, V[i]); x1 = Math.max(x1, V[i]); y0 = Math.min(y0, V[i + 1]); y1 = Math.max(y1, V[i + 1]); }
  x0 -= cell * 0.3137; y0 -= cell * 0.2719;                    // odd offsets: a line of sight never runs along an edge
  const w = Math.floor((x1 - x0) / cell) + 1, h = Math.floor((y1 - y0) / cell) + 1, from = new Uint32Array(w * h + 1);
  const S = new Float64Array((V.length / 3) * 2);              // every corner in cells, once for all its triangles
  for (let i = 0, j = 0; i < V.length; i += 3, j += 2) { S[j] = (V[i] - x0) / cell - 0.5; S[j + 1] = (V[i + 1] - y0) / cell - 0.5; }
  let room = T.length, n = 0, K = new Uint32Array(room), D = new Float32Array(room), W = new Int8Array(room);      // every wall a line of sight meets: which line, how deep, in or out
  for (let t = 0; t < T.length; t += 3) {
    const ia = T[t], ib = T[t + 1], ic = T[t + 2];
    const ax = S[ia * 2], ay = S[ia * 2 + 1], bx = S[ib * 2], by = S[ib * 2 + 1], cx = S[ic * 2], cy = S[ic * 2 + 1];
    const i0 = Math.max(0, Math.ceil(ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx)), i1 = Math.min(w - 1, Math.floor(ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx));
    if (i0 > i1) continue;                                    // most triangles lie between two lines of sight
    const j0 = Math.max(0, Math.ceil(ay < by ? (ay < cy ? ay : cy) : by < cy ? by : cy)), j1 = Math.min(h - 1, Math.floor(ay > by ? (ay > cy ? ay : cy) : by > cy ? by : cy));
    if (j0 > j1) continue;
    const all = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!all) continue;
    const az = V[ia * 3 + 2], bz = V[ib * 3 + 2], cz = V[ic * 3 + 2], way = all > 0 ? 1 : -1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const u = ((bx - i) * (cy - j) - (by - j) * (cx - i)) / all, v = ((cx - i) * (ay - j) - (cy - j) * (ax - i)) / all, s = 1 - u - v;
      if (!(u >= 0 && v >= 0 && s >= 0)) continue;
      if (n === room) { room *= 2; const k = K, d = D, m = W; (K = new Uint32Array(room)).set(k); (D = new Float32Array(room)).set(d); (W = new Int8Array(room)).set(m); }
      K[n] = j * w + i; D[n] = az * u + bz * v + cz * s; W[n++] = way;
    }
  }
  for (let q = 0; q < n; q++) from[K[q] + 1]++;
  for (let k = 0; k < w * h; k++) from[k + 1] += from[k];
  const at = from.slice(0, w * h), deep = new Float32Array(n), way = new Int8Array(n);
  for (let q = 0; q < n; q++) { const e = at[K[q]]++; deep[e] = D[q]; way[e] = W[q]; }
  return (x, y, z) => {
    const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell);
    if (i < 0 || j < 0 || i >= w || j >= h) return false;
    let n = 0;
    for (let k = from[j * w + i], end = from[j * w + i + 1]; k < end; k++) if (deep[k] > z) n += way[k];
    return n !== 0;
  };
}

/**
 * How much deeper than its place a deeper shell lies, 0 to 1 shell, for each vertex: a slow random drift, the same for all shells. Shells at one
 * fixed depth pack just as well, but looked at from the side they show as rows. `cell` (mm): how fast it changes.
 */
function drifts(V, cell) {
  const spot = (i, j, k) => {
    let h = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  };
  const out = new Float32Array(V.length / 3), ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  for (let n = 0; n < out.length; n++) {
    const x = V[n * 3] / cell, y = V[n * 3 + 1] / cell, z = V[n * 3 + 2] / cell, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = ease(x - i), b = ease(y - j), c = ease(z - k);
    const flat = (q) => mix(mix(spot(i, j, q), spot(i + 1, j, q), a), mix(spot(i, j + 1, q), spot(i + 1, j + 1, q), a), b);
    const v = mix(flat(k), flat(k + 1), c) * 6;               // up and down between 0 and 1, so that every depth is equally common
    out[n] = Math.abs((v % 2) - 1);
  }
  return out;
}

const RADII = [8, 5.657, 4, 2.828, 2, 1.414, 1], ROUNDS = [3, 3, 3, 3, 3, 3, 5];      // the passes, coarse to fine, and how often each looks at every spot
const WORK = RADII.map((r, p) => ROUNDS[p] / (r * r));
const ORDER = Uint8Array.of(0, 1, 2, 4, 3, 5, 6, 7);          // where a near dot is most likely: the own cell, the ones beside it, the far corner
const scales = (o) => { const y = o.beam === 'y'; return [1 / o.gapXY, 1 / (y ? o.gapZ : o.gapXY), 1 / (y ? o.gapXY : o.gapZ)]; };

/** One strip of a surface and the dots in it. o: as for layDots, and { axis: 0 (x) or 1 (y), from, to: mm, the strip's own part along that axis }. */
export class Strip {
  constructor(mesh, o) {
    const { position: V, index: T, normal: N, thick } = mesh, [sx, sy, sz] = scales(o), layers = Math.max(1, o.shells | 0), triangles = T.length / 3;
    this.mesh = mesh; this.o = o; this.layers = layers;
    this.inside = o.closed && layers > 1 ? insideOf(mesh, 0.6 * Math.min(o.gapXY, o.gapZ)) : null;
    const drift = layers > 1 ? drifts(V, 4 * o.gapXY) : null;
    const cdf = this.cdf = new Float64Array(triangles), sure = this.sure = new Uint8Array(triangles);      // running area in gap units; sure: the direction is sound all over the triangle
    let area = 0;
    for (let t = 0, e = 0; t < triangles; t++, e += 3) {
      const a = T[e] * 3, b = T[e + 1] * 3, c = T[e + 2] * 3;
      const ux = (V[b] - V[a]) * sx, uy = (V[b + 1] - V[a + 1]) * sy, uz = (V[b + 2] - V[a + 2]) * sz, vx = (V[c] - V[a]) * sx, vy = (V[c + 1] - V[a + 1]) * sy, vz = (V[c + 2] - V[a + 2]) * sz;
      const p = uy * vz - uz * vy, q = uz * vx - ux * vz, s = ux * vy - uy * vx;
      cdf[t] = area += Math.sqrt(p * p + q * q + s * s) / 2;
      if (N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2] > 0.01 && N[b] * N[c] + N[b + 1] * N[c + 1] + N[b + 2] * N[c + 2] > 0.01 && N[c] * N[a] + N[c + 1] * N[a + 1] + N[c + 2] * N[a + 2] > 0.01) sure[t] = 1;
    }
    this.area = area;
    // where to start looking for the triangle at a given area: a table instead of a walk past every triangle
    const jumps = Math.max(1, triangles >> 3), jump = this.jump = new Uint32Array(jumps + 2);
    this.perJump = jumps / (area || 1);
    for (let j = 0, t = 0; j <= jumps; j++) { const at = j / this.perJump; while (t < triangles - 1 && cdf[t] < at) t++; jump[j] = t; }
    // one row for each corner: place, direction, drift, thickness. Side by side in memory they are read four times as fast
    const M = this.rows = new Float32Array((V.length / 3) * 8);
    for (let i = 0, j = 0, e = 0; j < M.length; i += 3, j += 8, e++) {
      M[j] = V[i]; M[j + 1] = V[i + 1]; M[j + 2] = V[i + 2]; M[j + 3] = N[i]; M[j + 4] = N[i + 1]; M[j + 5] = N[i + 2];
      if (drift) M[j + 6] = drift[e];
      if (thick) M[j + 7] = thick[e];
    }
    const cap = this.cap = Math.ceil(area * layers) + 64;     // the most a set at distance 1 can hold is ~0.75 a unit area
    this.P = new Float32Array(cap * 3); this.N = new Float32Array(cap * 3); this.L = new Float32Array(cap); this.K = mesh.mark && new Int8Array(cap * 3); this.I = new Uint8Array(cap);
    this.n = 0; this.ends = []; this.seed = (o.seed || 1) >>> 0; this.outside = this.tried = 0;
    // the dots by place: a cell holds chunks of five dots, side by side in memory
    const most = cap + 4096;
    let bits = 12;
    while ((1 << bits) < most * 2 && bits < 23) bits++;
    this.head = new Int32Array(1 << bits);
    this.room(most);
  }
  room(most) { this.next = new Int32Array(most + 1); this.held = new Uint8Array(most + 1); this.C = new Float32Array((most + 1) * 16); this.chunks = 0; }
  key(X, Y, Z) { return ((Math.imul(Math.floor(X * this.inv), 73856093) ^ Math.imul(Math.floor(Y * this.inv), 19349663)) + Math.floor(Z * this.inv)) & (this.head.length - 1); }
  add(X, Y, Z) {
    const { head, next, held, C } = this, h = this.key(X, Y, Z);
    let c = head[h];
    if (c === 0 || held[c] === 5) { const e = ++this.chunks * 16; next[this.chunks] = c; held[this.chunks] = 0; head[h] = c = this.chunks; for (let i = 0; i < 15; i++) C[e + i] = 1e30; }
    const at = c * 16 + held[c]++ * 3;
    C[at] = X; C[at + 1] = Y; C[at + 2] = Z;
  }

  /**
   * One pass: about one try for each free spot, walking the surface in mesh order (neighbours in memory are neighbours in space, which is what makes
   * this fast; the random order the ranks need is made afterwards). near: dots of the strips beside it, in gap units.
   * -> { low, high }: its new dots that lie near its two ends, for those strips
   */
  pass(p, near) {
    const { mesh: { index: T, normal, lum: L, mark: K, thick }, o, layers, inside, cdf, sure, area, jump, perJump, rows: M, cap, P, N, L: Lm, K: Km, I, head } = this, triangles = cdf.length;
    const [sx, sy, sz] = scales(o), beamY = o.beam === 'y', plane = o.plane || 0, most = o.skin || Infinity, layerGap = Math.max(1, o.layerGap || 1.1), back = o.inward === 'back', { axis = 1, from = -Infinity, to = Infinity } = o;
    const [lx, ly, lz] = o.bounds ? o.bounds.min.map((v) => v - 1e-4) : [-Infinity, -Infinity, -Infinity], [hx, hy, hz] = o.bounds ? o.bounds.max.map((v) => v + 1e-4) : [Infinity, Infinity, Infinity], lp = beamY ? ly : lz, hp = beamY ? hy : hz;
    const r = RADII[p] * 1.0005, r2 = r * r, inv = this.inv = 1 / (2 * r), mask = head.length - 1;      // a hair over: safe after rounding to 32-bit floats
    const first = this.n;
    let { n, seed, outside, tried } = this;
    head.fill(0); this.chunks = 0;
    if (near && near.length / 3 + cap >= this.held.length) this.room(cap + near.length / 3 + 1);
    const { next, C } = this;
    for (const Q of [P.subarray(0, n * 3), near]) if (Q) for (let i = 0; i < Q.length; i += 3) this.add(Q[i], Q[i + 1], Q[i + 2]);
    const step = (r * r) / layers, far = step * perJump > 1;  // area per try
    for (let round = 0; round < ROUNDS[p]; round++) {
      let t = 0;
      // the random numbers are `rng`, written out: this loop runs some ten million times
      seed = (seed + 0x6d2b79f5) | 0; let q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q;
      for (let s = (((q ^ (q >>> 14)) >>> 0) / 4294967296) * step; s < area && n < cap; s += step) {
        seed = (seed + 0x6d2b79f5) | 0; q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q;
        const want = Math.min(area, s + (((q ^ (q >>> 14)) >>> 0) / 4294967296 - 0.5) * step);
        if (far && want > 0) t = jump[(want * perJump) | 0];
        while (t < triangles - 1 && cdf[t] < want) t++;
        while (t > 0 && cdf[t - 1] > want) t--;
        seed = (seed + 0x6d2b79f5) | 0; q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q;
        let u = ((q ^ (q >>> 14)) >>> 0) / 4294967296;
        seed = (seed + 0x6d2b79f5) | 0; q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q;
        let v = ((q ^ (q >>> 14)) >>> 0) / 4294967296;
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const w = 1 - u - v, ia = T[t * 3], ib = T[t * 3 + 1], ic = T[t * 3 + 2], a = ia * 8, b = ib * 8, c = ic * 8;
        let nx = 0, ny = 0, nz = 0, k = 0, turned = sure[t] === 0;      // the direction is worked out only where it is needed
        if (turned) {
          nx = M[a + 3] * w + M[b + 3] * u + M[c + 3] * v; ny = M[a + 4] * w + M[b + 4] * u + M[c + 4] * v; nz = M[a + 5] * w + M[b + 5] * u + M[c + 5] * v;
          const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
          if (!(nl > 1e-6)) continue;                         // a broken spot in the mesh: no direction, no dot
          nx /= nl; ny /= nl; nz /= nl;
        }
        if (layers > 1) { seed = (seed + 0x6d2b79f5) | 0; q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; k = Math.floor((((q ^ (q >>> 14)) >>> 0) / 4294967296) * layers); }
        let x = M[a] * w + M[b] * u + M[c] * v, y = M[a + 1] * w + M[b + 1] * u + M[c + 1] * v, z = M[a + 2] * w + M[b + 2] * u + M[c + 2] * v;
        if (k > 0) {                                          // deeper shells: each a safe gap behind the one before
          k += M[a + 6] * w + M[b + 6] * u + M[c + 6] * v;
          if (back) z -= (k * layerGap) / sz;
          else {
            if (!turned) {
              nx = M[a + 3] * w + M[b + 3] * u + M[c + 3] * v; ny = M[a + 4] * w + M[b + 4] * u + M[c + 4] * v; nz = M[a + 5] * w + M[b + 5] * u + M[c + 5] * v;
              const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
              nx /= nl; ny /= nl; nz /= nl; turned = true;
            }
            const mx = nx / sx, my = ny / sy, mz = nz / sz, d = (k * layerGap) / Math.sqrt(mx * mx + my * my + mz * mz);   // straight in, in gap units
            const ox = (mx * d) / sx, oy = (my * d) / sy, oz = (mz * d) / sz;
            const room = thick ? Math.min(most, 0.5 * (M[a + 7] * w + M[b + 7] * u + M[c + 7] * v)) : most;      // thin parts (ears, fingers) take fewer shells
            if (ox * ox + oy * oy + oz * oz > room * room) continue;
            x -= ox; y -= oy; z -= oz;
          }
        }
        const z1 = z, y1 = y;
        if (plane) {                                          // to the nearest layer of the machine, but not across the bounds; across the beam to the thousandth that files are written in
          const v = beamY ? y : z;
          let at = Math.round(v / plane) * plane;
          if (at > hp && v <= hp) at -= plane; else if (at < lp && v >= lp) at += plane;
          x = Math.round(x * 1e3) / 1e3;
          if (beamY) { y = at; z = Math.round(z * 1e3) / 1e3; } else { z = at; y = Math.round(y * 1e3) / 1e3; }
        }
        const along = axis === 0 ? x : y;
        if (along < from || along >= to) continue;            // another strip's
        tried++;
        if (!(x >= lx && y >= ly && z >= lz && x <= hx && y <= hy && z <= hz)) { outside++; continue; }
        const X = x * sx, Y = y * sy, Z = z * sz, gx = X * inv, gy = Y * inv, gz = Z * inv, i0 = Math.floor(gx), j0 = Math.floor(gy), k0 = Math.floor(gz);
        const di = gx - i0 < 0.5 ? -1 : 1, dj = gy - j0 < 0.5 ? -1 : 1, dk = gz - k0 < 0.5 ? -1 : 1;
        let free = true;                                      // is any dot inside the cylinder of radius r and height +-r? A cell is 2 r wide: 8 cells to look at
        look: for (let e = 0; e < 8; e++) {
          const f = ORDER[e];
          let g = head[((Math.imul(f & 1 ? i0 + di : i0, 73856093) ^ Math.imul(f & 2 ? j0 + dj : j0, 19349663)) + (f & 4 ? k0 + dk : k0)) & mask];
          while (g !== 0) {
            for (let m = g * 16, end = m + 15; m < end; m += 3) {
              const dx = C[m] - X, dy = C[m + 1] - Y, dz = C[m + 2] - Z;
              if (beamY ? dx * dx + dz * dz < r2 && dy < r && dy > -r : dx * dx + dy * dy < r2 && dz < r && dz > -r) { free = false; break look; }
            }
            g = next[g];
          }
        }
        if (!free || (k > 0 && inside !== null && !inside(x, y1, z1))) continue;      // in a sharp fold "straight in" can lead out of the body
        if (!turned) {
          nx = M[a + 3] * w + M[b + 3] * u + M[c + 3] * v; ny = M[a + 4] * w + M[b + 4] * u + M[c + 4] * v; nz = M[a + 5] * w + M[b + 5] * u + M[c + 5] * v;
          const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
          nx /= nl; ny /= nl; nz /= nl;
        }
        const i3 = n * 3;
        P[i3] = X; P[i3 + 1] = Y; P[i3 + 2] = Z; N[i3] = nx; N[i3 + 1] = ny; N[i3 + 2] = nz;
        Lm[n] = L[ia] * w + L[ib] * u + L[ic] * v; I[n] = k > 0 ? 1 : 0;
        if (K) for (let m = 0; m < 3; m++) Km[n * 3 + m] = Math.round(127 * (K[ia * 3 + m] * w + K[ib * 3 + m] * u + K[ic * 3 + m] * v));
        this.add(P[i3], P[i3 + 1], P[i3 + 2]);
        n++;
      }
    }
    Object.assign(this, { n, seed, outside, tried });
    this.ends.push(n);
    const s = axis === 0 ? sx : sy, edge = (test) => { const out = []; for (let i = first * 3; i < n * 3; i += 3) if (test(P[i + axis])) out.push(P[i], P[i + 1], P[i + 2]); return Float32Array.from(out); };
    return { low: edge((v) => v < from * s + r + 0.1), high: edge((v) => v > to * s - r - 0.1) };
  }

  end() {
    const { n, P, N, L, K, I, ends, tried, outside } = this;
    return { n, P: P.slice(0, n * 3), N: N.slice(0, n * 3), L: L.slice(0, n), K: K && K.slice(0, n * 3), I: I.slice(0, n), ends, tried, outside };
  }
}

/** A surface cut across its longer side into strips of about the same area: [{ mesh, o }] for Strip. A small one stays whole. */
function cut(mesh, o) {
  const { position: V, index: T, normal: N } = mesh, S = scales(o), layers = Math.max(1, o.shells | 0), whole = [{ mesh, o }], nv = V.length / 3;
  const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 2; k++) { const v = V[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const axis = (hi[1] - lo[1]) * S[1] >= (hi[0] - lo[0]) * S[0] ? 1 : 0, long = hi[axis] - lo[axis], least = 8.3 / S[axis] + 2 * (o.plane || 0);      // wider than the widest gap of a pass
  if (!(long > 3 * least)) return whole;
  const bins = new Float64Array(1024), per = bins.length / (long * 1.0001);
  let area = 0;
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
    const ux = (V[b] - V[a]) * S[0], uy = (V[b + 1] - V[a + 1]) * S[1], uz = (V[b + 2] - V[a + 2]) * S[2], vx = (V[c] - V[a]) * S[0], vy = (V[c + 1] - V[a + 1]) * S[1], vz = (V[c + 2] - V[a + 2]) * S[2];
    const p = uy * vz - uz * vy, q = uz * vx - ux * vz, s = ux * vy - uy * vx, one = Math.sqrt(p * p + q * q + s * s) / 2;
    bins[Math.floor((V[a + axis] - lo[axis]) * per)] += one; area += one;
  }
  const total = area * layers, parts = Math.min(24, Math.round(total / 25000));
  if (parts < 3) return whole;
  const ends = [];                                            // where one strip ends and the next begins
  for (let i = 0, sum = 0, last = lo[axis]; i < bins.length; i++) {
    const at = lo[axis] + (i + 1) / per;
    sum += bins[i];
    if (sum >= area / parts && at - last >= least && hi[axis] - at >= least) { ends.push(at); last = at; sum = 0; }
  }
  if (!ends.length) return whole;
  ends.push(Infinity);
  // How far along the axis the dots of each corner can lie: a deeper shell of a full figure moves with the direction of the surface.
  const from = new Float32Array(nv), to = new Float32Array(nv), slide = o.inward === 'back' || layers < 2 ? 0 : o.skin || Infinity, G = S.map((s) => 1 / (s * s)), spare = 0.1;
  for (let i = 0, e = 0; i < nv; i++, e += 3) {
    let down = 0, up = 0;
    if (slide) {
      const x = N[e] * G[0], y = N[e + 1] * G[1], z = N[e + 2] * G[2], c = (axis ? y : x) / (Math.sqrt(x * x + y * y + z * z) || 1);
      down = Math.max(0, Math.min(1, c + 0.15)) * slide || 0; up = Math.max(0, Math.min(1, 0.15 - c)) * slide || 0;
    }
    from[i] = V[e + axis] - down - spare; to[i] = V[e + axis] + up + spare;
  }
  const S1 = ends.length + 1, first = new Uint32Array(S1), nt = T.length / 3, a0 = new Uint8Array(nt), a1 = new Uint8Array(nt);
  for (let t = 0, e = 0; t < nt; t++, e += 3) {
    const a = T[e], b = T[e + 1], c = T[e + 2];
    let least = from[a], most = to[a], s = 0;
    if (from[b] < least) least = from[b];
    if (from[c] < least) least = from[c];
    if (to[b] > most) most = to[b];
    if (to[c] > most) most = to[c];
    while (ends[s] <= least) s++;
    a0[t] = s; first[s + 1]++;
    while (ends[s] <= most) { s++; first[s + 1]++; }
    a1[t] = s;
  }
  for (let s = 1; s < S1; s++) first[s] += first[s - 1];
  const list = new Uint32Array(first[S1 - 1]), fill = first.slice(), map = new Uint32Array(nv), seen = new Uint8Array(nv), used = new Uint32Array(nv);      // the triangles of each strip, one strip after another
  for (let t = 0; t < nt; t++) for (let s = a0[t]; s <= a1[t]; s++) list[fill[s]++] = t;
  return ends.map((end, s) => {
    const index = new Uint32Array((first[s + 1] - first[s]) * 3);
    let n = 0, k = 0;
    for (let i = first[s]; i < first[s + 1]; i++) for (let e = list[i] * 3, stop = e + 3; e < stop; e++) {
      const v = T[e];
      if (seen[v] !== s + 1) { seen[v] = s + 1; map[v] = n; used[n++] = v; }
      index[k++] = map[v];
    }
    const three = (from) => { const out = new Float32Array(n * 3); for (let i = 0, j = 0; i < n; i++, j += 3) { const e = used[i] * 3; out[j] = from[e]; out[j + 1] = from[e + 1]; out[j + 2] = from[e + 2]; } return out; };
    const one = (from) => { const out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = from[used[i]]; return out; };
    return { mesh: { position: three(V), index, normal: three(N), lum: one(mesh.lum), mark: mesh.mark && three(mesh.mark), thick: mesh.thick && one(mesh.thick) }, o: { ...o, axis, from: s ? ends[s - 1] : -Infinity, to: end, seed: (o.seed || 1) + 7919 * (s + 1) } };
  });
}

/** Does one job of `laying` on the strips kept in `strips`. */
export function take(strips, { at, begin, pass, near, end }) {
  if (begin) strips[at] = new Strip(begin.mesh, begin.o);
  if (!end) return strips[at].pass(pass, near);
  const made = strips[at].end();
  delete strips[at];
  return made;
}

/** The memory of such jobs and their results: it moves to another thread instead of being copied. */
export const buffers = (list) => list.flatMap((r) => Object.values(r).filter(ArrayBuffer.isView).map((v) => v.buffer));

/**
 * The work of layDots as lists of jobs that can be done at the same time: yields { jobs, share }, takes back their results in the same order (`take`), returns
 * the dots. A job for a strip must reach whoever did the first one for it.
 */
export function* laying(mesh, { onProgress, seeds, ...o }) {
  const parts = mesh.index.length ? cut(mesh, o) : [], S = parts.length, [sx, sy, sz] = scales(o), edges = parts.map(() => ({ low: [], high: [] })), all = WORK.reduce((a, b) => a + b, 0), none = new Float32Array(0);
  const join = (...lists) => { const l = lists.flat(), out = new Float32Array(l.reduce((n, v) => n + v.length, 0)); let at = 0; for (const v of l) { out.set(v, at); at += v.length; } return out; };
  // dots that are there before all others (detail.js): every strip keeps clear of those in and beside it
  const S0 = seeds?.lum.length ? Float32Array.from(seeds.xyz, (v, i) => v * [sx, sy, sz][i % 3]) : null, R = RADII[0] + 1, there = parts.map(({ o: { axis = 1, from = -Infinity, to = Infinity } }) => {
    const out = [], k = axis ? sy : sx;
    for (let i = 0; S0 && i < S0.length; i += 3) if (S0[i + axis] > from * k - R && S0[i + axis] < to * k + R) out.push(S0[i], S0[i + 1], S0[i + 2]);
    return Float32Array.from(out);
  });
  let done = 0;
  for (let p = 0; p < RADII.length; p++) for (let half = 0; half < Math.min(2, S); half++) {
    const jobs = [];
    for (let at = half; at < S; at += 2) jobs.push({ at, begin: p ? undefined : parts[at], pass: p, near: S > 1 || S0 ? join(edges[at - 1]?.high ?? [], edges[at + 1]?.low ?? [], there[at]) : undefined });
    const back = yield { jobs, share: done };
    jobs.forEach(({ at }, i) => { parts[at] = null; edges[at].low.push(back[i].low); edges[at].high.push(back[i].high); });
    done += WORK[p] / all / Math.min(2, S);
  }
  const made = S ? yield { jobs: parts.map((_, at) => ({ at, end: true })), share: 1 } : [], n = made.reduce((a, m) => a + m.n, 0);
  const tried = made.reduce((a, m) => a + m.tried, 0), outside = made.reduce((a, m) => a + m.outside, 0);
  const xyz = new Float32Array(n * 3), normal = new Float32Array(n * 3), lum = new Float32Array(n), rank = new Float32Array(n), inner = new Uint8Array(n), mark = mesh.mark && new Int8Array(n * 3);
  // The order: pass by pass (coarse first), shuffled inside each pass. A dot is named by its strip and its place in it.
  const strip = new Uint8Array(n), place = new Uint32Array(n), rand = rng((o.seed || 1) ^ 0x5bd1e995);
  let to = 0;
  for (let p = 0; p < RADII.length; p++) {
    const from = to;
    made.forEach(({ ends }, s) => { for (let i = p ? ends[p - 1] : 0; i < ends[p]; i++) { strip[to] = s; place[to++] = i; } });
    for (let i = to - 1; i > from; i--) {
      const j = from + Math.floor(rand() * (i - from + 1)), a = strip[i], b = place[i];
      strip[i] = strip[j]; place[i] = place[j]; strip[j] = a; place[j] = b;
    }
  }
  if (o.facing) {                                              // seen from the front: put them in the order that looks even from there
    const P = new Float32Array(n * 3);
    for (let i = 0, b = 0; i < n; i++, b += 3) { const p = made[strip[i]].P, a = place[i] * 3; P[b] = p[a] / sx; P[b + 1] = p[a + 1] / sy; }
    const order = evenly(P, o.gapXY / Math.sqrt(Math.max(1, o.shells)), rand), s = strip.slice(), q = place.slice();
    for (let i = 0; i < n; i++) { strip[i] = s[order[i]]; place[i] = q[order[i]]; }
  }
  for (let i = 0, b = 0; i < n; i++, b += 3) {
    const m = made[strip[i]], at = place[i], a = at * 3;
    xyz[b] = m.P[a] / sx; xyz[b + 1] = m.P[a + 1] / sy; xyz[b + 2] = m.P[a + 2] / sz;
    normal[b] = m.N[a]; normal[b + 1] = m.N[a + 1]; normal[b + 2] = m.N[a + 2];
    lum[i] = m.L[at]; inner[i] = m.I[at]; rank[i] = (i + 0.5) / n;
    if (mark) for (let k = 0; k < 3; k++) mark[b + k] = m.K[a + k];
  }
  const dots = { count: n, xyz, normal, lum, mark, rank, inner, clipped: tried ? outside / tried : 0 };
  if (S0) {
    const m = seeds.lum.length;
    for (const k of ['xyz', 'normal', 'lum', 'mark', 'rank', 'inner']) if (dots[k]) { const all = new dots[k].constructor(dots[k].length + (seeds[k]?.length ?? m)); all.set(dots[k]); if (seeds[k]) all.set(seeds[k], dots[k].length); dots[k] = all; }
    dots.count = n + m;
  }
  return dots;
}

/**
 * mesh: { position: Float32Array (mm, x right, y up, z towards the viewer), index: Uint32Array, normal: Float32Array,
 *         lum: Float32Array (0-1 per vertex), mark?: Float32Array (three per vertex, marks.js), thick?: Float32Array (mm of material behind each vertex) }
 * o: { gapXY, gapZ, beam: 'z' (crystal lies on its back) | 'y' (stands), shells, skin: mm, no dot lies deeper under the surface, layerGap (gap units, >= 1),
 *      inward: 'normal' | 'back', closed: the surface has an inside, and deeper shells must stay in it, bounds: {min:[3], max:[3]} the part of the block dots may use,
 *      facing: the dots are looked at from the front, so their order goes by how they are spread from there (order.js),
 *      seeds: dots that are there before all others, each a safe gap from the next: { xyz, normal, lum, mark, rank } (detail.js); they come last in the result,
 *      plane: mm, dots lie only at whole steps of this along the beam, and of 0.001 mm across it, so the machine works in flat layers and neither it nor the file rounds anything, seed, onProgress }
 * -> { count, xyz, normal, lum, mark (Int8), rank, inner (1: under the surface, 0: on it), clipped } (mm; typed arrays; sorted by rank; clipped: share of tries outside the bounds)
 */
export function layDots(mesh, o) {
  const work = laying(mesh, o), strips = [];
  let step = work.next();
  while (!step.done) { o.onProgress?.(step.value.share); step = work.next(step.value.jobs.map((job) => take(strips, job))); }
  o.onProgress?.(1);
  return step.value;
}

/**
 * The independent check run on the very dots that are exported (its own search, not the engine's bookkeeping).
 * o: the *hard limits* { gapXY, gapZ, beam, block }. -> { count, tooClose: pairs inside each other's cylinder,
 * closest: the nearest pair (1 = exactly at the limit; null: none within 1.5), closestMm, wall: mm to the nearest block face, broken: dots that
 * are not numbers }
 */
export function checkDots(xyz, o) {
  const n = xyz.length / 3, beamY = o.beam === 'y', reach = 1.5;      // looks this far (in limits) for the nearest neighbour: the width of a cell
  const sx = 1 / o.gapXY, sy = 1 / (beamY ? o.gapZ : o.gapXY), sz = 1 / (beamY ? o.gapXY : o.gapZ), cx = sx / reach, cy = sy / reach, cz = sz / reach;
  let bits = 12;
  while ((1 << bits) < n * 2 && bits < 23) bits++;
  const mask = (1 << bits) - 1, start = new Uint32Array(mask + 5), cellOf = new Uint32Array(n);
  const wx = o.block ? o.block[0] / 2 : 0, wy = o.block ? o.block[1] / 2 : 0, wz = o.block ? o.block[2] / 2 : 0;
  let broken = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let e = 0; e < n * 3; e += 3) {
    const x = xyz[e], y = xyz[e + 1], z = xyz[e + 2];
    if (!(x - x === 0 && y - y === 0 && z - z === 0)) { broken++; continue; }      // not a number, or endless
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  const wall = broken || !n ? NaN : Math.min(wx + x0, wx - x1, wy + y0, wy - y1, wz + z0, wz - z1);
  // cells beside each other in space lie near each other in memory; where there are more cells than places, they share them
  const deep = Math.ceil((z1 - z0) * cz) + 3 | 0, row = Math.imul(Math.ceil((x1 - x0) * cx) + 3, deep), column = (i, j) => (Math.imul(i, deep) + Math.imul(j, row)) | 0;
  for (let i = 0, e = 0; i < n; i++, e += 3) {
    const c = cellOf[i] = (column(Math.floor(xyz[e] * cx), Math.floor(xyz[e + 1] * cy)) + Math.floor(xyz[e + 2] * cz)) & mask;
    start[c + 1]++;
  }
  for (let c = 0; c <= mask; c++) start[c + 1] += start[c];
  start[mask + 2] = start[mask + 3] = start[mask + 4] = n;
  // the dots copied cell by cell, so each search reads a few short runs of memory
  const fill = start.slice(), Q = new Float32Array(n * 3), from = new Uint32Array(n);
  for (let i = 0, e = 0; i < n; i++, e += 3) {
    const s = fill[cellOf[i]]++;
    from[s] = i;
    Q[s * 3] = xyz[e]; Q[s * 3 + 1] = xyz[e + 1]; Q[s * 3 + 2] = xyz[e + 2];
  }
  let best = Infinity, tooClose = 0, bi = -1, bj = -1;
  // Each pair once: the rest of the own cell and the 13 cells after it. Cells may share a place in the table, so a near pair counts only
  // where its true cell is the one being looked at.
  for (let a = 0; a < n; a++) {
    const x = Q[a * 3], y = Q[a * 3 + 1], z = Q[a * 3 + 2], ci = Math.floor(x * cx), cj = Math.floor(y * cy), ck = Math.floor(z * cz);
    for (let side = 0; side < 5; side++) {
      const i = side < 2 ? ci : ci + 1, j = side === 0 ? cj : side === 1 ? cj + 1 : cj + side - 3, own = side === 0, least = own ? ck : ck - 1;
      const first = (column(i, j) + least) & mask, cells = ck + 2 - least, round = first + cells - 1 > mask;      // the run goes past the end of the table
      for (let part = 0; part < (round ? cells : 1); part++) {
        const c = round ? (first + part) & mask : first;
        for (let b = own && part === 0 ? a + 1 : start[c], end = start[round ? c + 1 : c + cells]; b < end; b++) {
          const dx = (Q[b * 3] - x) * sx, dy = (Q[b * 3 + 1] - y) * sy, dz = (Q[b * 3 + 2] - z) * sz;
          const across = beamY ? dx * dx + dz * dz : dx * dx + dy * dy, along = beamY ? dy * dy : dz * dz, far = across > along ? across : along;
          if (far >= 1 && far >= best) continue;
          const k = Math.floor(Q[b * 3 + 2] * cz);
          if (Math.floor(Q[b * 3] * cx) !== i || Math.floor(Q[b * 3 + 1] * cy) !== j || k < least || k > ck + 1) continue;
          if (far < 1) tooClose++;                            // closer than the limit both across and along
          if (far < best) { best = far; bi = from[a]; bj = from[b]; }
        }
      }
    }
  }
  const closestMm = bi < 0 ? null : Math.hypot(xyz[bi * 3] - xyz[bj * 3], xyz[bi * 3 + 1] - xyz[bj * 3 + 1], xyz[bi * 3 + 2] - xyz[bj * 3 + 2]);
  return { count: n, closest: best === Infinity ? null : Math.sqrt(best), tooClose, closestMm, wall: o.block ? wall : null, broken };
}
