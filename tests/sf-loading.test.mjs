import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

// Execute the actual async loader with an expired clock; it must not report an unfinished city ready.
const source = fs.readFileSync(new URL('../src/world/SanFranciscoCity.ts', import.meta.url), 'utf8');
const loader = source.slice(source.indexOf('export async function loadSanFranciscoCity('));
const { outputText } = ts.transpileModule(`let ticks = 0;
const performance = { now: () => ticks++ * 300001 };
${loader}`, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { loadSanFranciscoCity } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const progress = [];
await assert.rejects(loadSanFranciscoCity({ scoot: { ctx: { world: {} } } }, text => progress.push(text), () => false), /timed out/);
assert.ok(!progress.includes('Ready'), 'unfinished streets must remain behind the loading screen');
assert.equal(await loadSanFranciscoCity({}, () => {}, () => true), null, 'disposed loaders should stop quietly');
console.log('sf-loading: timeout and cancellation passed');
