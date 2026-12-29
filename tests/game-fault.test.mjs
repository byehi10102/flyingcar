import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../public/game-fault.js', import.meta.url), 'utf8');
const messages = [], handlers = {}, documentHandlers = {};
const window = { parent: {postMessage: (...args) => messages.push(args)}, addEventListener: (name, fn) => {handlers[name] = fn;} };
const location = new URL('https://game.test/toronto/index.html');
const document = { addEventListener: (name, fn) => {documentHandlers[name] = fn;} };
vm.runInNewContext(code, {window, parent:window.parent, location, document, console:{error() {}}, URL});
handlers.unhandledrejection({reason:new Error('tile decode failed')});
documentHandlers.webglcontextlost();
assert.deepEqual(messages.map(([data, origin]) => [data.type, data.message, origin]), [['aero-city-fault','tile decode failed','https://game.test']]);
// A canvas released on purpose when leaving a city must not report a context-loss fault later.
{
  const released = [];
  const doc2 = {};
  const win2 = { parent: { postMessage: (...args) => released.push(args) }, addEventListener() {} };
  const document2 = { addEventListener: (name, fn) => { doc2[name] = fn; } };
  vm.runInNewContext(code, { window: win2, parent: win2.parent, location: new URL('https://game.test/dc/index.html'), document: document2, console: { error() {} }, URL });
  doc2.webglcontextlost({ target: { dataset: { aeroRelease: '1' } } });
  assert.equal(released.length, 0, 'deliberate release must not report a fault');
  doc2.webglcontextlost({ target: { dataset: {} } });
  assert.deepEqual(released.map(([data]) => data.message), ['The graphics context was lost.'], 'a real context loss still reports');
}
for (const file of ['index.html','public/sf/index.html','public/bikenyc/index.html','public/toronto/index.html','public/dc/index.html']) {
  const html = readFileSync(new URL('../'+file,import.meta.url),'utf8');
  assert.match(html.slice(0,html.indexOf('</head>')), /<script src="(?:\.\.|)\/game-fault\.js"><\/script>/);
}
console.log('game-fault: first error relayed once; handlers installed in every entry');
