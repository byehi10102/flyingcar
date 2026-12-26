import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/quality.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { applySiteQuality } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const calls = [];
const sim = { state: { quality: 'auto' }, setQuality(q) { calls.push(q); this.state.quality = q; } };
applySiteQuality('toronto', { __sim: sim }, 'auto');
assert.deepEqual(calls, [], 'ready Auto must retain calibration and reconstruction');
for (const q of ['ultra', 'balanced', 'performance', 'auto']) {
  applySiteQuality('toronto', { __sim: sim }, q);
  applySiteQuality('toronto', { __sim: sim }, q);
}
assert.deepEqual(calls, ['ultra', 'balanced', 'performance', 'auto'], 'only actual setting changes should reset Toronto');
applySiteQuality('toronto', null, 'auto');
applySiteQuality('toronto', {}, 'ultra');
const unknown = [];
applySiteQuality('toronto', { __sim: { setQuality: q => unknown.push(q) } }, 'auto');
assert.deepEqual(unknown, ['auto'], 'unknown engine state must receive the requested setting');
console.log('quality: Toronto transitions and reconstruction preservation passed');
