// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// A saved project comes back exactly as it was; any other file is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack } from '../web/project.js';

test('a project comes back the same: numbers, texts, arrays, and values that JSON cannot hold', async () => {
  const height = Uint16Array.from({ length: 1001 }, (_, i) => (i * 7919) % 65536);
  const was = { app: 'x', block: [50, 80.5, 50], none: null, yes: true, name: 'Größe "1" \u2028 雪', slack: Infinity, low: -Infinity, bad: NaN,
    objects: [{ id: 1, shape: { height, mask: Uint8Array.of(1, 0, 1), box: Float32Array.of(0.1, -2.5e-7) }, path: Int8Array.of(-3, 4) }, { id: 2, shape: { index: Uint32Array.of(4000000000), empty: new Float32Array(0) }, edits: [] }] };
  const now = await unpack(await pack(was));
  assert.deepEqual(now, was);
  assert.ok(now.objects[0].shape.height instanceof Uint16Array);
});
test('a part of a larger array is written without its neighbours, and an array used twice only once', async () => {
  const big = Float32Array.from({ length: 200000 }, () => Math.random()), part = big.subarray(10, 13), now = await unpack(await pack({ part }));
  assert.deepEqual(now.part, part.slice());
  assert.equal(now.part.buffer.byteLength < 200, true);
  const one = (await pack({ a: big })).size, two = await pack({ a: big, b: big });
  assert.ok(two.size < one * 1.01);
  assert.deepEqual((await unpack(two)).b, big);
});
test('any other file is refused with a message for the user, also one that was cut off', async () => {
  const whole = await pack({ a: Float32Array.from({ length: 5000 }, () => Math.random()) }), zipped = await new Response(new Blob(['{"hello": "this is not a project"}']).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  for (const file of [new Blob([]), new Blob(['plain text']), zipped, whole.slice(0, whole.size / 2)]) await assert.rejects(unpack(file), /not a project file/);
});
