// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Building on a figure: new parts (bars, balls, rings, plates), and pieces of it copied, mirrored, bent or cut off. Each step makes a new shape, which is then laid like any other: nothing
// here places a dot. Pure module.
//
// A built shape keeps what it is made of in `made`: { figure, extra }. Every part is a closed mesh in units: x to the right, y up, z towards the viewer, 0 in the middle of the first figure,
// 960 units for the longer of its width and height. Outside this file places are [x, y, z] with x + 500 and 500 - y, so that x and y are the numbers of the sheet (detail.js). They stay the same
// whatever is added: `sheet` of the shape says where the sheet lies on its new grid.
// A relief has no mesh: its parts are pressed into its height grid, which grows if they reach beyond it. Their z is kept as a share of its depth, so that the Depth slider goes for them too.
const ACROSS = 960, MIDDLE = 500, THICK = 1000;               // THICK: units that 65535 stands for in a file
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], size = (a) => Math.hypot(...a), unit = (a) => { const l = size(a) || 1; return a.map((v) => v / l); };
const need = (ok, say) => { if (!ok) throw new Error(say); };
const num = (v, a, b, name) => { need(typeof v === 'number' && Number.isFinite(v), `${name} must be a number.`); return clamp(v, a, b); };
const one = (v, name, start, a, b) => (v === undefined || v === null ? start : Array.isArray(v) ? (need(v.length > 0 && v.length <= 200, `${name}: 1 to 200 numbers.`), v.map((e) => num(e, a, b, name))) : num(v, a, b, name));
const spot = (p, name) => { need(Array.isArray(p) && p.length === 3, `${name} must be [x, y, z].`); return [num(p[0], -2000, 3000, name) - MIDDLE, MIDDLE - num(p[1], -2000, 3000, name), num(p[2], -2500, 2500, name)]; };
const spots = (list, least, name) => { need(Array.isArray(list) && list.length >= least && list.length <= 200, `${name}: ${least} to 200 points [x, y, z].`); return list.map((p) => spot(p, name)); };
const axis = (abs) => (Math.abs(abs[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
const mesh = (P, T, L, H) => ({ position: Float32Array.from(P), index: Uint32Array.from(T), light: Float32Array.from(L), thick: Float32Array.from(H) });

// ------------------------------------------------------------------------------------------------ new parts
/** Points along a smooth curve through `points` (straight between them if sharp), about `step` apart. at: how far along each lies, in points */
function way(points, step, sharp, loop) {
  const n = points.length, out = [], at = [], p = (i) => points[loop ? (i + n) % n : clamp(i, 0, n - 1)];
  for (let i = 0; i < (loop ? n : n - 1); i++) {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)], m = clamp(Math.ceil(size(sub(c, b)) / step), 1, 400);
    for (let k = 0; k < m; k++) {
      const t = k / m;
      at.push(i + t);
      out.push(b.map((_, e) => (sharp ? b[e] + (c[e] - b[e]) * t : 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3))));
    }
  }
  if (!loop) { out.push(points[n - 1]); at.push(n - 1); }
  return { out, at };
}
/** A bar along a way, round at its ends: tentacles, whiskers, antennas, horns, cones, vases. */
function bar(points, { radius, light, sharp, loop, sides, flat }) {
  const R = [radius].flat(), Ls = [light].flat(), big = Math.max(...R), { out: C, at } = way(points, clamp(big * 0.4, 1.5, 6), sharp, loop), n = C.length, S = sides ?? clamp(Math.ceil((2 * Math.PI * big) / 2.5), 8, 90);
  const along = (list, t) => { const s = (t / (loop ? points.length : points.length - 1)) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(s)); return list.length < 2 ? list[0] : list[i] + (list[i + 1] - list[i]) * (s - i); };
  const P = [], T = [], L = [], H = [], rings = [], tan = C.map((_, i) => unit(sub(C[loop ? (i + 1) % n : Math.min(n - 1, i + 1)], C[loop ? (i + n - 1) % n : Math.max(0, i - 1)])));
  let u = unit(cross(tan[0], axis(tan[0])));
  const ring = (c, t, r, l) => {
    const v = cross(t, u);
    rings.push(L.length);
    for (let k = 0; k < S; k++) { const a = ((k + (sides ? 0.5 : 0)) * 2 * Math.PI) / S; P.push(...plus(plus(c, u, Math.cos(a) * r), v, Math.sin(a) * r * flat)); L.push(l); H.push(2 * r * flat); }
  };
  const end = (c, t, r, l, way) => { for (const a of way < 0 ? [80, 60, 40, 20] : [20, 40, 60, 80]) ring(plus(c, t, way * r * Math.sin((a * Math.PI) / 180)), t, r * Math.cos((a * Math.PI) / 180), l); };
  for (let i = 0; i < n; i++) {
    const r = Math.max(0.6, along(R, at[i])), l = along(Ls, at[i]), round = !loop && !sides;
    u = unit(plus(u, tan[i], -dot(u, tan[i])));
    if (round && !i) end(C[i], tan[i], r, l, -1);
    ring(C[i], tan[i], r, l);
    if (round && i === n - 1) end(C[i], tan[i], r, l, 1);
  }
  const join = (a, b, turn = 0) => { for (let k = 0; k < S; k++) { const p = a + k, q = a + ((k + 1) % S), r = b + ((k + turn) % S), s = b + ((k + 1 + turn) % S); T.push(p, q, s, p, s, r); } };
  for (let i = 1; i < rings.length; i++) join(rings[i - 1], rings[i]);
  const last = rings.at(-1), corner = (e) => P.slice(e * 3, e * 3 + 3);
  if (loop) {                                                 // the last ring meets the first one where they fit best
    let turn = 0, least = Infinity;
    for (let t = 0; t < S; t++) { const d = size(sub(corner(last), corner(t))); if (d < least) { least = d; turn = t; } }
    join(last, 0, turn);
  } else for (const r of [0, last]) {
    const m = L.length, c = [0, 0, 0];
    for (let k = 0; k < S; k++) corner(r + k).forEach((v, e) => { c[e] += v / S; });
    P.push(...c); L.push(L[r]); H.push(H[r]);
    for (let k = 0; k < S; k++) { const a = r + k, b = r + ((k + 1) % S); if (r) T.push(m, a, b); else T.push(m, b, a); }
  }
  return mesh(P, T, L, H);
}
/** Turns round x, then y, then z (degrees). y goes down outside: there a turn round z that is above 0 goes against the clock, as seen from the front. */
function turning(turn) {
  const [a, b, c] = turn.map((v) => (v * Math.PI) / 180), [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
  return ([x, y, z]) => { [y, z] = [y * ca - z * sa, y * sa + z * ca]; [x, z] = [x * cb + z * sb, z * cb - x * sb]; return [x * cc - y * sc, x * sc + y * cc, z]; };
}
function globe(c, r, go, light) {
  const n = clamp(Math.ceil((Math.PI * Math.max(...r)) / 2.5), 8, 90), m = 2 * n, P = [], T = [], L = [], H = [], id = (j, i) => 1 + (j - 1) * m + (i % m);
  const put = (v) => { P.push(...plus(c, go(v))); L.push(light); H.push(2 * Math.min(...r)); };
  put([0, r[1], 0]);
  for (let j = 1; j < n; j++) for (let i = 0; i < m; i++) { const a = (j * Math.PI) / n, b = (i * 2 * Math.PI) / m; put([r[0] * Math.sin(a) * Math.cos(b), r[1] * Math.cos(a), r[2] * Math.sin(a) * Math.sin(b)]); }
  put([0, -r[1], 0]);
  for (let i = 0; i < m; i++) {
    T.push(0, id(1, i + 1), id(1, i), L.length - 1, id(n - 1, i), id(n - 1, i + 1));
    for (let j = 1; j < n - 1; j++) T.push(id(j, i), id(j, i + 1), id(j + 1, i + 1), id(j, i), id(j + 1, i + 1), id(j + 1, i));
  }
  return mesh(P, T, L, H);
}
/** Cuts a polygon into triangles, the fattest ear first. Q: its corners [x, y, ...], against the clock */
function ears(Q) {
  const left = Q.map((_, i) => i), out = [], area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  while (left.length > 3) {
    let best = -1, good = 0;
    for (let i = 0; i < left.length; i++) {
      const [a, b, c] = [left.at(i - 1), left[i], left[(i + 1) % left.length]].map((k) => Q[k]), s = area(a, b, c), fat = s / (far(a, b) + far(b, c) + far(a, c));
      if (fat > good && !left.some((k) => { const p = Q[k]; return p !== a && p !== b && p !== c && area(a, b, p) >= 0 && area(b, c, p) >= 0 && area(c, a, p) >= 0; })) { good = fat; best = i; }
    }
    need(best >= 0, 'The outline crosses itself, or lies all on one line.');
    out.push([left.at(best - 1), left[best], left[(best + 1) % left.length]]);
    left.splice(best, 1);
  }
  return [...out, left];
}
/** A flat or bulging piece with any outline: a shield, a wing, a fin, a leaf. */
function slab(outline, { thick, bulge, light, round }) {
  const C = way(outline, 14, !round, true).out, mid = C[0].map((_, e) => C.reduce((s, p) => s + p[e], 0) / C.length);
  let N = unit(C.reduce((s, p, i) => plus(s, cross(sub(p, mid), sub(C[(i + 1) % C.length], mid))), [0, 0, 0]));
  if (N[2] < -1e-6 || (N[2] <= 1e-6 && N[0] < 0)) { C.reverse(); N = N.map((v) => -v); }      // its front looks to the viewer
  const u = unit(cross(axis(N), N)), v = cross(N, u), M = C.map((p) => { const d = sub(p, mid); return [dot(d, u), dot(d, v), dot(d, N)]; }), Q = M.slice();
  let tri = ears(Q);
  const wide = ([a, b, c]) => Math.max(size(sub(M[a], M[b])), size(sub(M[b], M[c])), size(sub(M[c], M[a])));
  for (let n = 0; n < 6 && tri.length < 40000 && tri.some((t) => wide(t) > 8); n++) {
    const made = new Map(), half = (a, b) => { const k = Math.min(a, b) * 1e7 + Math.max(a, b); if (!made.has(k)) { made.set(k, M.length); M.push(M[a].map((x, e) => (x + M[b][e]) / 2)); } return made.get(k); };
    tri = tri.flatMap(([a, b, c]) => { const p = half(a, b), q = half(b, c), r = half(c, a); return [[a, p, r], [p, b, q], [r, q, c], [p, q, r]]; });
  }
  const edge = M.map((p) => { let d = Infinity; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], x = b[0] - a[0], y = b[1] - a[1], t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1); d = Math.min(d, Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t)); } return d; });
  const most = edge.reduce((a, b) => Math.max(a, b), 1e-6), m = M.length, P = [], T = [], rim = new Map();
  for (const s of [1, -1]) M.forEach((p, i) => { const high = p[2] + bulge * (1 - (1 - edge[i] / most) ** 2) + s * (thick / 2) * Math.sqrt(1 - (1 - Math.min(1, edge[i] / (thick / 2))) ** 2); P.push(...plus(plus(plus(mid, u, p[0]), v, p[1]), N, high)); });
  for (const [a, b, c] of tri) {
    T.push(a, b, c, a + m, c + m, b + m);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) if (!rim.delete(q * 1e7 + p)) rim.set(p * 1e7 + q, [p, q]);
  }
  for (const [p, q] of rim.values()) T.push(q, p, p + m, q, p + m, q + m);
  return mesh(P, T, new Float32Array(2 * m).fill(light), new Float32Array(2 * m).fill(thick));
}
const MAKE = {
  tube: (s) => bar(s.way, { radius: one(s.radius, 'radius', 6, 0.6, 600), light: one(s.light, 'light', 0.7, 0, 1), sharp: s.sharp === true, loop: s.closed === true && s.way.length > 2, sides: s.sides ? Math.round(num(s.sides, 3, 12, 'sides')) : undefined, flat: one(s.flat, 'flat', 1, 0.1, 1) }),
  ball(s) { const r = one(s.radius, 'radius', 20, 0.6, 600); return globe(spot(s.at, 'at'), Array.isArray(r) ? (need(r.length === 3, 'radius of a ball: one number or [x, y, z].'), r) : [r, r, r], turning(turnOf(s.turn)), num(s.light ?? 0.7, 0, 1, 'light')); },
  ring(s) {
    const c = spot(s.at, 'at'), f = s.facing ? spot(s.facing, 'facing') : null, n = unit(f ? [f[0] + MIDDLE, f[1] - MIDDLE, f[2]] : [0, 0, 1]), u = unit(cross(n, axis(n))), v = cross(n, u), r = num(s.radius ?? 30, 1, 1000, 'radius');
    return bar(Array.from({ length: 24 }, (_, i) => plus(plus(c, u, r * Math.cos((i * Math.PI) / 12)), v, r * Math.sin((i * Math.PI) / 12))), { radius: num(s.bar ?? 5, 0.6, 300, 'bar'), light: num(s.light ?? 0.7, 0, 1, 'light'), loop: true, flat: 1 });
  },
  plate: (s) => slab(spots(s.outline, 3, 'outline'), { thick: num(s.thick ?? 8, 2, 300, 'thick'), bulge: num(s.bulge ?? 0, -500, 500, 'bulge'), light: num(s.light ?? 0.7, 0, 1, 'light'), round: s.round !== false }),
};
/** Degrees round x, y, z from outside, for `turning`. */
const turnOf = (t) => { if (!t) return [0, 0, 0]; need(Array.isArray(t) && t.length === 3, 'turn must be [x, y, z] in degrees.'); return t.map((v) => num(v, -360, 360, 'turn')); };

