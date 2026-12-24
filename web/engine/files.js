// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Dots -> files a laser program can open, in millimetres. File axes are the machine's: z up towards the laser.
// A crystal that lies on its back keeps the picture's axes (its front looks up at the laser); one that stands is turned.

/** Dots in machine axes, deepest first, so the beam never has to pass through dots it has already made. */
export function machineDots(dots, pick, { beam, origin, block }) {
  const n = pick.length, xyz = new Float32Array(n * 3), stand = beam === 'y';
  const size = stand ? [block[0], block[2], block[1]] : block, o = origin === 'corner' ? size.map((v) => v / 2) : [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = pick[i] * 3, x = dots.xyz[a], y = dots.xyz[a + 1], z = dots.xyz[a + 2];
    xyz[i * 3] = x + o[0]; xyz[i * 3 + 1] = (stand ? -z : y) + o[1]; xyz[i * 3 + 2] = (stand ? y : z) + o[2];
  }
  // slices of 0.3 mm from the bottom up; in a slice, rows of 1 mm run back and forth (short moves for the mirrors)
  const slice = new Int32Array(n), row = new Int32Array(n), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) { slice[i] = Math.floor(xyz[i * 3 + 2] / 0.3); row[i] = Math.floor(xyz[i * 3 + 1]); order[i] = i; }
  order.sort((a, b) => slice[a] - slice[b] || row[a] - row[b] || ((row[a] & 1) ? xyz[b * 3] - xyz[a * 3] : xyz[a * 3] - xyz[b * 3]));
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) out.set(xyz.subarray(order[i] * 3, order[i] * 3 + 3), i * 3);
  return { xyz: out, block: size };
}

const text = (s) => new TextEncoder().encode(s);

export function plyFile(xyz) {
  const n = xyz.length / 3;
  const head = text(`ply\nformat binary_little_endian 1.0\ncomment Atoms 3d Converter, millimetres, z towards the laser\nelement vertex ${n}\nproperty float x\nproperty float y\nproperty float z\nend_header\n`);
  const out = new Uint8Array(head.length + n * 12), v = new DataView(out.buffer, head.length);
  out.set(head);
  for (let i = 0; i < n * 3; i++) v.setFloat32(i * 4, xyz[i], true);
  return [out];
}

function lines(xyz, line, head = '', tail = '') {             // in pieces: a million dots is too long for one string
  const parts = [text(head)];
  let s = '';
  for (let i = 0; i < xyz.length; i += 3) {
    s += line(xyz[i].toFixed(4), xyz[i + 1].toFixed(4), xyz[i + 2].toFixed(4));
    if (s.length > 1 << 20) { parts.push(text(s)); s = ''; }
  }
  parts.push(text(s + tail));
  return parts;
}
export const xyzFile = (xyz) => lines(xyz, (x, y, z) => `${x} ${y} ${z}\n`);
export function dxfFile(xyz) {
  const { min, max } = spanOf(xyz), at = (p) => `10\n${p[0].toFixed(4)}\n20\n${p[1].toFixed(4)}\n30\n${p[2].toFixed(4)}\n`;
  const head = `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n9\n$EXTMIN\n${at(min)}9\n$EXTMAX\n${at(max)}0\nENDSEC\n0\nSECTION\n2\nENTITIES\n`;   // 4 = millimetres
  return lines(xyz, (x, y, z) => `0\nPOINT\n8\n0\n10\n${x}\n20\n${y}\n30\n${z}\n`, head, '0\nENDSEC\n0\nEOF\n');
}

/** The smallest box around the dots: the setup sheet names it, so the operator can see that nothing was rescaled. */
export function spanOf(xyz) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < xyz.length; i++) { const k = i % 3; if (xyz[i] < min[k]) min[k] = xyz[i]; if (xyz[i] > max[k]) max[k] = xyz[i]; }
  return { min, max };
}
