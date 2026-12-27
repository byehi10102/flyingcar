import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

// Unit checks for the hidden City Auditor's static detectors (src/audit/detectors.ts).
// The browser-only controller/UI is exercised by the headless audit smoke run, not here.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const compiled = buildSync({
  stdin: { contents: `export * from './src/audit/detectors.ts';`, resolveDir: root },
  bundle: true, write: false, platform: 'node', format: 'cjs',
}).outputFiles[0].text;
const mod = { exports: {} };
new Function('require', 'module', 'exports', compiled)(createRequire(import.meta.url), mod, mod.exports);
const { auditRoadBumps, auditMultiLevel, SegIndex, hashId, pointAlong, nearestOnEdge } = mod.exports;

function makeRoad(id, pts, half = 5, elevated = false, levelAt = () => null) {
  let len = 0;
  const at = new Float32Array(pts.length / 2);
  for (let i = 1; i < pts.length / 2; i++) {
    len += Math.hypot(pts[i * 2] - pts[(i - 1) * 2], pts[i * 2 + 1] - pts[(i - 1) * 2 + 1]);
    at[i] = len;
  }
  return {
    id, name: 'Test Street', cls: 'residential', pts: Float32Array.from(pts), at, len,
    halfL: half, halfR: half, half, walk: 2, lanes: 2, bridge: false, tunnel: false, elevated,
    nodeA: 'a', nodeB: 'b', levelAt,
  };
}
function makeSite({ edges, groundAt, collide = () => false, inside = () => false }) {
  return {
    city: 'manhattan', edges, buildings: [], props: [], hunting: false,
    groundAt, inside, collide, edgeName: () => 'TEST STREET',
    spawn: { x: 0, y: 0, z: 0, heading: 0 }, note: 'mock',
  };
}

// Geometry helpers.
assert.equal(pointAlong(makeRoad('e', [0, 0, 100, 0]), 25).x, 25);
assert.equal(nearestOnEdge(makeRoad('e', [0, 0, 100, 0]), 30, 4).d, 4);
assert.notEqual(hashId('road-bump', 'x', 1, 2), hashId('road-bump', 'x', 1, 3));
assert.equal(hashId('a', 1), hashId('a', 1));

// A genuine, smoothly curved hill is NOT a deformity: 30-50 m smoothing leaves no <8 m spike
// and the grade change over 6 m is gradual.
{
  const hill = (x) => 40 - 0.0015 * (x - 60) ** 2;
  const site = makeSite({
    edges: [makeRoad('hill', [0, 0, 120, 0])],
    groundAt: (x) => ({ height: hill(x), type: 'ROAD' }),
  });
  assert.deepEqual(auditRoadBumps(site), [], 'real smooth hill must not be flagged');
}

// A 0.6 m speed bump over a 3 m span on top of a hill IS flagged (residual + short span).
{
  const hill = (x) => 40 - 0.0015 * (x - 60) ** 2;
  const bump = (x) => hill(x) + 0.6 * Math.exp(-(((x - 60) / 1.4) ** 2));
  const site = makeSite({
    edges: [makeRoad('bump', [0, 0, 120, 0])],
    groundAt: (x) => ({ height: bump(x), type: 'ROAD' }),
  });
  const flags = auditRoadBumps(site);
  const hit = flags.find((f) => f.subtype === 'crest-kink' && Math.abs(f.position.x - 60) < 6);
  assert.ok(hit, `expected crest-kink near x=60, got ${JSON.stringify(flags)}`);
  assert.ok(hit.metrics.residual_m > 0.12);
  assert.equal(hit.class, 'road-bump');
}

// A smaller 0.25 m, ~3 m short-wavelength kink is still flagged (residual > 0.12 m, span < 8 m).
{
  const hill = (x) => 40 - 0.0015 * (x - 60) ** 2;
  const kink = (x) => hill(x) + 0.25 * Math.exp(-(((x - 40) / 1.2) ** 2));
  const site = makeSite({
    edges: [makeRoad('kink', [0, 0, 120, 0])],
    groundAt: (x) => ({ height: kink(x), type: 'ROAD' }),
  });
  const flags = auditRoadBumps(site);
  assert.ok(flags.some((f) => f.subtype === 'crest-kink' && Math.abs(f.position.x - 40) < 8), 'small kink should be flagged');
}

// Multi-level overlap: when the ground query at the lower road snaps up to the deck above it,
// auditMultiLevel reports a snap-up on top of the same x/z region.
{
  const surface = makeRoad('surface', [0, 0, 80, 0], 6, false, () => null);
  const deck = makeRoad('deck', [0, 0, 80, 0], 6, true, () => 12);
  const site = makeSite({
    edges: [surface, deck],
    groundAt: (_x, _z, y) => (y <= -100 ? { height: 0, type: 'ROAD' } : { height: 12, type: 'BRIDGE' }),
  });
  const flags = auditMultiLevel(site, new SegIndex([surface, deck]));
  assert.ok(flags.length > 0, 'snap-up between stacked levels must be flagged');
  assert.ok(flags.every((f) => f.class === 'multi-level'));
  assert.ok(flags.some((f) => f.subtype === 'snap-up' || f.subtype === 'level-mismatch'));
}

// Level-aware query: when the query returns the right surface at each level, no multi-level flag.
{
  const surface = makeRoad('surface', [0, 0, 80, 0], 6, false, () => null);
  const deck = makeRoad('deck', [0, 0, 80, 0], 6, true, () => 12);
  const site = makeSite({
    edges: [surface, deck],
    groundAt: (_x, _z, y) => ({ height: y <= -100 ? 0 : y > 6 ? 12 : 0, type: y > 6 ? 'BRIDGE' : 'ROAD' }),
  });
  assert.equal(auditMultiLevel(site, new SegIndex([surface, deck])).length, 0, 'level-aware ground query must not be flagged');
}

// Access control: the auditor module is only imported when ?audit=1, and exposes window.__audit
// only from the audit module (not from normal app code).
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
assert.match(app, /new URLSearchParams\(location\.search\)\.get\('audit'\) === '1'/, 'audit URL gate missing');
assert.match(app, /import\('\.\/audit'\)/, 'auditor must be lazily imported');
const controller = fs.readFileSync(path.join(root, 'src/audit/controller.ts'), 'utf8');
assert.match(controller, /\(window as any\)\.__audit = api/);
for (const method of ['runStatic', 'runProbes', 'flags', 'teleportTo', 'screenshot', 'state', 'setVerdict', 'export']) {
  assert.ok(controller.includes(`${method}`), `__audit.${method} missing`);
}
assert.ok(controller.includes("'KeyB'"), 'B-key mark blemish missing');
assert.ok(controller.includes('indexedDB'), 'IndexedDB persistence missing');
console.log('city-auditor: bump/kink, multi-level snap-up, level-aware query and access-gate checks passed');