// ------------------------------------------------------------------------------------------------ pieces of the figure
/** The triangles inside a box. region: { x, y, z: [from, to], near: only the connected piece nearest to this point } */
function pick({ position: P, index: T }, region) {
  need(region && typeof region === 'object', 'Give region or part.');
  const box = ['x', 'y', 'z'].map((k) => { const r = region[k]; if (!r) return [-Infinity, Infinity]; need(Array.isArray(r) && r.length === 2 && r.every(Number.isFinite), `region.${k} must be [from, to].`); const [a, b] = [Math.min(...r), Math.max(...r)]; return k === 'x' ? [a - MIDDLE, b - MIDDLE] : k === 'y' ? [MIDDLE - b, MIDDLE - a] : [a, b]; });
  const take = new Uint8Array(T.length / 3), mid = (t, k) => (P[T[t * 3] * 3 + k] + P[T[t * 3 + 1] * 3 + k] + P[T[t * 3 + 2] * 3 + k]) / 3;
  let n = 0;
  for (let t = 0; t < take.length; t++) if ([0, 1, 2].every((k) => { const v = mid(t, k); return v >= box[k][0] && v <= box[k][1]; })) { take[t] = 1; n++; }
  need(n > 20, 'There is nothing of the figure in that box. Look from a second side to find its z.');
  need(n < take.length, 'That is the whole figure. Make the box smaller.');
  if (!region.near) return take;
  const c = spot(region.near, 'near'), up = Int32Array.from({ length: P.length / 3 }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  let best = 0, least = Infinity;
  for (let t = 0; t < take.length; t++) if (take[t]) { const a = root(T[t * 3]); up[root(T[t * 3 + 1])] = a; up[root(T[t * 3 + 2])] = a; }
  for (let t = 0; t < take.length; t++) if (take[t]) { const d = (mid(t, 0) - c[0]) ** 2 + (mid(t, 1) - c[1]) ** 2 + (mid(t, 2) - c[2]) ** 2; if (d < least) { least = d; best = T[t * 3]; } }
  best = root(best);
  for (let t = 0; t < take.length; t++) if (take[t] && root(T[t * 3]) !== best) take[t] = 0;
  return take;
}
/** The triangles marked with `want` as a closed piece: every open border gets a lid. */
function piece({ position: P, index: T, light, thick }, take, want) {
  const map = new Int32Array(light.length).fill(-1), Q = [], L = [], H = [], I = [], open = new Map(), key = (a, b) => a * 67108864 + b;
  for (let t = 0; t < take.length; t++) if (take[t] === want) {
    const v = [0, 1, 2].map((k) => { const e = T[t * 3 + k]; if (map[e] < 0) { map[e] = L.length; Q.push(P[e * 3], P[e * 3 + 1], P[e * 3 + 2]); L.push(light[e]); H.push(thick[e]); } return map[e]; });
    I.push(...v);
    for (let k = 0; k < 3; k++) {                             // an edge walked both ways is closed
      const a = v[k], b = v[(k + 1) % 3], back = open.get(key(b, a));
      if (back) { if (back.n > 1) back.n--; else open.delete(key(b, a)); } else { const same = open.get(key(a, b)); if (same) same.n++; else open.set(key(a, b), { a, b, n: 1 }); }
    }
  }
  const up = new Map(), root = (i) => { while (up.get(i) !== i) i = up.get(i); return i; }, lids = new Map();
  for (const { a, b } of open.values()) { for (const i of [a, b]) if (!up.has(i)) up.set(i, i); up.set(root(a), root(b)); }
  for (const i of up.keys()) { const r = root(i), l = lids.get(r) ?? { n: 0, p: [0, 0, 0], l: 0 }; l.n++; l.l += L[i]; for (let e = 0; e < 3; e++) l.p[e] += Q[i * 3 + e]; lids.set(r, l); }
  for (const l of lids.values()) { l.id = L.length; Q.push(...l.p.map((v) => v / l.n)); L.push(l.l / l.n); H.push(20); }
  for (const { a, b, n } of open.values()) for (let k = 0; k < n; k++) I.push(b, a, lids.get(root(a)).id);
  return mesh(Q, I, L, H);
}
/** A part mirrored, scaled, turned and moved, about a point. */
function moved(m, { move, turn, scale, mirror, about }) {
  const to = move ? (need(Array.isArray(move) && move.length === 3, 'move must be [x, y, z].'), move.map((v) => num(v, -3000, 3000, 'move'))) : [0, 0, 0], s = [one(scale, 'scale', 1, 0.05, 20)].flat(), flip = mirror === undefined || mirror === null ? null : num(mirror, -2000, 3000, 'mirror') - MIDDLE;
  need(s.length === 1 || s.length === 3, 'scale: one number or [x, y, z].');
  const k = s.length === 3 ? s : [s[0], s[0], s[0]], go = turning(turnOf(turn)), P = m.position.slice(), T = m.index.slice(), b = boxOf(m);
  const c = about ? spot(about, 'about') : [0, 1, 2].map((e) => (b.min[e] + b.max[e]) / 2);
  if (flip !== null) { if (!about) c[0] = 2 * flip - c[0]; for (let i = 0; i < T.length; i += 3) [T[i + 1], T[i + 2]] = [T[i + 2], T[i + 1]]; }
  for (let i = 0; i < P.length; i += 3) { const x = flip === null ? P[i] : 2 * flip - P[i], q = go([(x - c[0]) * k[0], (P[i + 1] - c[1]) * k[1], (P[i + 2] - c[2]) * k[2]]); P[i] = c[0] + q[0] + to[0]; P[i + 1] = c[1] + q[1] - to[1]; P[i + 2] = c[2] + q[2] + to[2]; }
  return { ...m, position: P, index: T, thick: m.thick.map((v) => v * Math.min(...k)) };
}
/** How much each corner follows a bend: 1 in the piece itself, less and less over `soft` units of surface beside it. */
function pull({ position: P, index: T }, take, soft) {
  const d = new Float32Array(P.length / 3).fill(Infinity);
  for (let t = 0; t < take.length; t++) if (take[t]) for (let k = 0; k < 3; k++) d[T[t * 3 + k]] = 0;
  for (let round = 0, more = true; more && round < 200; round++) {
    more = false;
    for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = T[t + k], b = T[t + ((k + 1) % 3)];
      if (d[a] === d[b]) continue;
      const [i, j] = d[a] < d[b] ? [a, b] : [b, a], far = d[i] + Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
      if (far < soft && far < d[j] - 1e-3) { d[j] = far; more = true; }
    }
  }
  return d.map((v) => { const t = v < soft ? 1 - v / soft : v ? 0 : 1; return t * t * (3 - 2 * t); });
}

