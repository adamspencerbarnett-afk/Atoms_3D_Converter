// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// A shape from the server -> a surface in millimetres. Two kinds: `relief` (height, mask and light grids, seen from the
// front) and `solid` (a mesh, all round). Both come out as the same thing: position, index, normal, lum, mark (marks.js).
// Axes everywhere in the app: x right, y up, z towards the viewer; the origin is the middle of the block.

/** The binary the server sends: "ATOM", header length, JSON header, then the arrays the header lists. */
export function parseShape(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x41544f4d) throw new Error('This is not a shape file.');
  const n = view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n)));
  const kinds = { f32: Float32Array, u32: Uint32Array, u16: Uint16Array, u8: Uint8Array };
  const shape = { ...head };
  delete shape.arrays;
  for (const [name, type, offset, length] of head.arrays) shape[name] = new kinds[type](buffer, offset, length);
  return shape;
}

/** Fetch a shape file, packed (gzip) or not. */
export async function loadShape(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('The example could not be loaded.');
  const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2);
  return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b;
}

/**
 * The shape at a real size. o: { size: longest side across (mm), depth (mm, relief only), gap: dot gap across (mm),
 * width: left to right, 1 = as pictured; deep: front to back of a solid, 1 = as built }
 */
export function placeShape(shape, o) {
  return shape.kind === 'solid' ? placeSolid(shape, o) : placeRelief(shape, o);
}

/** Width, height and depth in mm at a given size, without building the surface. */
export function shapeSize(shape, o) {
  if (shape.kind === 'solid') {
    const k = o.size / Math.max(shape.extent[0], shape.extent[1]);
    return [shape.extent[0] * k * (o.width ?? 1), shape.extent[1] * k, shape.extent[2] * k * (o.deep ?? 1)];
  }
  const [x0, y0, x1, y1] = shape.box, k = o.size / Math.max(x1 - x0, y1 - y0);
  return [(x1 - x0) * k * (o.width ?? 1), (y1 - y0) * k, o.depth];
}

