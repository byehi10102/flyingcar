import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const compiled = buildSync({
  stdin: {
    contents: `export * from './src/manhattan/world/roads.ts';
      export { loadWorld, demAt, landAt } from './src/manhattan/world/data.ts';
      export { footprintHasWaterOverlap, buildNear, buildFar } from './src/manhattan/world/buildings.ts';
      export { BldgBuf } from './src/manhattan/world/buf.ts';
      export { Collision } from './src/manhattan/world/collision.ts';
      export { PhysicsEngine } from './src/physics/PhysicsEngine.ts';`,
    resolveDir: root,
  },
  bundle: true, write: false, platform: 'node', format: 'cjs',
  external: ['three'], loader: { '.b64': 'text' },
}).outputFiles[0].text;
const mod = { exports: {} };
new Function('require', 'module', 'exports', compiled)(createRequire(import.meta.url), mod, mod.exports);
export const { RoadNet, buildRoadChunk, carriageWidth, laneLayout, loadWorld, demAt, landAt, footprintHasWaterOverlap, buildNear, buildFar, BldgBuf, Collision, chunkCoord, chunkKey, WX0, WZ0, CHUNK, SIDEWALK, PhysicsEngine } = mod.exports;
export const finish = (gen) => { let step; do { step = gen.next(); } while (!step.done); return step.value; };