// ------------------------------------------------------------------------------------------------ where parts are
export function boxOf({ position: P }) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  return { min, max };
}
/** A box in the numbers used outside: { x: [from, to], y, z } */
export const outer = ({ min, max }) => ({ x: [min[0] + MIDDLE, max[0] + MIDDLE], y: [MIDDLE - max[1], MIDDLE - min[1]], z: [min[2], max[2]] });
const words = (m) => Object.entries(outer(boxOf(m))).map(([k, v]) => `${k} ${v.map(Math.round).join('..')}`).join(', ');
const CELL = 12, cells = new WeakMap(), cellKey = (i, j, k) => ((i + 512) * 1024 + j + 512) * 1024 + k + 512;
/** The corners of a part by their place, to find neighbours fast. Kept, because the figure itself seldom changes. */
function cellsOf(m) {
  if (cells.has(m)) return cells.get(m);
  const map = new Map(), P = m.position;
  for (let i = 0; i < P.length; i += 3) { const k = cellKey(Math.floor(P[i] / CELL), Math.floor(P[i + 1] / CELL), Math.floor(P[i + 2] / CELL)), l = map.get(k); if (!l) map.set(k, [i]); else if (l.length < 40) l.push(i); }
  cells.set(m, map);
  return map;
}
/** How far a part is from the others, in units: exact when they are close, else roughly. */
function apart(m, others) {
  let least = Infinity;
  const { position: P } = m, near = (o, i, reach) => {
    const map = cellsOf(o), Q = o.position, [a, b, c] = [0, 1, 2].map((e) => Math.floor(P[i + e] / CELL));
    for (let x = -reach; x <= reach; x++) for (let y = -reach; y <= reach; y++) for (let z = -reach; z <= reach; z++) for (const e of map.get(cellKey(a + x, b + y, c + z)) ?? []) least = Math.min(least, Math.hypot(Q[e] - P[i], Q[e + 1] - P[i + 1], Q[e + 2] - P[i + 2]));
  };
  for (const o of others) for (let i = 0; i < P.length && least > 1; i += 3) near(o, i, 1);
  if (least < Infinity) return least;
  const step = 3 * Math.max(1, Math.floor(P.length / 180));
  for (const { position: Q } of others) { const jump = 3 * Math.max(1, Math.floor(Q.length / 30000)); for (let i = 0; i < P.length; i += step) for (let e = 0; e < Q.length; e += jump) least = Math.min(least, Math.hypot(Q[e] - P[i], Q[e + 1] - P[i + 1], Q[e + 2] - P[i + 2])); }
  return least;
}
/** The surface for the end of a bar: right in front of or behind the point, so that it stays where it was asked for; else the nearest. */
function surface(parts, p) {
  let straight = null, any = null, a = 80, b = Infinity;
  for (const { position: P } of parts) for (let i = 0; i < P.length; i += 3) {
    const x = P[i] - p[0], y = P[i + 1] - p[1], z = P[i + 2] - p[2], d = x * x + y * y + z * z;
    if (d < b) { b = d; any = [P[i], P[i + 1], P[i + 2]]; }
    if (Math.abs(x) < 2.5 && Math.abs(y) < 2.5 && Math.abs(z) < a) { a = Math.abs(z); straight = [p[0], p[1], P[i + 2]]; }
  }
  return straight ?? any;
}

