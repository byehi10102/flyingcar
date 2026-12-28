import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(root, rel));
const importTs = async (rel, patch = (s) => s) => {
  const { outputText } = ts.transpileModule(patch(read(rel)), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
};

// City list and query aliases (real module).
const { CITIES, cityFromQuery } = await importTs('src/cities.ts');
const dcCity = CITIES.find((c) => c.id === 'dc');
assert.ok(dcCity, 'DC must be in the city list');
assert.equal(dcCity.name, 'Washington, D.C.');
assert.equal(dcCity.snapshot, 'cities/washington-dc.jpg');
assert.ok(exists(`public/${dcCity.snapshot}`), 'DC snapshot image missing');
for (const q of ['dc', 'washington', 'washingtondc', 'washington-dc']) {
  globalThis.location = { search: `?city=${q}` };
  assert.equal(cityFromQuery(), 'dc', `?city=${q} must select DC`);
}
globalThis.location = { search: '?city=nyc' };
assert.equal(cityFromQuery(), 'manhattan');
delete globalThis.location;

// Picker shows the real credits for Open DC and its data licences.
const picker = read('src/components/CitySelect.tsx');
assert.match(picker, /https:\/\/github\.com\/gregmiller00\/open-dc/, 'Open DC credit link missing');
assert.match(picker, /OpenStreetMap contributors, DC OCTO \(CC BY 4\.0\)/, 'map data licence missing');

// Provider over a stand-in bridge (real module).
const { WashingtonDcCity, DC_SPAWN, DC_WATER_Y, DC_FRAME_PATH, loadWashingtonDcCity } = await importTs(
  'src/world/WashingtonDcCity.ts',
  (s) => s.replace(/import\.meta\.env/g, '({ BASE_URL: "/" })'),
);
let ground = { height: 3.758, type: 'ROAD' };
const bridge = {
  ready: true,
  mode: 'auto',
  setQuality() {},
  groundAt: () => ground,
  isWaterAt: (x) => x < 0,
  roofAt: (x) => (x === 312 ? 44.5 : NaN),
  inside: () => false,
  resolveVehicle: (p, _r, _y0, _y1, out) => {
    p.x += 1;
    out.nx = 1;
    out.nz = 0;
    return true;
  },
  queryObstaclesNear: (_x, _z, outProps, outBarriers) => {
    outProps.length = 0;
    outBarriers.length = 0;
  },
  districtName: () => 'PENNSYLVANIA AVENUE NW — AT 13TH STREET',
  stats: () => ({}),
};
const world = new WashingtonDcCity(bridge);
assert.equal(DC_FRAME_PATH, 'dc/index.html');
assert.equal(world.waterY, DC_WATER_Y);
assert.equal(world.spawn.x, DC_SPAWN.x);
assert.equal(world.spawn.z, DC_SPAWN.z);
assert.equal(world.spawn.y, 3.758);
assert.ok(Math.abs(world.spawn.heading + DC_SPAWN.yaw) < 1e-12, 'open-dc yaw must map to game heading');
assert.equal(world.minimap.image, '/dc/ui/map/all.webp');
assert.deepEqual(
  [world.minimap.x0, world.minimap.z0, world.minimap.x1, world.minimap.z1],
  [-3328, -3328, 4096, 2048],
);
assert.equal(world.groundAt(1, 2, 3).height, 3.758);
ground = { height: NaN, type: 'ROAD' };
assert.deepEqual(world.groundAt(1, 2, 3), { height: 0, type: 'ROAD' });
assert.equal(world.roofAt(312, 0, 100), 44.5);
assert.equal(world.roofAt(1, 0, 100), -Infinity);
assert.equal(world.isWaterAt(-1, 0), true);
assert.equal(world.isWaterAt(1, 0), false);
assert.equal(world.getDistrictName(0, 0), 'PENNSYLVANIA AVENUE NW — AT 13TH STREET');
const p = { x: 5, z: 6 };
const out = { nx: 0, nz: 0 };
assert.equal(world.resolveVehicle(p, 1.15, 3, 4, out), true);
assert.deepEqual([p.x, out.nx], [6, 1]);
const props = [{}];
const barriers = [{}];
world.queryObstaclesNear(0, 0, props, barriers);
assert.equal(props.length + barriers.length, 0);
world.breakProp({});
world.resetBrokenProps();
world.update(0.016);

// Loader handshake with a stand-in iframe window.
const readyWin = {
  __dcBoot: { stage: 'ready', text: 'Ready', fraction: 1, ready: true, error: null, tier: 'low' },
  __dc: bridge,
};
const progress = [];
const loaded = await loadWashingtonDcCity(readyWin, (text, f) => progress.push([text, f]), () => false);
assert.ok(loaded instanceof WashingtonDcCity);
assert.deepEqual(progress.at(-1), ['Ready', 1]);
await assert.rejects(
  () => loadWashingtonDcCity({ __dcBoot: { ...readyWin.__dcBoot, ready: false, error: 'tile server failed' } }, () => {}, () => false),
  /tile server failed/,
);
assert.equal(await loadWashingtonDcCity(readyWin, () => {}, () => true), null);

// Built site: entry, bridge script, licences and data used by the city.
const html = read('public/dc/index.html');
assert.match(html, /<script src="\.\.\/game-fault\.js"><\/script>/, 'DC entry must install the fault handler');
assert.match(html, /<script type="module" src="app\.js"><\/script>/, 'DC entry must load the bundled app');
assert.doesNotMatch(html, /<div id="ui"/, 'DC entry must not include the open-dc UI overlay');
assert.ok(exists('public/dc/app.js'), 'DC bundle missing');
for (const file of ['LICENSE', 'DATA_LICENSES.md', 'THIRD_PARTY_NOTICES.txt']) {
  assert.ok(exists(`public/dc/${file}`), `DC licence file missing: ${file}`);
}
for (const dir of ['ground', 'bld', 'bldfar', 'signs', 'props', 'landmarks']) {
  assert.ok(exists(`public/dc/data/${dir}/index.json`), `DC data index missing: ${dir}`);
}
for (const file of ['terrain.bin', 'waterdepth.bin', 'bldrec.bin', 'bikeway.bin', 'nav/decks.bin', 'groundfar/mesh.bin', 'groundfar/macro.webp', 'groundfar/canopy.webp']) {
  assert.ok(exists(`public/dc/data/${file}`), `DC data file missing: ${file}`);
}
assert.ok(exists('public/dc/ui/map/all.webp'), 'DC map image missing');

// Every listed landmark LOD must exist; a missing file would show an error in the game.
const landmarks = JSON.parse(read('public/dc/data/landmarks/index.json'));
const entries = Array.isArray(landmarks) ? landmarks : landmarks.landmarks || landmarks.items || [];
assert.ok(entries.length > 100, 'DC landmark index looks empty');
let missing = 0;
for (const entry of entries) {
  if (!entry || !entry.id || entry.id === '_test') continue;
  for (const lod of ['0', '1', '2', 'c']) {
    if (!exists(`public/dc/data/landmarks/${entry.id}.${lod}.bin`)) missing++;
  }
}
assert.equal(missing, 0, 'DC landmark LOD files are missing');

// Streaming cache header for the large DC data and map files.
const vercel = JSON.parse(read('vercel.json'));
const rules = JSON.stringify(vercel.headers || []);
assert.match(rules, /\/dc\/\(data\|ui\)\//, 'DC data should have a cache header');

console.log(`dc-city: provider, loader, aliases, picker credit, built site and ${entries.length} landmark sets checked`);
