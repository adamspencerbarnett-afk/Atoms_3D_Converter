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
// Pure module: no DOM, runs in a worker, in the page and in Node tests.

export function rng(seed) {                                   // mulberry32: small, fast, repeatable
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Points in gap units, bucketed so a neighbour search looks at 8 buckets. */
class Buckets {
  constructor(capacity, cell, beam) {
    this.beam = beam;                                         // the axis of the cylinder: 1 = y, 2 = z
    let bits = 12;
    while ((1 << bits) < capacity * 2 && bits < 23) bits++;
    this.mask = (1 << bits) - 1;
    this.head = new Int32Array(1 << bits).fill(-1);
    this.next = new Int32Array(capacity);
    this.inv = 1 / cell;
  }
  key(i, j, k) {                                              // cells above each other are next to each other in memory
    return ((Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) + k) & this.mask;
  }
  add(id, x, y, z) {
    const h = this.key(Math.floor(x * this.inv), Math.floor(y * this.inv), Math.floor(z * this.inv));
    this.next[id] = this.head[h];
    this.head[h] = id;
  }
  /** Is any point of P inside the cylinder of radius r and height +-r? The cell must be at least 2 r. */
  near(P, x, y, z, r) {
    const gx = x * this.inv - 0.5, gy = y * this.inv - 0.5, gz = z * this.inv - 0.5;
    const i0 = Math.floor(gx), j0 = Math.floor(gy), k0 = Math.floor(gz);
    const { head, next } = this, r2 = r * r, stand = this.beam === 1;
    for (let c = 0; c < 8; c++) {
      let id = head[this.key(i0 + (c & 1), j0 + ((c >> 1) & 1), k0 + (c >> 2))];
      while (id >= 0) {
        const o = id * 3, dx = P[o] - x, dy = P[o + 1] - y, dz = P[o + 2] - z;
        if (stand ? dx * dx + dz * dz < r2 && dy < r && dy > -r : dx * dx + dy * dy < r2 && dz < r && dz > -r) return true;
        id = next[id];
      }
    }
    return false;
  }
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
  const walls = (put) => {
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
      const ax = (V[a] - x0) / cell - 0.5, ay = (V[a + 1] - y0) / cell - 0.5, bx = (V[b] - x0) / cell - 0.5, by = (V[b + 1] - y0) / cell - 0.5, cx = (V[c] - x0) / cell - 0.5, cy = (V[c + 1] - y0) / cell - 0.5;
      const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), j1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)));
      if (i0 > i1 || j0 > j1) continue;
      const all = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (!all) continue;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const u = ((bx - i) * (cy - j) - (by - j) * (cx - i)) / all, v = ((cx - i) * (ay - j) - (cy - j) * (ax - i)) / all, s = 1 - u - v;
        if (u >= 0 && v >= 0 && s >= 0) put(j * w + i, V[a + 2] * u + V[b + 2] * v + V[c + 2] * s, all > 0 ? 1 : -1);
      }
    }
  };
  walls((k) => { from[k + 1]++; });
  for (let k = 0; k < w * h; k++) from[k + 1] += from[k];
  const at = from.slice(0, w * h), deep = new Float32Array(from[w * h]), way = new Int8Array(from[w * h]);
  walls((k, z, s) => { deep[at[k]] = z; way[at[k]++] = s; });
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

/**
 * mesh: { position: Float32Array (mm, x right, y up, z towards the viewer), index: Uint32Array, normal: Float32Array,
 *         lum: Float32Array (0-1 per vertex), mark?: Float32Array (two per vertex, marks.js), thick?: Float32Array (mm of material behind each vertex) }
 * o: { gapXY, gapZ, beam: 'z' (crystal lies on its back) | 'y' (stands), shells, skin: mm, no dot lies deeper under the surface, layerGap (gap units, >= 1),
 *      inward: 'normal' | 'back', closed: the surface has an inside, and deeper shells must stay in it, bounds: {min:[3], max:[3]} the part of the block dots may use,
 *      plane: mm, dots lie only at whole steps of this along the beam, so the machine works in flat layers and rounds nothing, seed, onProgress }
 * -> { count, xyz, normal, lum, mark (Int8), rank, inner (1: under the surface, 0: on it), clipped } (mm; typed arrays; sorted by rank; clipped: share of tries outside the bounds)
 */
