#!/usr/bin/env node
/**
 * Rebuilds public/toronto from the real Toronto city model:
 *   https://github.com/hhaidar/toronto-simulator
 * pinned at the commit in scripts/toronto-simulator-pin.txt.
 *
 * Usage:
 *   node scripts/build-toronto-site.mjs <path-to-toronto-simulator-checkout> [--patch-only]
 *   (or set TORONTO_SIMULATOR_DIR)
 *
 * Needs Bun (https://bun.sh) on PATH. Local changes synchronize the external camera/player,
 * expose loading progress, preserve desktop city detail in Auto/Balanced, bake procedural
 * facades into spatial tiles for city-only streaming, and skip unused far systems.
 * These changes are recorded in scripts/toronto-simulator-extcam.patch.
 * The city model and assets are the upstream production build,
 * including its data, textures, workers and licence files.
 */
import { existsSync, rmSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(repo, 'public', 'toronto');
const srcArg = process.argv[2] ?? process.env.TORONTO_SIMULATOR_DIR;
if (!srcArg) {
  console.error('Usage: node scripts/build-toronto-site.mjs <path-to-toronto-simulator-checkout>');
  process.exit(1);
}
const src = resolve(srcArg);
if (!existsSync(join(src, 'src', 'app', 'player.ts')) || !existsSync(join(src, 'tools', 'build.ts'))) {
  console.error(`Not a toronto-simulator checkout: ${src}`);
  process.exit(1);
}

// 1. Camera hook: let this game's chase camera drive the site's fly camera.
const playerPath = join(src, 'src', 'app', 'player.ts');
let player = readFileSync(playerPath, 'utf8');
if (!player.includes('__extCam')) {
  const before = "if (this.mode === 'fly') { cam.setPosition(this.x, this.y, this.z); cam.setEulerAngles((this.pitch * 180) / Math.PI, (this.yaw * 180) / Math.PI, 0); return; }";
  const after = [
    "if (this.mode === 'fly') {",
    "      // AERO-V12 patch: the game's chase camera can drive the free camera (fly mode) from outside.",
    "      const ext = (globalThis as unknown as { __extCam?: { x: number; y: number; z: number; yaw: number; pitch: number } }).__extCam;",
    "      if (ext) { cam.setPosition(ext.x, ext.y, ext.z); cam.setEulerAngles((ext.pitch * 180) / Math.PI, (ext.yaw * 180) / Math.PI, 0); return; }",
    "      cam.setPosition(this.x, this.y, this.z); cam.setEulerAngles((this.pitch * 180) / Math.PI, (this.yaw * 180) / Math.PI, 0); return;",
    '    }',
  ].join('\n');
  if (!player.includes(before)) {
    console.error('src/app/player.ts changed upstream: apply scripts/toronto-simulator-extcam.patch by hand, then rerun.');
    process.exit(1);
  }
  writeFileSync(playerPath, player.replace(before, after));
  console.log('patched src/app/player.ts (__extCam camera hook)');
}
// Keep streaming orientation and player-dependent systems aligned with the chase camera.
player = readFileSync(playerPath, 'utf8');
const cameraOnly = 'if (ext) { cam.setPosition(ext.x, ext.y, ext.z);';
const cameraAndPlayer = 'if (ext) { this.x = ext.x; this.y = ext.y; this.z = ext.z; this.yaw = ext.yaw; this.pitch = ext.pitch; cam.setPosition(ext.x, ext.y, ext.z);';
if (!player.includes(cameraAndPlayer)) {
  if (!player.includes(cameraOnly)) throw new Error('Toronto external camera hook changed upstream');
  writeFileSync(playerPath, player.replace(cameraOnly, cameraAndPlayer));
}
function patchSource(file, edits) {
  const path = join(src, 'src', file);
  const initial = readFileSync(path, 'utf8');
  let text = initial;
  for (const [before, after] of edits) {
    const needle = text.includes(after) ? after : before;
    if (!text.includes(needle) || text.indexOf(needle) !== text.lastIndexOf(needle)) {
      throw new Error(`Unexpected Toronto source in ${file}: ${before}`);
    }
    if (needle === before) text = text.replace(before, () => after);
  }
  if (text !== initial) writeFileSync(path, text);
}

patchSource('shared/device.ts', [[
  'const asked = KINDS.find',
  "export const CITY_ONLY = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('cityOnly') === '1';\nconst asked = KINDS.find",
]]);
patchSource('app/simulation.ts', [
  ["import { fetchCity, World }", "import { CITY_ONLY } from '../shared/device.ts';\nimport { fetchCity, World }"],
  ['else p.apply(cam); D.apply(cam, dt);', 'else { p.apply(cam); yaw = p.yaw; pitch = p.pitch; } D.apply(cam, dt);'],
  ['this.sound = createSoundscape();', 'this.sound = CITY_ONLY ? null : createSoundscape();'],
  ['w.renderer.scale = this.quality.scale;', 'w.renderer.scale = this.quality.scale * Math.min(1, Math.max(0.92, Number((globalThis as unknown as { __aeroMotionScale?: number }).__aeroMotionScale) || 1));'],
]);
patchSource('app/world.ts', [
  ["import { DEVICE, LEAN }", "import { CITY_ONLY, DEVICE, LEAN }"],
  ['if (this.sim?.far) { this.farTraffic', 'if (!CITY_ONLY && this.sim?.far) { this.farTraffic'],
]);
cpSync(join(repo, 'scripts', 'toronto-facade-stream.ts'), join(src, 'src/world/aero-facade-stream.ts'));
const bakeMarker = '/** What the page asks a worker for:';
const bakeEntry = readFileSync(join(repo, 'scripts/toronto-bake-entry.txt'), 'utf8').trim();
patchSource('workers/site.ts', [[bakeMarker, `${bakeEntry}\n\n${bakeMarker}`]]);
// The worker still makes collision/ray/material records in their original order. The render-only
// vertex and index streams have been baked, so avoid allocating and transferring them at startup.
patchSource('world/city.ts', [
  ['/** start from this height field', 'bakedFacades?: boolean; /** start from this height field'],
  ['if (!part) parts.set(key, (part = { p: [], i: [] }));', `if (!part) {
      if (key >= 0 && opts.bakedFacades) part = omitted;
      else parts.set(key, (part = { p: [], i: [] }));
    }`],
  ['const parts = new Map<number,', 'const sink: number[] = []; sink.push = () => 0;\n  const omitted = { p: sink, i: sink };\n  const parts = new Map<number,'],
]);
patchSource('workers/site.ts', [
  ['shares: readonly MessagePort[] = []): Promise<void>', 'shares: readonly MessagePort[] = [], bakedFacades = false): Promise<void>'],
  ['buildCity(buildings, prims, { height, skip:', 'buildCity(buildings, prims, { height, bakedFacades, skip:'],
  ['page: string; all: boolean; lean: boolean; shares:', 'page: string; all: boolean; lean: boolean; bakedFacades?: boolean; shares:'],
  ['build(o.all, tell, o.lean, o.shares)', 'build(o.all, tell, o.lean, o.shares, o.bakedFacades)'],
]);
patchSource('app/jobs.ts', [
  ["import { LEAN, withDevice }", "import { CITY_ONLY, LEAN, withDevice }"],
  ['start({ page, all, lean: LEAN, shares:', 'start({ page, all, lean: LEAN, bakedFacades: CITY_ONLY, shares:'],
]);
const renderPath = join(src, 'src/world/city-render.ts');
if (!readFileSync(renderPath, 'utf8').includes('const files: FacadeFile[]')) {
patchSource('world/city-render.ts', [
  ["import type { CityData }", "import { FacadeStream } from './aero-facade-stream.ts';\nimport { CITY_ONLY, LEAN } from '../shared/device.ts';\nimport { whereabouts } from '../render/late.ts';\nimport type { CityData }"],
  ['Promise<{ list: pc.MeshInstance[];', 'Promise<{ update?: (cam: {x:number;y:number;z:number}) => void; list: pc.MeshInstance[];'],
  ['await each(city.chunks, (c) => {', "const draw = (c: CityData['chunks'][number]) => {"],
  ['mi.cull = true; list.push(mi);', `mi.cull = true; return mi;
  };
  const stream = CITY_ONLY ? new FacadeStream(LEAN ? 950 : 1900,
    c => { const mi = draw(c); r.gLayer.addMeshInstances([mi], true); return mi; },
    mi => { r.gLayer.removeMeshInstances([mi], true); mi.destroy(); }) : undefined;
  if (stream) device.once('destroy', () => stream.stop());
  await each(city.chunks, c => {
    if (stream && !c.far) stream.remember(c); else list.push(draw(c));`],
  ['return { list, walls: near };', 'if (stream) await stream.spawn(whereabouts());\n  return { list, walls: near, update: stream && (cam => stream.update(cam)) };'],
]);
patchSource('world/city-render.ts', [
  ["import { FacadeStream }", "import { at } from '../shared/at.ts';\nimport { FacadeStream, type FacadeFile }"],
  ['if (stream) await stream.spawn(whereabouts());', `if (stream) {
    // A main-thread worker fallback can supply local chunks; never render both sources.
    if (!city.chunks.some(c => !c.far)) {
      const response = await fetch(at('/facades/' + (LEAN ? 'phone' : 'desktop') + '/index.json'));
      if (!response.ok) throw Error('Toronto facade index could not load');
      const files: FacadeFile[] = await response.json();
      for (const f of files) stream.file({ ...f, path: at(f.path) });
    }
    await stream.spawn(whereabouts());
  }`],
]);
}
patchSource('app/world.ts', [
  ['export class World {', 'export class World {\n  private updateFacadeCircle?: (cam: {x:number;y:number;z:number}) => void;'],
  ['const { walls } = await addCity', 'const { walls, update: updateFacadeCircle } = await addCity'],
  ['this.staticTriangles = this.city.chunks.reduce', 'this.updateFacadeCircle = updateFacadeCircle;\n    this.staticTriangles = this.city.chunks.reduce'],
  ['this.setSeason(env.season); this.night = env.night;', 'this.updateFacadeCircle?.(cam);\n    this.setSeason(env.season); this.night = env.night;'],
]);
// castAhead precompiles these even without a FarTraffic instance. FarTrees is city geometry.
patchSource('app/cast.ts', [
  ["import { LEAN } from '../shared/device.ts';", "import { CITY_ONLY, LEAN } from '../shared/device.ts';"],
  ['for (const n in KERNELS) kernelAhead(device, n, KERNELS[n]!);', "for (const n in KERNELS) { if (CITY_ONLY && (n === 'FarPlace' || n === 'FarLamps')) continue; kernelAhead(device, n, KERNELS[n]!); }"],
  ['for (const p of parts(rooms)) { await breathe();', "for (const p of parts(rooms)) { if (CITY_ONLY && ['FarCar', 'FarBox', 'FarShade', 'FarPool', 'FarGlow'].includes(p.name)) continue; await breathe();"],
]);
// Desktop Auto favors building detail over 60 FPS; keep upstream phone memory caps.
const qualityPath = join(src, 'src', 'app', 'quality.ts');
let quality = readFileSync(qualityPath, 'utf8');
for (const [before, after] of [
  ["LEAN ? SMALL : { auto: { min: 0, max: 10, start: 7 }", "LEAN ? SMALL : { auto: { min: 6, max: 10, start: 7 }"],
  ['balanced: { min: 0, max: 6, start: 6 }', 'balanced: { min: 6, max: 6, start: 6 }'],
  ['Math.min(LADDER.length - 1, Math.max(0, Math.round(rung)))', 'Math.min(this.preset.max, Math.max(this.preset.min, Math.round(rung)))'],
  ["this.step = id === 'auto' ? this.first : PRESETS[id].start;", "this.step = Math.min(PRESETS[id].max, Math.max(PRESETS[id].min, id === 'auto' ? this.first : PRESETS[id].start));"],
]) {
  if (quality.includes(after)) continue;
  if (!quality.includes(before)) throw new Error('Toronto quality ladder changed upstream');
  quality = quality.replace(before, after);
}
writeFileSync(qualityPath, quality);
const check = spawnSync(process.execPath, [join(repo, 'tests', 'toronto-quality.test.mjs'), qualityPath], { stdio: 'inherit' });
if (check.status !== 0) process.exit(check.status ?? 1);

// 1b. Progress hook: expose the simulator while it loads so the loader can read its progress.
const mainPath = join(src, 'src', 'main.ts');
let mainSrc = readFileSync(mainPath, 'utf8');
if (!mainSrc.includes('__torBoot')) {
  const re = /^([ \t]*const canvas = .*?sim = new Simulation\([^\n]*\n)/m;
  if (!re.test(mainSrc)) {
    console.error('src/main.ts changed upstream: add the __torBoot progress hook by hand, then rerun.');
    process.exit(1);
  }
  mainSrc = mainSrc.replace(re, (line) => line + "  // AERO-V12 patch: the host game reads loading progress from this object.\n  (window as unknown as { __torBoot?: unknown }).__torBoot = sim;\n");
  writeFileSync(mainPath, mainSrc);
  console.log('patched src/main.ts (__torBoot progress hook)');
}

const startupCheck = spawnSync(process.execPath, [join(repo, 'tests', 'toronto-city-startup.test.mjs'), src], { stdio: 'inherit' });
if (startupCheck.status !== 0) process.exit(startupCheck.status ?? 1);
if (process.argv[3] === '--patch-only') process.exit(0);

// 2. Build the site with Bun.
const run = (args, cwd) => {
  const r = spawnSync('bun', args, { cwd, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
if (!existsSync(join(src, 'node_modules'))) run(['install'], src);
for (const tier of ['desktop', 'phone']) run([`"${join(repo, 'scripts/bake-toronto-facades.mjs')}"`, `"${src}"`, tier], src);
run(['run', 'build'], src);

// 3. Swap the fresh build into public/toronto.
const dist = join(src, 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('Build produced no dist/index.html');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });

// 4. Self-check: the entry page must load a hashed main bundle from ./f/.
const html = readFileSync(join(out, 'index.html'), 'utf8');
writeFileSync(join(out, 'index.html'), html.replace('<head>', '<head><script src="../game-fault.js"></script>'));
if (!/\.\/f\/main\.[0-9a-f]+\.js/.test(html)) {
  console.error('public/toronto/index.html does not reference ./f/main.<hash>.js');
  process.exit(1);
}
console.log(`public/toronto rebuilt from ${src}`);
