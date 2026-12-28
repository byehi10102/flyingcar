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
for (const file of ['index.html','public/sf/index.html','public/bikenyc/index.html','public/toronto/index.html','public/dc/index.html']) {
  const html = readFileSync(new URL('../'+file,import.meta.url),'utf8');
  assert.match(html.slice(0,html.indexOf('</head>')), /<script src="(?:\.\.|)\/game-fault\.js"><\/script>/);
}
console.log('game-fault: first error relayed once; handlers installed in every entry');