// ------------------------------------------------------------------------------------------------ the tools
const named = (parts, name) => { let n = String(name ?? 'part').slice(0, 40).trim() || 'part'; for (let k = 2, first = n; parts.some((p) => p.name === n); k++) n = `${first} ${k}`; return n; };
const find = (parts, name) => { const i = parts.findIndex((p, n) => n && p.name === name); need(i > 0, `There is no added part called "${name}". ${parts.length > 1 ? `There are: ${parts.slice(1).map((p) => p.name).join(', ')}.` : 'Nothing was added yet.'}`); return i; };
const where = (m, others) => { const far = apart(m, others); return `${m.name}: ${words(m)}; ${far < 3 ? 'touches the rest' : `NOT connected, ${Math.round(far)} units from the rest`}`; };
const LEFT = 'This figure is a photo relief: one front surface without a back. Of the figure itself nothing can be copied, bent or cut; you can add parts, and change the ones you added.';
/** Each: (parts, what is asked, is it a full figure) -> { parts, names: the parts that are new or changed, say, box? }. parts[0] is the figure. Nothing is changed in place. */
const TOOLS = {
  add(parts, { shapes }) {
    need(Array.isArray(shapes) && shapes.length > 0 && shapes.length <= 60, 'shapes: a list of 1 to 60.');
    const now = [...parts], names = [], say = [];
    for (const s of shapes) {
      need(Object.hasOwn(MAKE, s?.kind), 'kind must be tube, ball, ring or plate.');
      const name = named(now, s.name ?? s.kind), given = { ...s };
      if (s.kind === 'tube') {
        const W = given.way = spots(s.points, 2, 'points'), R = [one(s.radius, 'radius', 6, 0.6, 600)].flat();
        for (const [does, i, next] of [['start', 0, 1], ['end', W.length - 1, W.length - 2]]) if (s.attach === does || s.attach === 'both') {
          const to = surface(now, W[i]), far = size(sub(to, W[i]));
          W[i] = plus(to, unit(sub(to, W[next])), Math.max(1, 0.6 * (i ? R.at(-1) : R[0])));      // a little way into the body
          if (far > 6) say.push(`${name}: its ${does} was ${Math.round(far)} units off the surface and was put onto it`);
        }
      }
      const m = { ...MAKE[s.kind](given), name };
      for (const p of s.mirror === undefined || s.mirror === null ? [m] : [m, { ...moved(m, { mirror: s.mirror }), name: named([...now, m], `${name} mirrored`) }]) { say.push(where(p, now)); now.push(p); names.push(p.name); }
    }
    return { parts: now, names, say: say.join('\n') };
  },
  copy(parts, { region, part, name, ...how }, full) {
    need(part || full, LEFT);
    const from = part ? parts[find(parts, part)] : piece(parts[0], pick(parts[0], region), 1), m = { ...moved(from, how), name: named(parts, name ?? 'copy') };
    return { parts: [...parts, m], names: [m.name], say: where(m, parts) };
  },
  bend(parts, { region, part, soft, ...how }, full) {
    need(part || full, LEFT);
    const i = part ? find(parts, part) : 0, m = parts[i], w = region ? pull(m, pick(m, region), num(soft ?? 40, 0, 600, 'soft')) : null, P = m.position.slice();
    need(!('mirror' in how), 'bend cannot mirror: copy can.');
    const body = w ? { position: P.filter((_, e) => w[Math.floor(e / 3)] === 1) } : m, about = how.about ?? (({ x, y, z }) => [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2])(outer(boxOf(body))), to = moved(m, { ...how, about }).position;
    for (let e = 0; e < P.length; e++) P[e] += (to[e] - P[e]) * (w ? w[Math.floor(e / 3)] : 1);
    const now = [...parts], bent = now[i] = { ...m, position: P }, box = boxOf(w ? { position: P.filter((_, e) => w[Math.floor(e / 3)] > 0) } : bent);
    return { parts: now, names: i ? [m.name] : [], box: outer(box), say: i ? where(bent, parts.filter((p) => p !== m)) : 'Bent.' };
  },
  cut(parts, { region, part }, full) {
    if (part) { const i = find(parts, part); return { parts: parts.filter((_, n) => n !== i), names: [], box: outer(boxOf(parts[i])), say: `${part} is gone.` }; }
    need(full, LEFT);
    const take = pick(parts[0], region), gone = take.reduce((s, v) => s + v, 0), box = outer(boxOf(piece(parts[0], take, 1)));
    return { parts: [{ ...piece(parts[0], take, 0), name: parts[0].name }, ...parts.slice(1)], names: [], box, say: `Cut off: ${words({ position: Float32Array.from([box.x[0] - MIDDLE, MIDDLE - box.y[1], box.z[0], box.x[1] - MIDDLE, MIDDLE - box.y[0], box.z[1]]) })}; ${Math.max(1, Math.round((100 * gone) / take.length))} % of the figure's surface.` };
  },
};
export const BUILDS = Object.keys(TOOLS);

