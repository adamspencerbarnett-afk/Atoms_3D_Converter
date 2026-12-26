// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// What gives clothing, hair and machines their definition: three small signals for every spot of the surface, -1 to 1.
//   texture: the picture is lighter (+) or darker (-) here than just around it: cloth patterns, seams, hair, eyes
//   folds:   the surface stands out (+) or lies deeper (-) here than just around it: creases, edges, noses, panels
//   fine:    the picture is lighter or darker here than right beside it: single hairs, lashes, stitches, the rim of an eye
// Sliders decide how much of them goes into the light (tone.js). Made once for each shape; the size does not matter.
import { normals } from './shape.js';

const AROUND = 0.018, BESIDE = 0.002;                         // "just around it" and "right beside it", as shares of the subject's longest side

/** Puts `mark` (Int8: texture, folds, fine, texture, folds, fine, ...) on a shape: three for each grid spot or mesh corner. */
export function addMarks(shape) {
  const found = shape.kind === 'solid' ? ofMesh(shape) : ofGrid(shape), mark = new Int8Array(found[0].length * 3);
  [0.05, 0.001, 0.04].forEach((least, k) => even(found[k], least).forEach((v, i) => { mark[i * 3 + k] = v; }));
  shape.mark = mark;
  return shape;
}

/** The same strength for every picture: the usual difference becomes about a third; `least` keeps noise from being blown up. */
function even(x, least) {
  let sum = 0, n = 0;
  for (let i = 0; i < x.length; i++) if (x[i]) { sum += Math.abs(x[i]); n++; }
  const unit = Math.max(least, (3 * sum) / Math.max(1, n)), out = new Int8Array(x.length);
  for (let i = 0; i < x.length; i++) if (x[i]) out[i] = Math.round(127 * Math.tanh(x[i] / unit));
  return out;
}

function ofGrid({ grid: G, box, mask, light, height, facts }) {
  const size = Math.max(box[2] - box[0], box[3] - box[1]) * G, reach = (share) => Math.max(1, Math.round(size * share)), deep = facts?.depth ?? 0.38, n = G * G, here = new Float32Array(n);
  for (let i = 0; i < n; i++) here[i] = mask[i] ? 1 : 0;
  return [[light, 1 / 255, reach(AROUND * 0.8)], [height, deep / 65535, reach(AROUND * 0.8)], [light, 1 / 255, reach(BESIDE)]].map(([from, by, r]) => {      // each spot less the average around it, inside the subject only
    const v = new Float32Array(n), out = new Float32Array(n), twice = (x) => sums(sums(x, G, r), G, r);
    for (let i = 0; i < n; i++) if (mask[i]) v[i] = from[i] * by;
    const soft = twice(v), weight = twice(here);
    for (let i = 0; i < n; i++) if (mask[i]) out[i] = v[i] - soft[i] / weight[i];
    return out;
  });
}
/** The sum over a square of 2 r + 1 around every spot: along the rows, then down the columns, a whole row at a time. */
export function sums(v, G, r) {
  const row = new Float32Array(G * G), out = new Float32Array(G * G), run = new Float64Array(G);
  for (let j = 0; j < G; j++) {
    const at = j * G;
    let sum = 0;
    for (let i = 0; i < Math.min(G, r); i++) sum += v[at + i];
    for (let i = 0; i < G; i++) {
      if (i + r < G) sum += v[at + i + r];
      if (i > r) sum -= v[at + i - r - 1];
      row[at + i] = sum;
    }
  }
  const add = (j, s) => { for (let i = 0, at = j * G; i < G; i++) run[i] += s * row[at + i]; };
  for (let j = 0; j < Math.min(G, r); j++) add(j, 1);
  for (let j = 0; j < G; j++) {
    if (j + r < G) add(j + r, 1);
    if (j > r) add(j - r - 1, -1);
    for (let i = 0, at = j * G; i < G; i++) out[at + i] = run[i];
  }
  return out;
}

function ofMesh({ position: P, index: T, light }) {
  const n = light.length, N = normals(P, T), count = new Float32Array(n), x = new Float32Array(n * 4);
  let edges = 0;
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3;
    edges += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
    for (let k = 0; k < 3; k++) count[T[t + k]] += 2;
  }
  for (let i = 0; i < n; i++) { x[i * 4] = P[i * 3]; x[i * 4 + 1] = P[i * 3 + 1]; x[i * 4 + 2] = P[i * 3 + 2]; x[i * 4 + 3] = light[i] / 255; }
  const step = (v, out) => {                                  // every corner takes the average of its neighbours
    out.fill(0);
    for (let t = 0; t < T.length; t += 3) {                   // written out for all four numbers: this loop runs up to 40 times
      const a = T[t] * 4, b = T[t + 1] * 4, c = T[t + 2] * 4;
      const a0 = v[a], a1 = v[a + 1], a2 = v[a + 2], a3 = v[a + 3], b0 = v[b], b1 = v[b + 1], b2 = v[b + 2], b3 = v[b + 3], c0 = v[c], c1 = v[c + 1], c2 = v[c + 2], c3 = v[c + 3];
      out[a] += b0 + c0; out[a + 1] += b1 + c1; out[a + 2] += b2 + c2; out[a + 3] += b3 + c3;
      out[b] += a0 + c0; out[b + 1] += a1 + c1; out[b + 2] += a2 + c2; out[b + 3] += a3 + c3;
      out[c] += a0 + b0; out[c + 1] += a1 + b1; out[c + 2] += a2 + b2; out[c + 3] += a3 + b3;
    }
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const d = count[i];
      if (d) { out[j] /= d; out[j + 1] /= d; out[j + 2] /= d; out[j + 3] /= d; } else { out[j] = v[j]; out[j + 1] = v[j + 1]; out[j + 2] = v[j + 2]; out[j + 3] = v[j + 3]; }
    }
    return out;
  };
  // Repeated averaging spreads slowly (four times the steps for twice the reach). Chebyshev steps with falling weights reach as far as the
  // number of steps, and give the same kind of soft average.
  const steps = Math.min(40, Math.max(3, Math.round((1.6 * AROUND) / (edges / (T.length / 3) || 1))));
  let before = x.slice(), now = step(x, new Float32Array(n * 4)), spare = new Float32Array(n * 4), all = 1;
  const soft = x.slice(), fine = Float32Array.from(light, (_, i) => x[i * 4 + 3] - now[i * 4 + 3]);
  for (let j = 1; j <= steps; j++) {
    const w = 2 * (1 - j / (steps + 1));
    for (let i = 0; i < soft.length; i++) soft[i] += w * now[i];
    all += w;
    const next = step(now, spare);
    for (let i = 0; i < next.length; i++) next[i] = 2 * next[i] - before[i];
    spare = before; before = now; now = next;
  }
  const own = new Float32Array(n), high = new Float32Array(n);
  let mean = 0;
  for (let i = 0, j = 0, k = 0; i < n; i++, j += 4, k += 3) {
    own[i] = x[j + 3] - soft[j + 3] / all;
    high[i] = (x[j] - soft[j] / all) * N[k] + (x[j + 1] - soft[j + 1] / all) * N[k + 1] + (x[j + 2] - soft[j + 2] / all) * N[k + 2];
    mean += high[i] / n;
  }
  return [own, high.map((v) => v - mean), fine];                  // a body is round everywhere: only what is rounder than usual counts
}
