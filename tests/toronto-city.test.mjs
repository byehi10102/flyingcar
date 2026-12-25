import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tor = path.join(root, 'public', 'toronto');
const f = path.join(tor, 'f');

const html = fs.readFileSync(path.join(tor, 'index.html'), 'utf8');
const mainMatch = html.match(/src="\.\/(f\/main\.[0-9a-f]+\.js)"/);
assert.ok(mainMatch, 'Toronto iframe HTML must load the real engine bundle');
const mainRel = mainMatch[1];
assert.ok(fs.existsSync(path.join(tor, mainRel)), 'Toronto main bundle missing');

const mainSrc = fs.readFileSync(path.join(tor, mainRel), 'utf8');
assert.match(mainSrc, /__extCam/, 'Toronto camera hook missing');
assert.match(mainSrc, /__torBoot/, 'Toronto boot progress hook missing');
assert.match(mainSrc, /this\.trucks=\{reserve\(\)\{\}/, 'Toronto food-truck disable patch missing');
assert.match(mainSrc, /getElementById\("view"\)/, 'unexpected Toronto bundle');

// Parse the engine's embedded hash manifest and verify every normal asset is mirrored.
const keyAt = Math.max(
  mainSrc.indexOf('"packed/data/buildings.bin":'),
  mainSrc.indexOf('"audio/airhorn.ogg":')
);
assert.ok(keyAt > 0, 'Toronto asset manifest not found in main bundle');
const start = mainSrc.lastIndexOf('{', keyAt);
let depth = 0, end = -1, inStr = false, esc = false;
for (let i = start; i < mainSrc.length; i++) {
  const c = mainSrc[i];
  if (inStr) {
    if (esc) esc = false;
    else if (c.charCodeAt(0) === 92) esc = true;
    else if (c.charCodeAt(0) === 34) inStr = false;
    continue;
  }
  if (c.charCodeAt(0) === 34) { inStr = true; continue; }
  if (c === '{') depth++;
  else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
const manifest = JSON.parse(mainSrc.slice(start, end));
const keys = Object.keys(manifest);
assert.ok(keys.length > 700, `Toronto manifest unexpectedly small (${keys.length})`);

let checked = 0;
for (const [k, v] of Object.entries(manifest)) {
  if (k.startsWith('cut/')) continue;
  const hashed = /^[0-9a-f]{8}$/.test(v) ? k.replace(/(\.\w+)$/, `.${v}$1`) : k;
  const file = path.join(f, hashed);
  assert.ok(fs.existsSync(file) && fs.statSync(file).size > 0, `missing Toronto asset: f/${hashed}`);
  checked++;
}
assert.ok(checked > 800, `expected 800+ manifest assets, checked ${checked}`);
assert.ok(fs.existsSync(path.join(f, 'cut')), 'Toronto cut textures missing');

for (const rel of ['f/workers/build.430b510f.js', 'f/packed/data/buildings.87d45489.bin', 'f/data/rise.fb698881.json']) {
  assert.ok(fs.existsSync(path.join(tor, rel)), `missing Toronto runtime pack: ${rel}`);
}

for (const [name, min] of [['toronto.jpg', 10000]]) {
  const snap = path.join(root, 'public', 'cities', name);
  assert.ok(fs.existsSync(snap) && fs.statSync(snap).size > min, `missing city snapshot: ${name}`);
}

const modelFile = path.join(root, 'public', 'models', 'toronto-city.bin');
assert.ok(fs.existsSync(modelFile) && fs.statSync(modelFile).size > 5 * 1024 * 1024, 'local Toronto 3D model file missing');
const modelHead = fs.readFileSync(modelFile).subarray(0, 4096);
const hdrLen = modelHead.readUInt32LE(0);
const hdrText = fs.readFileSync(modelFile).subarray(4, 4 + Math.min(hdrLen, 100000)).toString('utf8');
assert.match(hdrText, /"spawn":\{"x":-15\.2,"z":-536\.98/, 'Toronto model header missing spawn');

const src = fs.readFileSync(path.join(root, 'src', 'world', 'TorontoCity.ts'), 'utf8');
assert.match(src, /models\/toronto-city\.bin/, 'Toronto must load the bundled local model file');
assert.doesNotMatch(src, /toronto\/index\.html|__torBoot|collider\.move/, 'Toronto must not depend on the WebGPU iframe engine');
assert.match(src, /THREE\.MeshLambertMaterial/, 'Toronto renders with plain Three.js WebGL');

console.log(`toronto-city: ${checked} manifest assets, local model ${(fs.statSync(modelFile).size / 1024 / 1024).toFixed(1)} MB verified`);
