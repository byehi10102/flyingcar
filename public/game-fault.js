// Installed before the app and before each city engine, including on a cold start.
(() => {
  const embedded = window.parent !== window && /\/(bikenyc|sf|toronto|dc)\//.test(location.pathname);
  let failed = false;
  function report(reason) {
    if (failed) return;
    failed = true;
    const message = String(reason?.message || reason || 'An unexpected game error occurred.').slice(0, 600);
    if (embedded) {
      parent.postMessage({ type: 'aero-city-fault', message }, location.origin);
      return;
    }
    const show = () => {
      const panel = document.createElement('div');
      panel.setAttribute('role', 'alertdialog');
      panel.setAttribute('aria-labelledby', 'game-fault-title');
      panel.setAttribute('aria-modal', 'true');
      panel.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;align-content:center;justify-items:center;gap:16px;padding:24px;background:#080e16;color:#f4f8ff;font:16px/1.5 system-ui;text-align:center;overflow:auto';
      const title = document.createElement('h1'); title.id = 'game-fault-title'; title.textContent = 'Game interrupted';
      const detail = document.createElement('p'); detail.textContent = message;
      const retry = document.createElement('button'); retry.textContent = 'Try again'; retry.onclick = () => location.reload();
      const back = document.createElement('button'); back.textContent = 'Choose another city';
      back.onclick = () => { const url = new URL(location.href); url.searchParams.delete('city'); location.assign(url); };
      for (const button of [retry, back]) button.style.cssText = 'padding:10px 20px;border:1px solid #88cfea;border-radius:6px;background:#142736;color:white;font:inherit;cursor:pointer';
      panel.append(title, detail, retry, back);
      document.body.append(panel);
      for (const el of [...document.body.children]) if (el !== panel) el.inert = true;
      window.dispatchEvent(new Event('aero-game-stopped'));
      retry.focus();
    };
    if (document.body) show(); else addEventListener('DOMContentLoaded', show, { once: true });
  }
  window.addEventListener('error', event => {
    if (event.target === window) report(event.error || event.message);
    else if (event.target instanceof HTMLScriptElement || event.target instanceof HTMLImageElement ||
        (event.target instanceof HTMLLinkElement && event.target.rel === 'stylesheet')) {
      const url = event.target.src || event.target.href;
      if (url && new URL(url, document.baseURI).origin === location.origin) report(`Could not load ${new URL(url, document.baseURI).pathname}`);
    }
  }, true);
  window.addEventListener('unhandledrejection', event => report(event.reason));
  window.addEventListener('vite:preloadError', event => report(event.payload));
  // Embedded engines also catch worker/feature failures themselves and report them via console.
  const log = console.error.bind(console);
  console.error = (...args) => { log(...args); report(args.map(arg => arg?.message || String(arg)).join(' ')); };
  document.addEventListener('webglcontextlost', event => {
    // Canvases marked aeroRelease are released on purpose when leaving a city, not lost by fault.
    if (event?.target?.dataset?.aeroRelease === '1') return;
    report('The graphics context was lost.');
  }, true);
  if (!embedded) {
    window.addEventListener('aero-game-fault', event => report(event.detail));
    window.addEventListener('message', event => {
      const frame = document.querySelector('iframe');
      if (frame && event.origin === location.origin && event.source === frame.contentWindow && event.data?.type === 'aero-city-fault') report(event.data.message);
    });
  }
})();
