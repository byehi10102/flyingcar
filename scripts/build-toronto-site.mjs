#!/usr/bin/env node
/**
 * Rebuilds public/toronto from the real Toronto city model:
 *   https://github.com/hhaidar/toronto-simulator
 * pinned at the commit in scripts/toronto-simulator-pin.txt.
 *
 * Usage:
 *   node scripts/build-toronto-site.mjs <path-to-toronto-simulator-checkout>
 *   (or set TORONTO_SIMULATOR_DIR)
 *
 * Needs Bun (https://bun.sh) on PATH. The only changes made to the upstream source are two small
 * hooks (scripts/toronto-simulator-extcam.patch): the camera hook in src/app/player.ts (when
 * window.__extCam is set, fly mode uses this game's chase camera) and `window.__torBoot = sim`
 * in src/main.ts so the game's loading screen can show the engine's real loading progress.
 * Everything else in public/toronto is the unmodified production build of that repository,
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

// 2. Build the site with Bun.
const run = (args, cwd) => {
  const r = spawnSync('bun', args, { cwd, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
if (!existsSync(join(src, 'node_modules'))) run(['install'], src);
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
if (!/\.\/f\/main\.[0-9a-f]+\.js/.test(html)) {
  console.error('public/toronto/index.html does not reference ./f/main.<hash>.js');
  process.exit(1);
}
console.log(`public/toronto rebuilt from ${src}`);
