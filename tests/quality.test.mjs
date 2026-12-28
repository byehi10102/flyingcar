import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/quality.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { applySiteQuality, applyMotionQuality, motionResolutionScale } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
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

assert.equal(motionResolutionScale(110, false, 1), 1);
assert.equal(motionResolutionScale(170, true, 1), 1);
assert.equal(motionResolutionScale(180, false, 1), 0.92);
assert.equal(motionResolutionScale(260, true, 1), 0.92);
assert.equal(motionResolutionScale(0, false, 0.92), 1);
assert.equal(motionResolutionScale(NaN, false, 0.92), 1);
assert.equal(motionResolutionScale(140, false, 1), 1, 'small threshold oscillations do not resize');
const sf = { scoot: { ctx: { governor: { burn: 1.25, pick() {} } } } };
const ny = { __siteCtx: { quality: { ratio: 1.5 } }, dispatchEvent() {} };
for (let i = 0; i < 100; i++) {
  applyMotionQuality('sf', sf, 0.92); applyMotionQuality('sf', sf, 1);
  applyMotionQuality('manhattan', ny, 0.92); applyMotionQuality('manhattan', ny, 1);
}
assert.ok(Math.abs(sf.scoot.ctx.governor.burn - 1.25) < 1e-10);
assert.ok(Math.abs(ny.__siteCtx.quality.ratio - 1.5) < 1e-10);
applyMotionQuality('manhattan', ny, 0.92);
applySiteQuality('manhattan', ny, 'balanced');
assert.equal(ny.__siteCtx.quality.ratio, 0.92);
applyMotionQuality('manhattan', ny, 1);
assert.equal(ny.__siteCtx.quality.ratio, 1);
const tor = { __sim: sim };
const before = calls.length;
applyMotionQuality('toronto', tor, 0.92);
assert.equal(tor.__aeroMotionScale, 0.92);
assert.equal(calls.length, before, 'motion must not reset Toronto quality');
// Washington, D.C.: window.__dc.setQuality is called only when the setting really changes; motion never resets it.
const dcCalls = [];
const dc = { __dc: { mode: 'auto', setQuality(q) { dcCalls.push(q); this.mode = q; } } };
for (const q of ['ultra', 'balanced', 'performance', 'auto', 'auto', 'performance']) applySiteQuality('dc', dc, q);
assert.deepEqual(dcCalls, ['ultra', 'balanced', 'performance', 'auto', 'performance']);
applySiteQuality('dc', {}, 'balanced');
applySiteQuality('dc', null, 'auto');
applyMotionQuality('dc', dc, 0.92);
assert.equal(dc.__aeroMotionScale, 0.92);
assert.deepEqual(dcCalls, ['ultra', 'balanced', 'performance', 'auto', 'performance'], 'motion must not reset DC quality');
console.log('quality: bounded motion scaling, hysteresis and full-quality recovery passed');
