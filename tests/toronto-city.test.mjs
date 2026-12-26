import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tor = path.join(root, 'public', 'toronto');
const f = path.join(tor, 'f');

// Toronto is the actual production build of github.com/hhaidar/toronto-simulator (see
// scripts/build-toronto-site.mjs), served under public/toronto and driven by the game camera.
const html = fs.readFileSync(path.join(tor, 'index.html'), 'utf8');
const mainMatch = html.match(/href="\.\/(f\/main\.[0-9a-f]+\.js)"/);
assert.ok(mainMatch, 'Toronto iframe HTML must load the built engine bundle from ./f/');
const mainRel = mainMatch[1];
const mainPath = path.join(tor, mainRel);
assert.ok(fs.existsSync(mainPath), 'Toronto main bundle missing');

const mainSrc = fs.readFileSync(mainPath, 'utf8');
assert.match(mainSrc, /__extCam/, 'Toronto camera hook missing from the built engine');
assert.match(mainSrc, /__stats/, 'unexpected Toronto bundle');
assert.ok(
  mainSrc.includes('getElementById("view")') || mainSrc.includes('getElementById(`view`)'),
  'Toronto canvas element not found in main bundle',
);

// Parse the engine's embedded hash manifest and verify every non-cut asset exists.
const manifestMatch = mainSrc.match(/\{[^{}]*"data\/rise\.json":"[0-9a-f]{8}"[^{}]*\}/);
assert.ok(manifestMatch, 'Toronto asset manifest not found in main bundle');
const manifest = JSON.parse(manifestMatch[0]);
assert.ok(Object.keys(manifest).length > 900, `Toronto manifest unexpectedly small (${Object.keys(manifest).length})`);

let checked = 0;
for (const [k, v] of Object.entries(manifest)) {
  if (k.startsWith('cut/')) continue; // cut atlases are addressed in folders by hash prefix
  assert.match(v, /^[0-9a-f]{8}$/, `unexpected hash for ${k}`);
  const hashed = k.replace(/(\.\w+)$/, `.${v}$1`);
  const file = path.join(f, hashed);
  assert.ok(fs.existsSync(file) && fs.statSync(file).size > 0, `missing Toronto asset: f/${hashed}`);
  checked++;
}
assert.ok(checked > 900, `expected 900+ manifest assets, checked ${checked}`);
for (const dir of ['cut', 'bundle', 'data', 'facades', 'packed', 'small', 'textures', 'workers']) {
  assert.ok(fs.existsSync(path.join(f, dir)), `Toronto build directory f/${dir} missing`);
}
// Baked facade tiles let city-only startup download only the spawn circle.
for (const tier of ['desktop', 'phone']) {
  const tiles = Object.keys(manifest).filter(k => new RegExp(`^facades/${tier}/\\d+\\.bin$`).test(k));
  assert.equal(tiles.length, 143, `expected 143 baked ${tier} facade tiles, got ${tiles.length}`);
  assert.ok(manifest[`facades/${tier}/index.json`], `missing ${tier} facade index`);
}
assert.match(mainSrc, /facades\//, 'built Toronto bundle must reference the facade tiles');

// The licence files ship with the build, and the required credit is visible in the game.
for (const rel of ['LICENSE.txt', 'CREDITS.md']) {
  assert.ok(fs.existsSync(path.join(tor, rel)) && fs.statSync(path.join(tor, rel)).size > 1000, `Toronto ${rel} missing`);
}
const picker = fs.readFileSync(path.join(root, 'src', 'components', 'CitySelect.tsx'), 'utf8');
assert.match(picker, /Based on Toronto by Houssam Haidar/, 'picker must credit Houssam Haidar (Toronto Simulator License)');
assert.match(picker, /github\.com\/hhaidar\/toronto-simulator/, 'picker credit must link to the upstream repository');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
assert.match(readme, /Based on Toronto by Houssam Haidar/, 'README must credit Houssam Haidar');

// Reproducible build inputs.
for (const rel of ['scripts/build-toronto-site.mjs', 'scripts/toronto-simulator-extcam.patch', 'scripts/toronto-simulator-pin.txt']) {
  assert.ok(fs.existsSync(path.join(root, rel)), `missing ${rel}`);
}
const pin = fs.readFileSync(path.join(root, 'scripts', 'toronto-simulator-pin.txt'), 'utf8').trim();
assert.match(pin, /^[0-9a-f]{40}$/, 'Toronto simulator pin must be a full commit hash');
const patch = fs.readFileSync(path.join(root, 'scripts', 'toronto-simulator-extcam.patch'), 'utf8');
assert.match(patch, /__extCam/, 'camera patch file must contain the __extCam hook');
const buildScript = fs.readFileSync(path.join(root, 'scripts', 'build-toronto-site.mjs'), 'utf8');
assert.match(buildScript, /__extCam/, 'build script must apply the camera hook');
assert.match(buildScript, /run\(\['run', 'build'\]/, 'build script must rebuild the upstream site with Bun');
for (const rel of ['scripts/bake-toronto-facades.mjs', 'scripts/toronto-bake-entry.txt', 'scripts/toronto-facade-stream.ts']) {
  assert.ok(fs.existsSync(path.join(root, rel)), `missing ${rel}`);
}
assert.match(buildScript, /bake-toronto-facades\.mjs/, 'build script must bake facade tiles');
assert.match(patch, /FacadeStream/, 'Toronto patch must include facade streaming');

// Snapshot + old local replica removed.
const snap = path.join(root, 'public', 'cities', 'toronto.jpg');
assert.ok(fs.existsSync(snap) && fs.statSync(snap).size > 10000, 'missing regenerated Toronto city snapshot');
assert.ok(
  !fs.existsSync(path.join(root, 'public', 'models', 'toronto-city.bin')),
  'old local Toronto replica model must not be shipped',
);

// Provider source hooks.
const src = fs.readFileSync(path.join(root, 'src', 'world', 'TorontoCity.ts'), 'utf8');
assert.match(src, /disableNpcs\(\)/, 'Toronto provider must switch the engine to city-only mode');
assert.match(src, /sim\?\.state\?\.ready/, 'Toronto loader must wait for the engine ready state');
assert.match(src, /collider\.move\(/, 'Toronto physics must query the engine collider');
assert.match(src, /setQuality\?\(/, 'Toronto provider must expose the engine quality setter');
assert.match(src, /needs a WebGPU-capable browser/, 'Toronto loader must explain the WebGPU requirement');

console.log(`toronto-city: upstream build verified (${checked} manifest assets, ${(fs.statSync(mainPath).size / 1024 / 1024).toFixed(1)} MB main bundle)`);