// ------------------------------------------------------------------------------------------------ figure and parts <-> one shape
const lists = new WeakMap(), full = (shape) => shape.kind === 'solid';
/** Where a shape lies in units: c: its middle, across: the units its size (mm) stands for, span: a built relief's depth, in depths of the first one. */
export function lies(shape) {
  if (shape.unit) return shape.unit;
  if (full(shape)) return { c: [0, 0, 0], across: ACROSS, span: 1 };
  const [x0, y0, x1, y1] = shape.box;
  return { c: [((x0 + x1) / 2) * 1000 - MIDDLE, MIDDLE - ((y0 + y1) / 2) * 1000, 0], across: Math.max(x1 - x0, y1 - y0) * 1000, span: 1 };
}
/** Units of depth in one depth of the first relief, at the depth it has now (share of its size). */
const deepness = (shape, depth) => { const { across, span } = lies(shape); return (depth * across) / span; };
/** The figure (first) and what was added to it, as closed meshes in units. depth: of a relief, share of its size */
export function partsOf(shape, depth) {
  if (full(shape)) {
    if (shape.made) return [shape.made.figure, ...shape.made.extra];
    if (!lists.has(shape)) { const { position: P, extent: E, index, light, thick } = shape, k = ACROSS / Math.max(E[0], E[1]); lists.set(shape, [{ name: 'figure', position: P.map((v) => v * k), index, light: Float32Array.from(light, (v) => v / 255), thick: thick ? Float32Array.from(thick, (v) => (v / 65535) * k) : new Float32Array(light.length).fill(60) }]); }
    return lists.get(shape);
  }
  const D = deepness(shape, depth), deep = (m) => ({ ...m, position: m.position.map((v, i) => (i % 3 === 2 ? v * D : v)) });
  return [deep(front(shape.made?.figure ?? shape)), ...(shape.made?.extra ?? []).map(deep)];
}
const fronts = new WeakMap();
/** A relief as a mesh, to look at and to hold on to. z: share of its depth */
function front(shape) {
  if (fronts.has(shape)) return fronts.get(shape);
  const { grid: G, mask, height, light } = shape, id = new Int32Array(G * G).fill(-1), P = [], L = [], T = [];
  for (let j = 0; j < G; j += 2) for (let i = 0; i < G; i += 2) { const e = j * G + i; if (mask[e]) { id[e] = L.length; P.push(((i + 0.5) / G) * 1000 - MIDDLE, MIDDLE - ((j + 0.5) / G) * 1000, height[e] / 65535 - 0.5); L.push(light[e] / 255); } }
  for (let j = 0; j < G - 2; j += 2) for (let i = 0; i < G - 2; i += 2) { const a = id[j * G + i], b = id[j * G + i + 2], c = id[(j + 2) * G + i], d = id[(j + 2) * G + i + 2]; if (b < 0 || c < 0) continue; if (a >= 0) T.push(a, c, b); if (d >= 0) T.push(b, c, d); }
  const m = { ...mesh(P, T, L, new Float32Array(L.length).fill(50)), name: 'figure' };
  fronts.set(shape, m);
  return m;
}
const MOST = 1.5e6, FAR = 3000;                               // corners in all; units from end to end
/** A shape made of a figure and added parts. made: { figure: the first part (full 3D) or the relief as it came, extra } */
export function assemble({ kind, facts, views }, made) {
  const shape = { kind, facts, views, made }, out = kind === 'solid' ? merge([made.figure, ...made.extra]) : pressed(made);
  return Object.assign(shape, out);
}
function whole(parts) {
  const boxes = parts.map(boxOf), lo = [0, 1, 2].map((k) => Math.min(...boxes.map((b) => b.min[k]))), hi = [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k])));
  return { lo, hi, c: lo.map((v, k) => (v + hi[k]) / 2), E: lo.map((v, k) => hi[k] - v) };
}
function merge(parts) {
  const { c, E } = whole(parts), long = Math.max(...E), nv = parts.reduce((s, p) => s + p.light.length, 0), nt = parts.reduce((s, p) => s + p.index.length, 0);
  need(long < FAR, 'That reaches too far out: the figure would become tiny in the crystal.');
  need(nv < MOST, 'That is too much for one figure. Use fewer or simpler parts.');
  const position = new Float32Array(nv * 3), index = new Uint32Array(nt), light = new Uint8Array(nv), thick = new Uint16Array(nv);
  let v = 0, t = 0;
  for (const p of parts) {
    for (let i = 0; i < p.position.length; i++) position[v * 3 + i] = (p.position[i] - c[i % 3]) / long;
    for (let i = 0; i < p.index.length; i++) index[t + i] = p.index[i] + v;
    for (let i = 0; i < p.light.length; i++) { light[v + i] = Math.round(clamp(p.light[i], 0, 1) * 255); thick[v + i] = clamp(p.thick[i] / long, 0, 1) * 65535; }
    v += p.light.length; t += p.index.length;
  }
  const across = Math.max(E[0], E[1]), k = (0.96 * 1024) / across, mid = 512;      // k: cells of the sheet for one unit (sheetOf in detail.js)
  return { extent: E.map((e) => e / long), position, index, light, thick, unit: { c, across, span: 1 }, sheet: { front: [k, mid - (MIDDLE + c[0]) * k, mid - (MIDDLE - c[1]) * k], back: [k, mid - (MIDDLE - c[0]) * k, mid - (MIDDLE - c[1]) * k] } };
}
function pressed({ figure: s, extra }) {
  const G0 = s.grid, u = G0 / 1000, b = extra.length ? whole(extra) : { lo: [0, 0, 0], hi: [0, 0, 0] }, left = Math.max(0, Math.ceil(-(b.lo[0] + MIDDLE) * u) + 4), top = Math.max(0, Math.ceil(-(MIDDLE - b.hi[1]) * u) + 4);
  const out = extra.some((m) => { const q = outer(boxOf(m)); return q.x[0] < 4 || q.y[0] < 4 || q.x[1] > 996 || q.y[1] > 996; }), px = out ? left : 0, py = out ? top : 0, G = out ? Math.max(G0 + px, G0 + py, Math.ceil((b.hi[0] + MIDDLE) * u) + px + 4, Math.ceil((MIDDLE - b.lo[1]) * u) + py + 4) : G0;
  need(G <= 2.2 * G0, 'That reaches too far out: the figure would become tiny in the crystal.');
  const mask = new Uint8Array(G * G), light = new Uint8Array(G * G), z = new Float32Array(G * G);
  for (let j = 0; j < G0; j++) for (let i = 0; i < G0; i++) { const a = j * G0 + i, e = (j + py) * G + i + px; if (s.mask[a]) { mask[e] = 1; light[e] = s.light[a]; z[e] = s.height[a] / 65535 - 0.5; } }
  for (const { position: P, index: T, light: L } of extra) for (let t = 0; t < T.length; t += 3) {      // the nearest surface wins
    const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3], [ax, bx, cx] = [a, b, c].map((e) => (P[e] + MIDDLE) * u - 0.5 + px), [ay, by, cy] = [a, b, c].map((e) => (MIDDLE - P[e + 1]) * u - 0.5 + py), all = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!all) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(ay, by, cy))), j1 = Math.min(G - 1, Math.max(ay, by, cy)); j <= j1; j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(G - 1, Math.max(ax, bx, cx)); i <= i1; i++) {
      const p = ((bx - i) * (cy - j) - (by - j) * (cx - i)) / all, q = ((cx - i) * (ay - j) - (cy - j) * (ax - i)) / all, r = 1 - p - q, e = j * G + i;
      if (p < 0 || q < 0 || r < 0) continue;
      const h = P[a + 2] * p + P[b + 2] * q + P[c + 2] * r;
      if (!mask[e] || h > z[e]) { z[e] = h; mask[e] = 1; light[e] = Math.round(clamp(L[a / 3] * p + L[b / 3] * q + L[c / 3] * r, 0, 1) * 255); }
    }
  }
  let x0 = G, y0 = G, x1 = 0, y1 = 0, lo = Infinity, hi = -Infinity;
  for (let j = 0, e = 0; j < G; j++) for (let i = 0; i < G; i++, e++) if (mask[e]) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); if (z[e] < lo) lo = z[e]; if (z[e] > hi) hi = z[e]; }
  const height = new Uint16Array(G * G), span = hi - lo || 1;
  for (let e = 0; e < G * G; e++) if (mask[e]) height[e] = ((z[e] - lo) / span) * 65535;
  return { grid: G, box: [x0 / G, y0 / G, (x1 + 1) / G, (y1 + 1) / G], mask, light, height, unit: { c: [((x0 + x1 + 1) / 2 - px) / u - MIDDLE, MIDDLE - ((y0 + y1 + 1) / 2 - py) / u, (lo + hi) / 2], across: Math.max(x1 + 1 - x0, y1 + 1 - y0) / u, span }, sheet: { front: [u, px, py] } };
}
/** Uses one tool on a shape. -> { shape, say, box: the place that changed, change: what the settings of the object need (follow in app.js) } */
export function build(shape, tool, asked, depth) {
  need(Object.hasOwn(TOOLS, tool), 'Unknown tool.');
  const parts = partsOf(shape, depth), D = full(shape) ? 1 : deepness(shape, depth), r = TOOLS[tool](parts, asked ?? {}, full(shape)), flat = (m) => ({ ...m, position: m.position.map((v, i) => (i % 3 === 2 ? v / D : v)) });
  need(r.parts.length <= 400, 'That are more than 400 parts. Use fewer.');
  const made = full(shape) ? { figure: r.parts[0], extra: r.parts.slice(1) } : { figure: shape.made?.figure ?? shape, extra: r.parts.slice(1).map(flat) }, now = assemble(shape, made), was = lies(shape), is = lies(now);
  const at = r.names.map((n) => boxOf(r.parts.find((p) => p.name === n))), join = (k, f, e) => f(...at.map((b) => b[e][k]));
  const extents = (s, l) => (full(s) ? s.extent.map((v) => (v * l.across) / Math.max(s.extent[0], s.extent[1])) : [(s.box[2] - s.box[0]) * s.grid / (s.sheet?.front[0] ?? s.grid / 1000), (s.box[3] - s.box[1]) * s.grid / (s.sheet?.front[0] ?? s.grid / 1000), l.span * D]);
  return { shape: now, say: r.say, box: r.box ?? (at.length ? outer({ min: [0, 1, 2].map((k) => join(k, Math.min, 'min')), max: [0, 1, 2].map((k) => join(k, Math.max, 'max')) }) : null),
    change: { grow: is.across / was.across, deep: ((is.span / was.span) * was.across) / is.across, off: is.c.map((v, k) => (v - was.c[k]) * (k === 2 ? D : 1)), was: extents(shape, was), now: extents(now, is), across: was.across } };
}