/** [cosine, sine] of a turn in degrees; exact for the quarters. */
export function turner(turn = 0) { const a = (turn * Math.PI) / 180; return turn % 90 ? [Math.cos(a), Math.sin(a)] : [Math.round(Math.cos(a)), Math.round(Math.sin(a))]; }
/** Turns a placed surface round the upright axis. */
export function turned(mesh, turn) {
  if (!turn) return mesh;
  const [c, s] = turner(turn), spin = (from) => { const out = new Float32Array(from.length); for (let i = 0; i < out.length; i += 3) { out[i] = from[i] * c + from[i + 2] * s; out[i + 1] = from[i + 1]; out[i + 2] = from[i + 2] * c - from[i] * s; } return out; };
  return { ...mesh, position: spin(mesh.position), normal: spin(mesh.normal), turned: true };
}
/** The outline seen from above, in the shape's own units, as corners [x, z, ...]: what is needed to know its room at any size and turn (scene.js). */
export function footprint(shape) {
  let P;                                                      // the outermost spots of each column are enough
  if (shape.kind === 'solid') P = shape.position;
  else {
    const G = shape.grid, [x0, y0, x1, y1] = shape.box, long = Math.max(x1 - x0, y1 - y0), mid = (x0 + x1) / 2, out = [];
    for (let i = 0; i < G; i++) {
      let lo = Infinity, hi = -Infinity;
      for (let k = i; k < G * G; k += G) if (shape.mask[k]) { const v = shape.height[k]; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (hi >= lo) for (const v of [lo, hi]) out.push(((i + 0.5) / G - mid) / long, 0, v / 65535 - 0.5);
    }
    P = out;
  }
  const corners = [];
  for (let k = 0; k < 72; k++) {
    const a = (k * Math.PI) / 36, c = Math.cos(a), s = Math.sin(a);
    let best = -Infinity, at = 0;
    for (let i = 0; i < P.length; i += 3) { const v = P[i] * c + P[i + 2] * s; if (v > best) { best = v; at = i; } }
    corners.push(P[at], P[at + 2]);
  }
  return Float32Array.from(corners);
}

function placeRelief(shape, { size, depth, width = 1, gap = 0.1 }) {
  const G = shape.grid, [x0, y0, x1, y1] = shape.box;
  const px = size / (Math.max(x1 - x0, y1 - y0) * G);         // mm per grid step
  const step = Math.max(1, Math.min(8, Math.floor((0.7 * gap) / px)));   // no finer than the dots can show
  const i0 = Math.max(0, Math.floor(x0 * G) - 1), j0 = Math.max(0, Math.floor(y0 * G) - 1);
  const W = Math.floor((Math.min(G - 1, Math.ceil(x1 * G)) - i0) / step) + 1, H = Math.floor((Math.min(G - 1, Math.ceil(y1 * G)) - j0) / step) + 1;
  const cx = ((x0 + x1) / 2) * G - 0.5, cy = ((y0 + y1) / 2) * G - 0.5;
  const id = new Int32Array(W * H).fill(-1), P = new Float32Array(W * H * 3), L = new Float32Array(W * H), M = shape.mark, marks = M && new Float32Array(W * H * 3);
  let n = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const gi = i0 + i * step, gj = j0 + j * step;
    if (!shape.mask[gj * G + gi]) continue;
    let h = 0, l = 0, c = 0, m0 = 0, m1 = 0, m2 = 0;                  // the average of the step's cell, inside the mask
    for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) {
      const g = Math.min(G - 1, gj + b) * G + Math.min(G - 1, gi + a);
      if (shape.mask[g]) { h += shape.height[g]; l += shape.light[g]; c++; if (M) { m0 += M[g * 3]; m1 += M[g * 3 + 1]; m2 += M[g * 3 + 2]; } }
    }
    id[j * W + i] = n;
    P[n * 3] = (gi - cx) * px * width; P[n * 3 + 1] = (cy - gj) * px; P[n * 3 + 2] = (h / c / 65535 - 0.5) * depth;
    if (M) { marks[n * 3] = m0 / c / 127; marks[n * 3 + 1] = m1 / c / 127; marks[n * 3 + 2] = m2 / c / 127; }
    L[n++] = l / c / 255;
  }
  // Where one part stands in front of another the grid would stretch a wall between them: leave those triangles out.
  const cliff = Math.max(5 * px * step, 0.02 * depth), T = new Uint32Array(W * H * 6);
  let t = 0;
  for (let j = 0; j < H - 1; j++) for (let k = j * W, end = k + W - 1; k < end; k++) {
    const a = id[k], b = id[k + 1], c = id[k + W], d = id[k + W + 1];
    if (b < 0 || c < 0) continue;                             // both triangles of the square need them
    const zb = P[b * 3 + 2], zc = P[c * 3 + 2], lo = zb < zc ? zb : zc, hi = zb < zc ? zc : zb;
    if (a >= 0) { const z = P[a * 3 + 2]; if ((z > hi ? z : hi) - (z < lo ? z : lo) <= cliff) { T[t++] = a; T[t++] = c; T[t++] = b; } }
    if (d >= 0) { const z = P[d * 3 + 2]; if ((z > hi ? z : hi) - (z < lo ? z : lo) <= cliff) { T[t++] = b; T[t++] = c; T[t++] = d; } }
  }
  const position = P.slice(0, n * 3), index = T.slice(0, t);
  return { position, index, normal: normals(position, index), lum: L.slice(0, n), mark: marks && marks.slice(0, n * 3), extent: shapeSize(shape, { size, depth, width }) };
}

function placeSolid(shape, { size, width = 1, deep = 1 }) {
  const k = size / Math.max(shape.extent[0], shape.extent[1]), by = [k * width, k, k * deep], thin = k * Math.min(1, width, deep);
  const position = new Float32Array(shape.position), [kx, ky, kz] = by;
  for (let i = 0; i < position.length; i += 3) { position[i] *= kx; position[i + 1] *= ky; position[i + 2] *= kz; }
  const thick = shape.thick && part(shape.thick, 65535, thin);   // stored as a share of the longest side
  return { position, index: shape.index, normal: normals(position, shape.index), lum: part(shape.light, 255), thick, mark: shape.mark && part(shape.mark, 127), extent: shapeSize(shape, { size, width, deep }) };
}
/** Whole numbers stored as shares of `all` -> the shares, times `k`. */
function part(from, all, k = 1) {
  const out = new Float32Array(from.length);
  for (let i = 0; i < out.length; i++) out[i] = (from[i] / all) * k;
  return out;
}

export function normals(P, T) {
  const N = new Float32Array(P.length);
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
  }
  for (let i = 0; i < N.length; i += 3) {
    const x = N[i], y = N[i + 1], z = N[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1;
    N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l;
  }
  return N;
}
