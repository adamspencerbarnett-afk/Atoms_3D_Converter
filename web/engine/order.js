// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Which dots of a photo relief come first. Its layers lie behind each other, so from the front the dots of one layer fall at random between those of the
// next, and skin and cloth look sandy. Here the dots are put in the order in which they look evenly spread from the front, however many of them show: smooth
// shades with the very same dots. Only the order changes, never a place, so it cannot make anything unsafe. Pure module.
const COARSE = 5.9, FINE = 1.03, STEP = 2 ** 0.25;            // the passes, in usual distances: from where only the darkest parts have dots to where half of all are placed. The rest keep their order
const TILE = 1.5;                                             // mm: dots worked on together are neighbours in memory, which makes this five times as fast

/** xyz: dots, the most important first; apart: mm, about how far apart they all look from the front; rand: random numbers. -> the new order, as indices. */
export function evenly(xyz, apart, rand) {
  if (xyz.length < 6) return Uint32Array.from({ length: xyz.length / 3 }, (_, i) => i);
  const n = xyz.length / 3, out = new Uint32Array(n), taken = new Uint8Array(n);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, k = 0;
  for (let i = 0; i < n * 3; i += 3) { const x = xyz[i], y = xyz[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const W = Math.floor((x1 - x0) / TILE) + 1, tiles = W * (Math.floor((y1 - y0) / TILE) + 1), from = new Uint32Array(tiles + 1), tile = new Uint32Array(n);
  for (let i = 0; i < n; i++) from[(tile[i] = Math.floor((xyz[i * 3 + 1] - y0) / TILE) * W + Math.floor((xyz[i * 3] - x0) / TILE)) + 1]++;
  for (let t = 0; t < tiles; t++) from[t + 1] += from[t];
  const to = from.slice(0, tiles), id = new Uint32Array(n), X = new Float32Array(n), Y = new Float32Array(n), turn = Uint32Array.from(from.subarray(0, tiles), (_, t) => t);
  for (let i = 0; i < n; i++) { const e = to[tile[i]]++; id[e] = i; X[e] = xyz[i * 3] - x0; Y[e] = xyz[i * 3 + 1] - y0; }
  const mix = (list, a, b) => { for (let i = b - 1; i > a; i--) { const j = a + Math.floor(rand() * (i - a + 1)), v = list[i]; list[i] = list[j]; list[j] = v; } };
  mix(turn, 0, tiles);                                        // tiles in any order: no edge of a tile shows
  const PX = new Float32Array(n), PY = new Float32Array(n);   // the places of the dots that have their turn
  for (let r = COARSE * apart; r >= FINE * apart; r /= STEP) {
    // cells so small that each holds one dot at most: 21 of them to look at
    const inv = Math.SQRT2 / r, w = Math.floor((x1 - x0) * inv) + 5, h = Math.floor((y1 - y0) * inv) + 5, grid = new Int32Array(w * h), r2 = r * r, first = k;
    const near = []; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (Math.abs(a) + Math.abs(b) < 4) near.push(b * w + a);
    near.sort((a, b) => Math.abs(a % w) + Math.abs(a) - Math.abs(b % w) - Math.abs(b));
    for (let q = 0; q < k; q++) grid[(Math.floor(PY[q] * inv) + 2) * w + Math.floor(PX[q] * inv) + 2] = q + 1;
    for (let c = 0; c < tiles; c++) {
      const t = turn[c];
      let keep = from[t];
      for (let e = from[t], end = to[t]; e < end; e++) {
        const x = X[e], y = Y[e], g = (Math.floor(y * inv) + 2) * w + Math.floor(x * inv) + 2;
        let free = grid[g] === 0;
        for (let v = 0; free && v < near.length; v++) { const q = grid[g + near[v]]; if (q) { const dx = PX[q - 1] - x, dy = PY[q - 1] - y; free = dx * dx + dy * dy >= r2; } }
        if (free) { PX[k] = x; PY[k] = y; out[k] = id[e]; taken[id[e]] = 1; grid[g] = ++k; } else { X[keep] = x; Y[keep] = y; id[keep++] = id[e]; }
      }
      to[t] = keep;
    }
    // any order inside a pass, so that a part of it is spread over the whole surface too
    for (let i = k - 1; i > first; i--) { const j = first + Math.floor(rand() * (i - first + 1)), a = out[i], x = PX[i], y = PY[i]; out[i] = out[j]; out[j] = a; PX[i] = PX[j]; PX[j] = x; PY[i] = PY[j]; PY[j] = y; }
  }
  for (let i = 0; i < n; i++) if (!taken[i]) out[k++] = i;
  return out;
}
