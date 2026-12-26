// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// The free models of the home page: every one in the list opens, is what the list says, and brings no large picture along.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { unpack } from '../web/project.js';
import { parseShape } from '../web/engine/shape.js';
import { plainName } from '../web/shelf.js';

const here = new URL('../models/', import.meta.url), list = JSON.parse(readFileSync(new URL('index.json', here), 'utf8'));

test('the folder holds the files of the list and nothing else', () => {
  assert.deepEqual(readdirSync(here).sort(), ['README.md', 'index.json', ...list.flatMap((m) => [`${m.id}.atoms`, `${m.id}.webp`])].sort());
  assert.equal(new Set(list.map((m) => m.id)).size, list.length);
});
for (const m of list) test(`the free model ${m.name} opens`, async () => {
  assert.match(m.id, /^[a-z0-9-]{1,80}$/);                    // it is part of an address: #free=ID
  const file = readFileSync(new URL(`${m.id}.atoms`, here)), p = await unpack(new Blob([file]));
  assert.equal(file.length, m.size);
  assert.deepEqual([p.app, p.objects.length, p.block], ['Atoms 3d Converter', m.objects, m.block]);
  for (const o of p.objects) {
    const shape = parseShape(o.bytes.slice().buffer);
    assert.equal(shape.kind, o.kind);
    assert.ok(!o.photo || o.photo.length < 80000, 'the picture it was made from is in it');
  }
});
test('a name becomes a file name that every system takes', () => {
  assert.equal(plainName('Copy: one/two'), 'Copy one two');
  assert.equal(plainName('  ../..\\x  '), 'x');
  assert.equal(plainName('Größe 雪 (2).v1'), 'Größe 雪 (2).v1');
  assert.equal(plainName('???'), '');
});