// ------------------------------------------------------------------------------------------------ dots
const DEEP = 0.22;                                            // mm: as deep in another part no dot is wanted
/**
 * Where one part goes through another, dots of both would lie inside the joint. Takes out those that are deep inside a part they do not belong to: a part's own skin is never that deep.
 * insideOf: from dots.js. s: { size, depth, width, deep, turn }
 */
export function hollow(dots, shape, s, insideOf) {
  if (!full(shape) || !shape.made?.extra.length) return dots;
  const { c, across } = lies(shape), mm = s.size / across, by = [mm * s.width, mm, mm * s.deep], a = (s.turn * Math.PI) / 180, [co, si] = [Math.cos(a), Math.sin(a)], { figure, extra } = shape.made, place = (m) => ({ position: m.position.map((v, i) => (v - c[i % 3]) * by[i % 3]), index: m.index });
  const solid = (m) => { const p = place(m); return { ...boxOf(p), in: insideOf(p, 0.05) }; }, others = extra.map(solid), T = figure.index, P = place(figure).position, near = [];
  for (let t = 0; t < T.length; t += 3) {                     // of the figure only what lies in front of or behind an added part
    const [i, j, k] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3], x0 = Math.min(P[i], P[j], P[k]), x1 = Math.max(P[i], P[j], P[k]), y0 = Math.min(P[i + 1], P[j + 1], P[k + 1]), y1 = Math.max(P[i + 1], P[j + 1], P[k + 1]);
    if (others.some((o) => x1 > o.min[0] - 1 && x0 < o.max[0] + 1 && y1 > o.min[1] - 1 && y0 < o.max[1] + 1)) near.push(T[t], T[t + 1], T[t + 2]);
  }
  const all = near.length ? [...others, { ...boxOf({ position: P }), in: insideOf({ position: P, index: near }, 0.05) }] : others, within = (o, x, y, z) => x > o.min[0] && x < o.max[0] && y > o.min[1] && y < o.max[1] && z > o.min[2] && z < o.max[2];
  const TRY = [[0, 0, 0], [DEEP, 0, 0], [-DEEP, 0, 0], [0, DEEP, 0], [0, -DEEP, 0], [0, 0, DEEP], [0, 0, -DEEP]], keep = [];
  for (let i = 0, e = 0; i < dots.count; i++, e += 3) {
    const x = dots.xyz[e] * co - dots.xyz[e + 2] * si, y = dots.xyz[e + 1], z = dots.xyz[e + 2] * co + dots.xyz[e] * si;
    if (!others.some((o) => within(o, x, y, z)) || !all.some((o) => within(o, x, y, z) && TRY.every((q) => o.in(x + q[0], y + q[1], z + q[2])))) keep.push(i);
  }
  if (keep.length === dots.count) return dots;
  const some = (v) => { const k = v.length / dots.count, o = new v.constructor(keep.length * k); keep.forEach((i, n) => { for (let e = 0; e < k; e++) o[n * k + e] = v[i * k + e]; }); return o; };
  return { ...Object.fromEntries(Object.entries(dots).map(([k, v]) => [k, ArrayBuffer.isView(v) && v.length && v.length % dots.count === 0 ? some(v) : v])), count: keep.length };
}

