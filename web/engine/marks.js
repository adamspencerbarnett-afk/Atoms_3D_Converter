// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// What gives clothing, hair and machines their definition: two small signals for every spot of the surface, -1 to 1.
//   texture: the picture is lighter (+) or darker (-) here than just around it: cloth patterns, seams, hair, eyes
//   folds:   the surface stands out (+) or lies deeper (-) here than just around it: creases, edges, noses, panels
// Two sliders decide how much of them goes into the light (tone.js). Made once for each shape; the size does not matter.
import { normals } from './shape.js';

const AROUND = 0.018;                                         // "just around it", as a share of the subject's longest side

/** Puts `mark` (Int8: texture, folds, texture, folds, ...) on a shape: one pair for each grid spot or mesh corner. */
export function addMarks(shape) {
  const [light, high] = shape.kind === 'solid' ? ofMesh(shape) : ofGrid(shape), n = light.length, mark = new Int8Array(n * 2);
  even(light, 0.05).forEach((v, i) => { mark[i * 2] = v; });
  even(high, 0.001).forEach((v, i) => { mark[i * 2 + 1] = v; });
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
  const size = Math.max(box[2] - box[0], box[3] - box[1]) * G, r = Math.max(1, Math.round(size * AROUND * 0.8)), deep = facts?.depth ?? 0.38, n = G * G;
  const twice = (v) => sums(sums(v, G, r), G, r), here = new Float32Array(n);
  for (let i = 0; i < n; i++) here[i] = mask[i] ? 1 : 0;
  const weight = twice(here);
  return [[light, 1 / 255], [height, deep / 65535]].map(([from, by]) => {      // each spot less the average around it, inside the subject only
    const v = new Float32Array(n), out = new Float32Array(n);
    for (let i = 0; i < n; i++) if (mask[i]) v[i] = from[i] * by;
    const soft = twice(v);
    for (let i = 0; i < n; i++) if (mask[i]) out[i] = v[i] - soft[i] / weight[i];
    return out;
  });
}
/** The sum over a square of 2 r + 1 around every spot: along the rows, then down the columns, a whole row at a time. */
function sums(v, G, r) {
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
  const step = (v) => {                                       // every corner takes the average of its neighbours
    const out = new Float32Array(n * 4);
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t] * 4, b = T[t + 1] * 4, c = T[t + 2] * 4;
      for (let k = 0; k < 4; k++) { const A = v[a + k], B = v[b + k], C = v[c + k]; out[a + k] += B + C; out[b + k] += A + C; out[c + k] += A + B; }
    }
    for (let i = 0; i < n; i++) if (count[i]) for (let k = 0; k < 4; k++) out[i * 4 + k] /= count[i]; else for (let k = 0; k < 4; k++) out[i * 4 + k] = v[i * 4 + k];
    return out;
  };
  // Repeated averaging spreads slowly (four times the steps for twice the reach). Chebyshev steps with falling weights reach as far as the
  // number of steps, and give the same kind of soft average.
  const steps = Math.min(40, Math.max(3, Math.round((1.6 * AROUND) / (edges / (T.length / 3) || 1))));
  let before = x, now = step(x), all = 1;
  const soft = x.slice();
  for (let j = 1; j <= steps; j++) {
    const w = 2 * (1 - j / (steps + 1));
    for (let i = 0; i < soft.length; i++) soft[i] += w * now[i];
    all += w;
    const next = step(now);
    for (let i = 0; i < next.length; i++) next[i] = 2 * next[i] - before[i];
    before = now; now = next;
  }
  const own = new Float32Array(n), high = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    const d = [0, 1, 2, 3].map((k) => x[i * 4 + k] - soft[i * 4 + k] / all);
    own[i] = d[3];
    high[i] = d[0] * N[i * 3] + d[1] * N[i * 3 + 1] + d[2] * N[i * 3 + 2];
    mean += high[i] / n;
  }
  return [own, high.map((v) => v - mean)];                    // a body is round everywhere: only what is rounder than usual counts
}
