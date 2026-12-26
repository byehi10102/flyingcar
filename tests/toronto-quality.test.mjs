// Called by build-toronto-site.mjs against the patched upstream source before bundling.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs.readFileSync(process.argv[2], 'utf8');
for (const handheld of [false, true]) {
  const code = source.replace("import { LEAN } from '../shared/device.ts';", `const LEAN = ${handheld};`);
  const { outputText } = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.ESNext } });
  const { Quality } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
  const q = new Quality();
  q.begin(0);
  assert.equal(q.rung, handheld ? 0 : 6, 'cached low rung respects the device floor');
  for (const mode of ['auto', 'balanced', 'performance', 'ultra', 'auto']) {
    q.set(mode);
    for (let i = 0; i < 1800; i++) {
      q.update(40, 50, 0.05, 3);
      assert.ok(q.rung >= q.preset.min && q.rung <= q.preset.max, `${mode} exceeded device bounds`);
      if (!handheld && ['auto', 'balanced'].includes(mode)) assert.ok(q.lod <= 1, 'desktop city detail degraded');
    }
  }
  // A saved Performance setting can cause begin() to run before returning to Auto.
  q.set('performance'); q.begin(0); q.set('auto');
  assert.ok(q.rung >= q.preset.min && q.rung <= q.preset.max);
  if (handheld) assert.equal(q.preset.max, 3, 'phone memory cap must remain intact');
}
console.log('toronto-quality: cached settings, sustained load, mode changes and phone caps passed');
