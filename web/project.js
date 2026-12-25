// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// A project as one file: anything made of plain values and typed arrays goes in, the same comes out. Packed (gzip): "ATP1", length of the text, the text (JSON),
// then the arrays it names. Pure module: runs in the page and in Node tests.
const MAGIC = 0x41545031, KINDS = { f32: Float32Array, u32: Uint32Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array };
const kindOf = (v) => Object.keys(KINDS).find((k) => v instanceof KINDS[k]);

export async function pack(value) {
  const parts = [], had = new Map();                          // an array used twice is written once
  let at = 0;
  const put = (v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) return { $: String(v) };
    if (ArrayBuffer.isView(v)) {
      if (!had.has(v)) {
        const n = (v.byteLength + 7) & ~7, bytes = new Uint8Array(n);
        bytes.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
        parts.push(bytes); had.set(v, { $: kindOf(v), at, n: v.length }); at += n;
      }
      return had.get(v);
    }
    if (Array.isArray(v)) return v.map(put);
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, e]) => [k, put(e)])) : v;
  };
  let text = JSON.stringify(put(value));
  text = new TextEncoder().encode(text);
  const head = new Uint8Array((8 + text.length + 7) & ~7).fill(32), view = new DataView(head.buffer);
  view.setUint32(0, MAGIC); view.setUint32(4, head.length - 8, true); head.set(text, 8);
  return new Response(new Blob([head, ...parts]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
}

export async function unpack(blob) {
  const no = () => new Error('This is not a project file of this app.');
  const buffer = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().catch(() => { throw no(); });
  const view = new DataView(buffer);
  if (buffer.byteLength < 16 || view.getUint32(0) !== MAGIC) throw no();
  const from = 8 + view.getUint32(4, true), get = (v) => {
    if (Array.isArray(v)) return v.map(get);
    if (!v || typeof v !== 'object') return v;
    if (typeof v.$ === 'string') { const K = KINDS[v.$]; return K ? new K(buffer, from + v.at, v.n) : Number(v.$); }
    return Object.fromEntries(Object.entries(v).map(([k, e]) => [k, get(e)]));
  };
  try { return get(JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, from - 8)))); } catch { throw no(); }
}
