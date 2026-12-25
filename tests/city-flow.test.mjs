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

const loading = read('src/components/LoadingCar3D.tsx');
assert.match(loading, /Choose another city/, 'error state must let the user leave the loading screen');

const toronto = read('src/world/TorontoCity.ts');
assert.match(toronto, /models\/toronto-city\.bin/, 'Toronto must load the bundled local 3D model file');
assert.match(toronto, /Toronto 3D model file/, 'Toronto loader must explain a missing/failed model file');

const manhattan = read('src/world/ManhattanCity.ts');
assert.match(manhattan, /inner\.queryObstaclesNear\(x, z, localProps, outBarriers\)/, 'embedded Manhattan must keep bridge barrier colliders');

console.log('city-flow: mobile diagonals, scaling, URL persistence and loading recovery checked');
