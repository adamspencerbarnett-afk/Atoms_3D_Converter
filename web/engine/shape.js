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

function placeRelief(shape, { size, depth, width = 1, gap = 0.1 }) {
  const G = shape.grid, [x0, y0, x1, y1] = shape.box;
  const px = size / (Math.max(x1 - x0, y1 - y0) * G);         // mm per grid step
  const step = Math.max(1, Math.min(8, Math.floor((0.7 * gap) / px)));   // no finer than the dots can show
  const i0 = Math.max(0, Math.floor(x0 * G) - 1), j0 = Math.max(0, Math.floor(y0 * G) - 1);
  const W = Math.floor((Math.min(G - 1, Math.ceil(x1 * G)) - i0) / step) + 1, H = Math.floor((Math.min(G - 1, Math.ceil(y1 * G)) - j0) / step) + 1;
  const cx = ((x0 + x1) / 2) * G - 0.5, cy = ((y0 + y1) / 2) * G - 0.5;
  const id = new Int32Array(W * H).fill(-1), P = new Float32Array(W * H * 3), L = new Float32Array(W * H), M = shape.mark, marks = M && new Float32Array(W * H * 2);
  let n = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const gi = i0 + i * step, gj = j0 + j * step;
    if (!shape.mask[gj * G + gi]) continue;
    let h = 0, l = 0, c = 0, m0 = 0, m1 = 0;                  // the average of the step's cell, inside the mask
    for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) {
      const g = Math.min(G - 1, gj + b) * G + Math.min(G - 1, gi + a);
      if (shape.mask[g]) { h += shape.height[g]; l += shape.light[g]; c++; if (M) { m0 += M[g * 2]; m1 += M[g * 2 + 1]; } }
    }
    id[j * W + i] = n;
    P[n * 3] = (gi - cx) * px * width; P[n * 3 + 1] = (cy - gj) * px; P[n * 3 + 2] = (h / c / 65535 - 0.5) * depth;
    if (M) { marks[n * 2] = m0 / c / 127; marks[n * 2 + 1] = m1 / c / 127; }
    L[n++] = l / c / 255;
  }
  // Where one part stands in front of another the grid would stretch a wall between them: leave those triangles out.
  const cliff = Math.max(5 * px * step, 0.02 * depth), T = new Uint32Array(W * H * 6);
  let t = 0;
  const face = (a, b, c) => {
    if (a < 0 || b < 0 || c < 0) return;
    const za = P[a * 3 + 2], zb = P[b * 3 + 2], zc = P[c * 3 + 2];
    if (Math.max(za, zb, zc) - Math.min(za, zb, zc) > cliff) return;
    T[t++] = a; T[t++] = b; T[t++] = c;
  };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = id[j * W + i], b = id[j * W + i + 1], c = id[(j + 1) * W + i], d = id[(j + 1) * W + i + 1];
    face(a, c, b); face(b, c, d);
  }
  const position = P.slice(0, n * 3), index = T.slice(0, t);
  return { position, index, normal: normals(position, index), lum: L.slice(0, n), mark: marks && marks.slice(0, n * 2), extent: shapeSize(shape, { size, depth, width }) };
}

function placeSolid(shape, { size, width = 1, deep = 1 }) {
  const k = size / Math.max(shape.extent[0], shape.extent[1]), by = [k * width, k, k * deep], thin = k * Math.min(1, width, deep);
  const position = Float32Array.from(shape.position, (v, i) => v * by[i % 3]), lum = Float32Array.from(shape.light, (v) => v / 255);
  const thick = shape.thick && Float32Array.from(shape.thick, (v) => (v / 65535) * thin);   // stored as a share of the longest side
  return { position, index: shape.index, normal: normals(position, shape.index), lum, thick, mark: shape.mark && Float32Array.from(shape.mark, (v) => v / 127), extent: shapeSize(shape, { size, width, deep }) };
}

export function normals(P, T) {
  const N = new Float32Array(P.length);
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const v of [a, b, c]) { N[v] += x; N[v + 1] += y; N[v + 2] += z; }
  }
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.sqrt(N[i] ** 2 + N[i + 1] ** 2 + N[i + 2] ** 2) || 1;
    N[i] /= l; N[i + 1] /= l; N[i + 2] /= l;
  }
  return N;
}