export function layDots(mesh, o) {
  const { position: V, index: T, normal: N, lum: L, mark: K, thick } = mesh;
  const beamY = o.beam === 'y';
  const sx = 1 / o.gapXY, sy = 1 / (beamY ? o.gapZ : o.gapXY), sz = 1 / (beamY ? o.gapXY : o.gapZ);
  const plane = o.plane || 0, along = beamY ? 1 : 2, layers = Math.max(1, o.shells | 0), most = o.skin || Infinity, layerGap = Math.max(1, o.layerGap || 1.1);
  const triangles = T.length / 3, inside = o.closed && layers > 1 ? insideOf(mesh, 0.6 * Math.min(o.gapXY, o.gapZ)) : null;
  const drift = layers > 1 ? drifts(V, 4 * o.gapXY) : null;
  const cdf = new Float64Array(triangles);                    // running area in gap units
  let area = 0;
  for (let t = 0; t < triangles; t++) {
    const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
    const ux = (V[b] - V[a]) * sx, uy = (V[b + 1] - V[a + 1]) * sy, uz = (V[b + 2] - V[a + 2]) * sz;
    const vx = (V[c] - V[a]) * sx, vy = (V[c + 1] - V[a + 1]) * sy, vz = (V[c + 2] - V[a + 2]) * sz;
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    cdf[t] = area;
  }
  const empty = { count: 0, xyz: new Float32Array(0), normal: new Float32Array(0), lum: new Float32Array(0), rank: new Float32Array(0), inner: new Uint8Array(0), clipped: 0 };
  if (!(area > 0)) return empty;

  const total = area * layers;                                // the most a set at distance 1 can hold is ~0.75 a unit area
  const cap = Math.ceil(total * 1.0) + 64;
  let P = new Float32Array(cap * 3), Nn = new Float32Array(cap * 3), Lm = new Float32Array(cap), Km = K && new Int8Array(cap * 2), In = new Uint8Array(cap), n = 0;
  const rand = rng(o.seed || 1);
  const lo = o.bounds ? o.bounds.min.map((v) => v - 1e-4) : [-Infinity, -Infinity, -Infinity], hi = o.bounds ? o.bounds.max.map((v) => v + 1e-4) : [Infinity, Infinity, Infinity];
  const radii = [8, 5.657, 4, 2.828, 2, 1.414, 1];
  const rounds = radii.map((r) => (r === 1 ? 5 : 3));         // looks at every spot per pass
  const work = radii.map((r, p) => (total / (r * r)) * rounds[p]), allWork = work.reduce((a, b) => a + b, 0);
  const passEnd = [];
  let done = 0, outside = 0, tried = 0;

  // Each round walks the surface in mesh order, about one try per free spot (neighbours in memory are neighbours in
  // space, which is what makes this fast); the random order the ranks need is made afterwards, inside each pass.
  for (let p = 0; p < radii.length; p++) {
    const r = radii[p] * 1.0005;                          // a hair over 1: safe after rounding to 32-bit floats
    const grid = new Buckets(cap, 2 * r, beamY ? 1 : 2);
    for (let i = 0; i < n; i++) grid.add(i, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    const step = (r * r) / layers;                            // area per try
    for (let round = 0; round < rounds[p]; round++) {
      let t = 0;
      for (let s = rand() * step; s < area && n < cap; s += step) {
        const want = Math.min(area, s + (rand() - 0.5) * step);
        while (t < triangles - 1 && cdf[t] < want) t++;
        while (t > 0 && cdf[t - 1] > want) t--;
        let u = rand(), v = rand();
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const w = 1 - u - v, ia = T[t * 3], ib = T[t * 3 + 1], ic = T[t * 3 + 2], a = ia * 3, b = ib * 3, c = ic * 3;
        let nx = N[a] * w + N[b] * u + N[c] * v, ny = N[a + 1] * w + N[b + 1] * u + N[c + 1] * v, nz = N[a + 2] * w + N[b + 2] * u + N[c + 2] * v;
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (!(nl > 1e-6)) continue;                           // a broken spot in the mesh: no direction, no dot
        nx /= nl; ny /= nl; nz /= nl;
        let x = V[a] * w + V[b] * u + V[c] * v, y = V[a + 1] * w + V[b + 1] * u + V[c + 1] * v, z = V[a + 2] * w + V[b + 2] * u + V[c + 2] * v;
        let k = layers > 1 ? Math.floor(rand() * layers) : 0;
        if (k) {                                              // deeper shells: each a safe gap behind the one before
          k += drift[ia] * w + drift[ib] * u + drift[ic] * v;
          if (o.inward === 'back') z -= (k * layerGap) / sz;
          else {
            const mx = nx / sx, my = ny / sy, mz = nz / sz, d = (k * layerGap) / Math.sqrt(mx * mx + my * my + mz * mz);   // straight in, in gap units
            const ox = (mx * d) / sx, oy = (my * d) / sy, oz = (mz * d) / sz;
            const room = thick ? Math.min(most, 0.5 * (thick[ia] * w + thick[ib] * u + thick[ic] * v)) : most;      // thin parts (ears, fingers) take fewer shells
            if (ox * ox + oy * oy + oz * oz > room * room) continue;
            x -= ox; y -= oy; z -= oz;
            if (inside && !inside(x, y, z)) continue;         // in a sharp fold "straight in" can lead out of the body
          }
        }
        tried++;
        if (plane) {                                          // to the nearest layer of the machine, but not across the bounds
          const v = beamY ? y : z;
          let at = Math.round(v / plane) * plane;
          if (at > hi[along] && v <= hi[along]) at -= plane; else if (at < lo[along] && v >= lo[along]) at += plane;
          if (beamY) y = at; else z = at;
        }
        if (!(x >= lo[0] && y >= lo[1] && z >= lo[2] && x <= hi[0] && y <= hi[1] && z <= hi[2])) { outside++; continue; }
        const X = x * sx, Y = y * sy, Z = z * sz;
        if (grid.near(P, X, Y, Z, r)) continue;
        const i3 = n * 3;
        P[i3] = X; P[i3 + 1] = Y; P[i3 + 2] = Z;
        Nn[i3] = nx; Nn[i3 + 1] = ny; Nn[i3 + 2] = nz;
        Lm[n] = L[ia] * w + L[ib] * u + L[ic] * v;
        In[n] = k > 0 ? 1 : 0;
        if (K) for (const c of [0, 1]) Km[n * 2 + c] = Math.round(127 * (K[ia * 2 + c] * w + K[ib * 2 + c] * u + K[ic * 2 + c] * v));
        grid.add(n, X, Y, Z);
        n++;
      }
      done += work[p] / rounds[p];
      if (o.onProgress) o.onProgress(Math.min(1, done / allWork));
    }
    passEnd.push(n);
  }

  // The order: pass by pass (coarse first), shuffled inside each pass.
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  for (let p = 0, from = 0; p < passEnd.length; from = passEnd[p++]) {
    for (let i = passEnd[p] - 1; i > from; i--) {
      const j = from + Math.floor(rand() * (i - from + 1)), h = order[i];
      order[i] = order[j]; order[j] = h;
    }
  }
  const xyz = new Float32Array(n * 3), normal = new Float32Array(n * 3), lum = new Float32Array(n), rank = new Float32Array(n), inner = new Uint8Array(n), mark = K && new Int8Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = order[i] * 3, b = i * 3;
    xyz[b] = P[a] / sx; xyz[b + 1] = P[a + 1] / sy; xyz[b + 2] = P[a + 2] / sz;
    normal[b] = Nn[a]; normal[b + 1] = Nn[a + 1]; normal[b + 2] = Nn[a + 2];
    lum[i] = Lm[order[i]];
    inner[i] = In[order[i]];
    if (K) { mark[i * 2] = Km[order[i] * 2]; mark[i * 2 + 1] = Km[order[i] * 2 + 1]; }
    rank[i] = (i + 0.5) / n;
  }
  return { count: n, xyz, normal, lum, mark, rank, inner, clipped: tried ? outside / tried : 0 };
}

