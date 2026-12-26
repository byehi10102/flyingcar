import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const mobile = read('src/components/MobileControls.tsx');
assert.match(mobile, /Math\.hypot\(rawX, rawY\)/, 'joystick must support diagonal input');
assert.doesNotMatch(mobile, /const horizontal = Math\.abs\(rawX\) >= Math\.abs\(rawY\)/, 'joystick must not snap to one axis');
assert.match(mobile, /--mc-stick/, 'mobile controls must scale with the viewport');

const app = read('src/App.tsx');
assert.match(app, /setCityQuery\(id\)/, 'selecting a city must persist it in the URL');
assert.match(app, /handleBackToCitySelect/, 'loading screen must offer a way back to the picker');
assert.match(app, /loadAttempt/, 'retry must remount the embedded city iframe');
const readyGuard = app.match(/if \(disposed\) return;\s+if \(!siteReady\) throw new Error\('[^']+'\);/);
assert.ok(readyGuard, 'Manhattan must guard the handoff after its loading deadline');
const handoff = new Function('disposed', 'siteReady', `${readyGuard[0]} return 'ready';`);
assert.equal(handoff(true, false), undefined);
assert.throws(() => handoff(false, false), /Manhattan timed out/);
assert.equal(handoff(false, true), 'ready');
const failureGuard = app.match(/const siteMessage = sw\?\.document\.getElementById\('stopped'\)[\s\S]+?\n              }/);
assert.ok(failureGuard, 'Manhattan must surface its embedded startup error');
let cancelled = false;
const checkFailure = new Function('sw', 'cancelAnimationFrame', 'rafWait', failureGuard[0]);
assert.throws(() => checkFailure({document:{getElementById:()=>({textContent:'This browser is too old for the city.'})}}, () => { cancelled = true; }, 1), /browser is too old/);
assert.ok(cancelled, 'failed startup must stop the camera wait loop');
checkFailure({document:{getElementById:()=>null}}, () => {}, 1);

const loading = read('src/components/LoadingCar3D.tsx');
assert.match(loading, /Choose another city/, 'error state must let the user leave the loading screen');

const toronto = read('src/world/TorontoCity.ts');
assert.match(toronto, /toronto\/index\.html\?ui=0&mode=fly/, 'Toronto must load the toronto-simulator build');
assert.doesNotMatch(toronto, /device=computer/, 'Toronto must let the engine detect phones (LEAN mode) instead of forcing desktop');
assert.match(toronto, /__sim/, 'Toronto loader must read the engine state (__sim)');
assert.match(toronto, /collider\.move\(/, 'Toronto physics must query the engine collider');

// iPhone/iPad: BikeNYC switches to its `phone` tier, which needs the phone/* assets mirrored.
const bikeHtml = read('public/bikenyc/index.html');
const manStart = bikeHtml.indexOf('{', bikeHtml.indexOf('globalThis.__fwFiles'));
let depth = 0, end = manStart, inStr = null, esc = false;
for (; end < bikeHtml.length; end++) {
  const c = bikeHtml[end];
  if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === inStr) inStr = null; continue; }
  if (c === '"' || c === "'") { inStr = c; continue; }
  if (c === '{') depth++;
  else if (c === '}' && --depth === 0) { end++; break; }
}
const bikeFiles = JSON.parse(bikeHtml.slice(manStart, end));
const missingPhone = Object.keys(bikeFiles).filter(
  (k) => k.startsWith('phone/') && !fs.existsSync(path.join(root, 'public/bikenyc', String(bikeFiles[k][0]).replace(/^\.\//, '')))
);
assert.equal(missingPhone.length, 0, `BikeNYC phone-tier assets missing (${missingPhone.length}) — iPhones/iPads need them`);

// San Francisco must not force high quality on phones/tablets; the site picks low + slim there.
const sfSrc = read('src/world/SanFranciscoCity.ts');
assert.doesNotMatch(sfSrc, /&q=high/, 'SF must let the site choose low quality on phones');
assert.match(sfSrc, /isHandheldDevice\(\)/, 'SF must keep its lighter streaming band on phones');

// Quality settings bar: Auto by default, live hooks for every city engine.
const quality = read('src/quality.ts');
assert.match(quality, /'auto' \| 'performance' \| 'balanced' \| 'ultra'/, 'quality settings must offer Auto/Performance/Balanced/Ultra');
assert.match(quality, /return 'auto'/, 'Auto must be the default quality');
assert.match(quality, /aero\.quality/, 'quality choice must persist across sessions');
assert.match(quality, /setQuality\?\.\(q\)/, 'Toronto quality hook missing');
assert.match(quality, /current !== q/, 'Toronto Auto must not reset an already-auto quality ladder');
assert.match(quality, /governor/, 'San Francisco quality hook missing');
assert.match(quality, /__siteCtx\?\.quality/, 'Manhattan quality hook missing');
assert.match(app, /applySiteQuality\(/, 'App must apply quality changes to the embedded city');
assert.match(app, /SettingsBar|onQualityChange/, 'App must expose the quality settings bar');
assert.ok(fs.existsSync(path.join(root, 'src/components/SettingsBar.tsx')), 'SettingsBar component missing');

// Loading screen: 2D animated stage, city name, error recovery.
assert.match(loading, /ld-stage/, 'loading screen must keep its 2D animated stage');
assert.match(loading, /cityName/, 'loading screen must show the selected city');
assert.match(loading, /id="ldBody"|id="ldScan"|url\(#ldBody\)/, 'loading car artwork missing');

const manhattan = read('src/world/ManhattanCity.ts');
assert.match(manhattan, /inner\.queryObstaclesNear\(x, z, localProps, outBarriers\)/, 'embedded Manhattan must keep bridge barrier colliders');

console.log('city-flow: mobile diagonals, scaling, URL persistence and loading recovery checked');