// ------------------------------------------------------------------------------------------------ files
/** A built shape as bytes, for projects: the figure and its parts by themselves. The same form the server sends (parseShape in shape.js). */
export function bytesOf({ kind, facts, views, made: { figure, extra } }) {
  const arrays = [], parts = [], types = { Float32Array: 'f32', Uint32Array: 'u32', Uint16Array: 'u16', Uint8Array: 'u8' }, put = (name, v) => { arrays.push([name, types[v.constructor.name], 0, v.length]); parts.push(v); };
  const small = (m, n) => { put(`position${n}`, m.position); put(`index${n}`, m.index); put(`light${n}`, Uint8Array.from(m.light, (v) => Math.round(clamp(v, 0, 1) * 255))); put(`thick${n}`, Uint16Array.from(m.thick, (v) => (clamp(v / THICK, 0, 1)) * 65535)); };
  if (kind === 'solid') small(figure, ''); else for (const k of ['mask', 'light', 'height']) put(k, figure[k]);
  extra.forEach((m, n) => small(m, n));
  const head = { kind, facts, views, built: extra.map((m) => m.name), ...(kind === 'solid' ? {} : { grid: figure.grid, box: figure.box }), arrays };
  let text;
  for (let from = 0, n = 0; n < 4; n++) {                     // the places stand in the text, whose length they change: until it settles
    text = new TextEncoder().encode(JSON.stringify(head));
    from = (8 + text.length + 71) & ~7;
    let at = from;
    parts.forEach((v, i) => { arrays[i][2] = at; at += (v.byteLength + 7) & ~7; });
  }
  text = new TextEncoder().encode(JSON.stringify(head));
  const last = arrays.length - 1, out = new Uint8Array(arrays[last][2] + ((parts[last].byteLength + 7) & ~7)), view = new DataView(out.buffer);
  view.setUint32(0, 0x41544f4d); view.setUint32(4, text.length, true); out.set(text, 8);
  parts.forEach((v, i) => out.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), arrays[i][2]));
  return out;
}
/** What parseShape read from such bytes -> the shape. Any other shape stays as it is. */
export function rebuilt(s) {
  if (!Array.isArray(s.built)) return s;
  const large = (n, name) => ({ name, position: s[`position${n}`], index: s[`index${n}`], light: Float32Array.from(s[`light${n}`], (v) => v / 255), thick: Float32Array.from(s[`thick${n}`], (v) => (v / 65535) * THICK) });
  const figure = s.kind === 'solid' ? large('', 'figure') : { kind: s.kind, facts: s.facts, grid: s.grid, box: s.box, mask: s.mask, light: s.light, height: s.height };
  return assemble(s, { figure, extra: s.built.map((name, n) => large(n, String(name))) });
}
