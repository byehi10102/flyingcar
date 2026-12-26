// Exercise the gates from the patched checkout without constructing a GPU device.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const source = (file) => readFileSync(join(process.argv[2], 'src', file), 'utf8');
const device = source('shared/device.ts');
const simulation = source('app/simulation.ts');
const world = source('app/world.ts');
const cast = source('app/cast.ts');
function capture(text, pattern) {
  const match = text.match(pattern);
  assert.ok(match, `Missing source expression: ${pattern}`);
  return match[1];
}
const cityOnly = new Function('location', `return ${capture(device, /export const CITY_ONLY = ([^;]+);/)}`);
assert.equal(cityOnly(undefined), false);
assert.equal(cityOnly({ search: '?ui=0&mode=fly' }), false);
assert.equal(cityOnly({ search: '?cityOnly=0' }), false);
assert.equal(cityOnly({ search: '?cityOnly=1' }), true);

const sound = new Function('CITY_ONLY', 'createSoundscape', `return ${capture(simulation, /this\.sound = ([^;]+);/)}`);
const far = new Function('CITY_ONLY', `return ${capture(world, /if \(([^()]+)\) \{ this\.farTraffic = new FarTraffic/)}`);
const skipKernel = new Function('CITY_ONLY', 'n', `return ${capture(cast, /for \(const n in KERNELS\) \{ if \((.*?)\) continue;/)}`);
const skipMaterial = new Function('CITY_ONLY', 'p', `return ${capture(cast, /for \(const p of parts\(rooms\)\) \{ if \((.*?)\) continue;/)}`);
for (const mode of [true, false]) {
  let calls = 0;
  sound(mode, () => calls++);
  assert.equal(calls, mode ? 0 : 1);
  assert.equal(Boolean(far.call({ sim: { far: {} } }, mode)), !mode);
  assert.equal(Boolean(far.call({ sim: null }, mode)), false);
  for (const name of ['FarPlace', 'FarLamps', 'Skinning', 'Gestures', 'boardGlow']) {
    assert.equal(skipKernel(mode, name), mode && ['FarPlace', 'FarLamps'].includes(name));
  }
  for (const name of ['FarCar', 'FarBox', 'FarShade', 'FarPool', 'FarGlow', 'FarTrees', 'Ground', 'Crowd']) {
    assert.equal(skipMaterial(mode, { name }), mode && !['FarTrees', 'Ground', 'Crowd'].includes(name));
  }
}

const scale = capture(simulation, /w\.renderer\.scale = ([^;]+); w\.renderer\.base = this\.quality\.pixels; w\.renderer\.output = this\.quality\.output;/);
const js = ts.transpile(`function scale() { return ${scale}; }`);
const readScale = new Function('globalThis', `${js}; return scale.call(this);`);
for (const [input, expected] of [[undefined, 1], [0.5, 0.92], [0.95, 0.95], [2, 1], [NaN, 1]]) {
  assert.equal(readScale.call({ quality: { scale: 0.8 } }, { __aeroMotionScale: input }), 0.8 * expected);
}
console.log('Toronto city-only startup gates and render scale passed');
