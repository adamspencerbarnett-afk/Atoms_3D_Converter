// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Finished crystals for the home page: only the dots, packed small. Made once by make.mjs, so the page converts nothing.
export const STEP = 0.004;                                    // mm. For the picture on the page only; engraving files are exact

/** Dots (mm) -> bytes: neighbours next to each other, each stored as the step from the last one, low bytes then high bytes. */
export function pack(xyz) {
  const n = xyz.length / 3, q = Int32Array.from(xyz, (v) => Math.round(v / STEP) + 32768), key = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let b = 15, k = 0; b >= 6; b--) {                     // a curve that keeps near dots together
    for (let a = 0; a < 3; a++) k = k * 2 + ((q[i * 3 + a] >> b) & 1);
    key[i] = k;
  }
  const order = Array.from(key.keys()).sort((a, b) => key[a] - key[b]), out = new Uint8Array(n * 6), last = [0, 0, 0];
  order.forEach((i, j) => {
    for (let a = 0; a < 3; a++) {
      const d = q[i * 3 + a] - last[a], z = ((d << 1) ^ (d >> 31)) & 0x1ffff;
      last[a] = q[i * 3 + a];
      if (z > 0xffff) throw new Error('The dots are too far apart to pack.');
      out[a * n + j] = z & 255;
      out[(a + 3) * n + j] = z >> 8;
    }
  });
  return out;
}

/** A crystal file: header length (2 bytes), JSON header, packed dots. */
export function write(head, xyz) {
  const h = new TextEncoder().encode(JSON.stringify(head)), dots = pack(xyz), out = new Uint8Array(2 + h.length + dots.length);
  out.set([h.length & 255, h.length >> 8]);
  out.set(h, 2);
  out.set(dots, 2 + h.length);
  return out;
}
export function read(bytes) {
  const n = bytes[0] | (bytes[1] << 8);
  return { ...JSON.parse(new TextDecoder().decode(bytes.subarray(2, 2 + n))), xyz: unpack(bytes.subarray(2 + n)) };
}

/** Bytes -> dots in mm. */
export function unpack(bytes) {
  const n = bytes.length / 6, xyz = new Float32Array(n * 3);
  for (let a = 0; a < 3; a++) for (let j = 0, v = 0; j < n; j++) {
    const z = bytes[a * n + j] | (bytes[(a + 3) * n + j] << 8);
    v += (z >>> 1) ^ -(z & 1);
    xyz[j * 3 + a] = (v - 32768) * STEP;
  }
  return xyz;
}
