import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

// 1. World textures: startup paints only the reflection cube (6 canvas faces). The unused
//    facade/road canvases were deleted, so no other texture may be created here.
let canvases = 0;
const ctx2d = new Proxy({}, {
  get: (_t, key) => {
    if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
    return typeof key === 'string' ? () => {} : undefined;
  },
  set: () => true,
});
globalThis.document = {
  createElement: (tag) => {
    assert.equal(tag, 'canvas');
    canvases++;
    return { width: 0, height: 0, getContext: () => ctx2d };
  },
};
class StubTexture {
  constructor(image) { this.image = image; }
  dispose() {}
  set needsUpdate(_v) {}
}
let canvasTextures = 0;
globalThis.__threeStub = {
  CubeTexture: class extends StubTexture {},
  CanvasTexture: class extends StubTexture { constructor(image) { super(image); canvasTextures++; } },
};
const source = fs
  .readFileSync(new URL('../src/world/ProceduralTextures.ts', import.meta.url), 'utf8')
  .replace("import * as THREE from 'three';", 'const THREE = globalThis.__threeStub;');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { generateWorldTextures } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const set = generateWorldTextures();
assert.equal(canvases, 6, 'startup paints only the six cube faces');
assert.equal(set.envMap.image.length, 6, 'reflection cube has six faces');
assert.deepEqual(Object.keys(set), ['envMap'], 'no facade/road textures are created');
assert.equal(canvasTextures, 0, 'no canvas texture is painted');
assert.equal(generateWorldTextures(), set, 'the texture set is cached');
assert.equal(canvases, 6, 'later calls paint nothing new');
assert.doesNotMatch(source, /CanvasTexture|createSkyscraperGlassTexture/, 'dead facade painters stay removed');
delete globalThis.document;
delete globalThis.__threeStub;

// 2. Cache headers for picker snapshots and the Manhattan data files: long enough for repeat
//    visits, without `immutable`, because those URLs are not versioned.
const vercel = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const cacheRule = (rule) =>
  (vercel.headers || []).find((h) => h.source === rule)?.headers?.[0]?.value || '';
for (const rule of ['/models/(.*)', '/cities/(.*)']) {
  assert.match(cacheRule(rule), /^public, max-age=\d+$/, `${rule} cache header missing`);
  assert.doesNotMatch(cacheRule(rule), /immutable/, `${rule} must revalidate because its URLs are not versioned`);
}

// 3. Presentation CSS and components must not blur a live WebGL backdrop every frame.
const css = fs.readFileSync(new URL('../src/index.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
assert.doesNotMatch(css, /backdrop-filter/, 'HUD glass must stay free of backdrop blur');
const componentDir = new URL('../src/components/', import.meta.url);
for (const name of fs.readdirSync(componentDir)) {
  if (!/\.(tsx|ts|css)$/.test(name)) continue;
  const text = fs.readFileSync(new URL(name, componentDir), 'utf8');
  assert.doesNotMatch(text, /backdrop-blur|backdrop-filter/, `${name} must not use backdrop blur`);
}

// 4. The web font stylesheet must not block first paint.
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.match(html, /rel="preload" as="style" href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]+" onload="this\.onload=null;this\.rel='stylesheet'"/);
assert.doesNotMatch(html, /<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]+" rel="stylesheet">/);

console.log('perf-budget: reflection-only textures, safe cache headers, blur-free HUD and async fonts verified');
