// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Dots -> files a laser program can open, in millimetres. File axes are the machine's: z up towards the laser.
// What each program takes: docs/RESEARCH.md, "Files".
// A crystal that lies on its back keeps the picture's axes (its front looks up at the laser); one that stands is turned.
import { PLANE } from './auto.js';

/** Dots in machine axes, deepest first, so the beam never has to pass through dots it has already made. */
export function machineDots(dots, pick, { beam, origin, block }) {
  const n = pick.length, xyz = new Float32Array(n * 3), stand = beam === 'y';
  const size = stand ? [block[0], block[2], block[1]] : block, o = origin === 'corner' ? size.map((v) => v / 2) : [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = pick[i] * 3, x = dots.xyz[a], y = dots.xyz[a + 1], z = dots.xyz[a + 2];
    xyz[i * 3] = x + o[0]; xyz[i * 3 + 1] = (stand ? -z : y) + o[1]; xyz[i * 3 + 2] = (stand ? y : z) + o[2];
  }
  // layer by layer from the bottom up (the focus moves once for each layer); in a layer, rows of 1 mm run back and forth (short moves for the mirrors)
  const slice = new Int32Array(n), row = new Int32Array(n), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) { slice[i] = Math.round(xyz[i * 3 + 2] / PLANE); row[i] = Math.floor(xyz[i * 3 + 1]); order[i] = i; }
  order.sort((a, b) => slice[a] - slice[b] || row[a] - row[b] || ((row[a] & 1) ? xyz[b * 3] - xyz[a * 3] : xyz[a * 3] - xyz[b * 3]));
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) out.set(xyz.subarray(order[i] * 3, order[i] * 3 + 3), i * 3);
  return { xyz: out, block: size };
}

const text = (s) => new TextEncoder().encode(s);

function lines(xyz, line, head = '', tail = '', end = '\n') {  // in pieces: a million dots is too long for one string
  const parts = [text(head)];
  let s = '';
  for (let i = 0; i < xyz.length; i += 3) {
    s += line(xyz[i].toFixed(3), xyz[i + 1].toFixed(3), xyz[i + 2].toFixed(3)) + end;
    if (s.length > 1 << 20) { parts.push(text(s)); s = ''; }
  }
  parts.push(text(s + tail));
  return parts;
}
export const xyzFile = (xyz) => lines(xyz, (x, y, z) => `${x} ${y} ${z}`);
/** PLY as text, positions only: the form makers have engraved with. No source confirms the binary form in xTool Studio. */
export const plyFile = (xyz) => lines(xyz, (x, y, z) => `${x} ${y} ${z}`, `ply\nformat ascii 1.0\ncomment millimetres, z towards the laser\nelement vertex ${xyz.length / 3}\nproperty float x\nproperty float y\nproperty float z\nend_header\n`);
/** The simplest DXF there is, R12 with points only: the crystal engravers that read DXF refuse anything more. */
export const dxfFile = (xyz) => lines(xyz, (x, y, z) => `0\r\nPOINT\r\n8\r\nLAYER1\r\n10\r\n${x}\r\n20\r\n${y}\r\n30\r\n${z}`, '0\r\nSECTION\r\n2\r\nENTITIES\r\n', '0\r\nENDSEC\r\n0\r\nEOF\r\n', '\r\n');
/** One triangle of 0.0003 mm for each dot, flat in its layer: how machines that only open STL (ComMarker, BSL, RK-CAD) take single dots. */
export function stlFile(xyz) {
  const n = xyz.length / 3, out = new Uint8Array(84 + n * 50), v = new DataView(out.buffer), r = 0.00015;
  out.set(text('Laser dots, one small triangle each, millimetres'));
  v.setUint32(80, n, true);
  for (let i = 0, at = 84; i < n; i++, at += 50) {
    const [x, y, z] = [xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]];
    [0, 0, 1, x - r, y - r, z, x + r, y - r, z, x, y + r, z].forEach((q, k) => v.setFloat32(at + k * 4, q, true));
  }
  return [out];
}
export const FILES = { ply: plyFile, stl: stlFile, dxf: dxfFile, xyz: xyzFile };

/** The smallest box around the dots: the setup sheet names it, so the operator can see that nothing was rescaled. */
export function spanOf(xyz) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < xyz.length; i++) { const k = i % 3; if (xyz[i] < min[k]) min[k] = xyz[i]; if (xyz[i] > max[k]) max[k] = xyz[i]; }
  return { min, max };
}