/**
 * The independent check run on the very dots that are exported (its own search, not the engine's bookkeeping).
 * o: the *hard limits* { gapXY, gapZ, beam, block }. -> { count, tooClose: pairs inside each other's cylinder,
 * closest: the nearest pair (1 = exactly at the limit), closestMm, wall: mm to the nearest block face, broken: dots that
 * are not numbers }
 */
export function checkDots(xyz, o) {
  const n = xyz.length / 3, beamY = o.beam === 'y';
  const sx = 1 / o.gapXY, sy = 1 / (beamY ? o.gapZ : o.gapXY), sz = 1 / (beamY ? o.gapXY : o.gapZ);
  const reach = 1.5;                                          // look this far (in limits) for the nearest neighbour
  let bits = 12;
  while ((1 << bits) < n * 2 && bits < 23) bits++;
  const mask = (1 << bits) - 1, start = new Uint32Array(mask + 4), cellOf = new Uint32Array(n);
  const column = (i, j) => Math.imul(i, 92837111) ^ Math.imul(j, 689287499);
  let broken = 0, wall = Infinity;
  for (let i = 0; i < n; i++) {
    const x = xyz[i * 3], y = xyz[i * 3 + 1], z = xyz[i * 3 + 2];
    if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) broken++;
    if (o.block) wall = Math.min(wall, o.block[0] / 2 - Math.abs(x), o.block[1] / 2 - Math.abs(y), o.block[2] / 2 - Math.abs(z));
    cellOf[i] = (column(Math.floor((x * sx) / reach), Math.floor((y * sy) / reach)) + Math.floor((z * sz) / reach)) & mask;
    start[cellOf[i] + 1]++;
  }
  for (let c = 0; c <= mask; c++) start[c + 1] += start[c];
  // the dots copied cell by cell, so each search reads a few short runs of memory
  const fill = start.slice(), Q = new Float32Array(n * 3), from = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const s = fill[cellOf[i]]++;
    from[s] = i;
    Q[s * 3] = xyz[i * 3]; Q[s * 3 + 1] = xyz[i * 3 + 1]; Q[s * 3 + 2] = xyz[i * 3 + 2];
  }
  let best = Infinity, tooClose = 0, bi = -1, bj = -1;
  const runs = new Int32Array(9);
  for (let a = 0; a < n; a++) {
    const x = Q[a * 3], y = Q[a * 3 + 1], z = Q[a * 3 + 2];
    const ci = Math.floor((x * sx) / reach), cj = Math.floor((y * sy) / reach), ck = Math.floor((z * sz) / reach);
    let columns = 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const first = (column(ci + di, cj + dj) + ck - 1) & mask;
      let again = false;                                      // two columns may share a place: count each dot once
      for (let e = 0; e < columns; e++) { const d = (first - runs[e]) & mask; if (d < 3 || d > mask - 2) again = true; }
      runs[columns++] = first;
      for (let step = 0; step < 3; step++) {
        const c = (first + step) & mask;
        if (again) {                                          // rare: skip the cells an earlier column has covered
          let covered = false;
          for (let e = 0; e < columns - 1; e++) if (((c - runs[e]) & mask) < 3) covered = true;
          if (covered) continue;
        }
        for (let b = Math.max(start[c], a + 1), end = start[c + 1]; b < end; b++) {
          const dx = (Q[b * 3] - x) * sx, dy = (Q[b * 3 + 1] - y) * sy, dz = (Q[b * 3 + 2] - z) * sz;
          const across = beamY ? dx * dx + dz * dz : dx * dx + dy * dy, along = beamY ? dy * dy : dz * dz, far = across > along ? across : along;
          if (far < 1) tooClose++;                            // closer than the limit both across and along
          if (far < best) { best = far; bi = from[a]; bj = from[b]; }
        }
      }
    }
  }
  const closestMm = bi < 0 ? null : Math.hypot(xyz[bi * 3] - xyz[bj * 3], xyz[bi * 3 + 1] - xyz[bj * 3 + 1], xyz[bi * 3 + 2] - xyz[bj * 3 + 2]);
  return { count: n, closest: best === Infinity ? null : Math.sqrt(best), tooClose, closestMm, wall: o.block ? wall : null, broken };
}
