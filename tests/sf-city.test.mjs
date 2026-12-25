import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sf = path.join(root, 'public', 'sf');
const base = path.join(sf, 'r', 'd00dbeec96');

const html = fs.readFileSync(path.join(sf, 'index.html'), 'utf8');
assert.match(html, /<base href="\.\/r\/d00dbeec96\/">/, 'SF iframe must resolve assets relative to the public base');
assert.match(html, /assets\/index-CO8NRnMx\.js/, 'SF main bundle tag missing');
assert.match(html, /#ui\{display:none!important\}/, 'SF HUD overlay must stay hidden');

const index = JSON.parse(fs.readFileSync(path.join(base, 'world', 'index.json'), 'utf8'));
assert.equal(index.tiles.length, 2254, 'SF world tile list changed unexpectedly');
let missing = 0;
for (const [i, j] of index.tiles) {
  const tile = path.join(base, 'world', 'tiles', `${i}_${j}.bin`);
  if (!fs.existsSync(tile) || fs.statSync(tile).size < 100) missing++;
}
assert.equal(missing, 0, `${missing} SF world tiles are missing or truncated`);

const required = [
  'world/index.json', 'world/graph.bin', 'world/far.bin',
  'assets/index-CO8NRnMx.js', 'assets/worker-Dort9sV4.js', 'assets/worker-DTBm2nFP.js',
  'assets/pack.worker-op1JSQAq.js', 'assets/skins.worker-CKBe68AJ.js',
  'assets/load.worker-C3-yCOh_.js', 'assets/noise.worker-BgM0PUGG.js',
  'blocks/brick.webp', 'ground/l0.webp', 'ground/marks.webp', 'ground/posts.bin',
  'far/hills.bin', 'far/city.webp', 'trees/trees.bin', 'trees/color.webp',
  'bridges/bridges.bin', 'furniture/city.bin', 'furniture/glyphs.png',
  'houses/skin.webp', 'shops/shops.bin', 'shops/glyphs.webp',
  'sites/sites.json', 'cablecar/cars.bin', 'cablecar/lines.json',
  'streetcar/cars.bin', 'streetcar/line.json', 'freeway/freeway.bin',
];
for (const rel of required) {
  const file = path.join(base, rel);
  assert.ok(fs.existsSync(file) && fs.statSync(file).size > 50, `missing SF runtime asset: ${rel}`);
}

for (const [name, min] of [['manhattan.jpg', 10000], ['sanfrancisco.jpg', 10000]]) {
  const snap = path.join(root, 'public', 'cities', name);
  assert.ok(fs.existsSync(snap) && fs.statSync(snap).size > min, `missing city snapshot: ${name}`);
}

const src = fs.readFileSync(path.join(root, 'src', 'world', 'SanFranciscoCity.ts'), 'utf8');
assert.match(src, /skip=journey,rider,sound,guide,phone,cars,people,wheels,cab,camps,wear,tags,market,life,trail,yards,fuel,freeway/);
assert.match(src, /fixYerbaTunnel/);
assert.match(src, /collideGuard/);
assert.match(src, /collideBridge/);
assert.match(src, /buildTunnelOverlay/);
assert.match(src, /nearBridgeDeck/);
assert.match(src, /r\.kind !== 'tree'/);
assert.match(src, /sf\/index\.html\?skip=/);
assert.match(src, /radius\.near = Math\.max\(this\.world\.radius\.near \?\? 0, 420\)/);
assert.match(src, /focusVelX/);

console.log(`sf-city: ${index.tiles.length} tiles and all mirrored SF assets/snapshots present`);
