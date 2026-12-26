// Run with Bun. Bake the same vertex data and wall IDs as the downtown site worker, including terrain cuts.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, sep, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [checkout, tier] = process.argv.slice(2);
assert(tier === 'desktop' || tier === 'phone');
const pub = resolve(checkout, 'public');
const base = 'https://bake.invalid/';
globalThis.fetch = async url => {
  const address = new URL(url, base);
  assert.equal(address.origin, new URL(base).origin);
  const file = resolve(pub, '.' + address.pathname);
  assert(file.startsWith(pub + sep));
  try { return new Response(await readFile(file)); }
  catch (e) { if (e.code === 'ENOENT') return new Response(null, { status: 404 }); throw e; }
};
const load = name => import(pathToFileURL(resolve(checkout, 'src', name)).href);
const { pageIs } = await load('shared/at.ts');
pageIs(base);
const { bakeFacades } = await load('workers/site.ts');
const dir = join(pub, 'facades', tier);
await mkdir(dir, { recursive: true });
const chunks = await bakeFacades(tier === 'phone');
  assert(chunks.length > 1);
const tiles = await Promise.all(chunks.map(async (c, i) => {
    const path = `/facades/${tier}/${i}.bin`;
    const raw = Buffer.concat([Buffer.from(c.positions.buffer, c.positions.byteOffset, c.positions.byteLength), Buffer.from(c.indices.buffer, c.indices.byteOffset, c.indices.byteLength)]);
    await writeFile(join(dir, `${i}.bin`), raw);
    return { min: c.min, max: c.max, split: c.positions.byteLength, size: raw.length, path };
  }));
await writeFile(join(dir, 'index.json'), JSON.stringify(tiles));
console.log(`${tier}: baked ${tiles.length} facade tiles, ${tiles.reduce((sum,t)=>sum+t.size,0)} bytes`);
process.exit(0);
