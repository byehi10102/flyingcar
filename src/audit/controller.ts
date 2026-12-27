import * as THREE from 'three';
import type { CityId } from '../cities';
import type { CityWorld } from '../world/CityWorld';
import { loadAuditSite } from './adapters';
import { cameraOcclusion, runDriveProbes, runProfileProbes, type ProbeDeps } from './probes';
import { hashId, runStaticAudits } from './detectors';
import type { AuditFlag, AuditReport, AuditState, AuditVerdict, AuditSite } from './types';

export interface AuditInstallArgs {
  city: CityId;
  world: CityWorld;
  physics: any;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  iframe: HTMLIFrameElement | null;
}

const DB_NAME = 'flyingcar-city-auditor';
const STORE = 'flags';
const BUILD_ID = 'city-auditor-1';

interface StoredFlag extends AuditFlag { city: CityId }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function dbLoadAll(): Promise<StoredFlag[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result as StoredFlag[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch { return []; }
}
async function dbPut(flags: AuditFlag[]): Promise<void> {
  if (!flags.length) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      const st = tx.objectStore(STORE);
      for (const f of flags) st.put(f);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch { /* storage unavailable: report still lives in memory */ }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

const PANEL_CSS = `
:host { all: initial; }
.wrap { position: fixed; top: 10px; right: 10px; width: min(430px, calc(100vw - 20px)); max-height: calc(100vh - 20px);
  display: flex; flex-direction: column; z-index: 2147483000; color: #e8eef5; background: rgba(8, 14, 22, .92);
  border: 1px solid rgba(120, 180, 240, .32); border-radius: 10px; box-shadow: 0 10px 40px rgba(0,0,0,.55);
  font: 12px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif; backdrop-filter: blur(6px); overflow: hidden; }
.hdr { display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: rgba(20, 36, 56, .95); border-bottom: 1px solid rgba(120,180,240,.2); }
.hdr b { font-size: 12px; letter-spacing: .11em; color: #7cd0ff; }
.hdr .sp { flex: 1; }
.hdr button { all: unset; cursor: pointer; padding: 3px 7px; border-radius: 5px; background: rgba(90,150,220,.18); border: 1px solid rgba(120,180,240,.25); }
.hdr button:hover { background: rgba(90,150,220,.34); }
.tools { display: flex; flex-wrap: wrap; gap: 5px; padding: 7px 9px; border-bottom: 1px solid rgba(120,180,240,.14); }
.tools button { all: unset; cursor: pointer; padding: 4px 8px; border-radius: 5px; background: rgba(90,150,220,.16);
  border: 1px solid rgba(120,180,240,.24); font-weight: 600; }
.tools button:hover { background: rgba(90,150,220,.32); }
.tools button.primary { background: rgba(40, 140, 230, .35); border-color: rgba(120,190,255,.55); }
.tools button:disabled { opacity: .45; cursor: default; }
.status { padding: 5px 10px; color: #9fc3e6; font-size: 11px; border-bottom: 1px solid rgba(120,180,240,.14); min-height: 15px; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; padding: 7px 9px; border-bottom: 1px solid rgba(120,180,240,.14); }
.chip { cursor: pointer; padding: 2px 6px; border-radius: 999px; font-size: 10.5px; border: 1px solid rgba(120,180,240,.25);
  background: rgba(60,100,150,.18); display: inline-flex; gap: 4px; align-items: center; }
.chip.on { background: rgba(40,140,230,.45); border-color: #7cd0ff; }
.chip i { font-style: normal; font-weight: 700; color: #fff; }
.filters { display: flex; gap: 5px; padding: 6px 9px; border-bottom: 1px solid rgba(120,180,240,.14); }
.filters select { flex: 1; background: #0e1a28; color: #dbe8f5; border: 1px solid rgba(120,180,240,.25); border-radius: 5px; padding: 3px; font-size: 11px; }
.list { overflow: auto; padding: 6px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
.row { display: grid; grid-template-columns: 92px 1fr; gap: 7px; padding: 6px; border-radius: 7px; background: rgba(20, 32, 48, .72); border: 1px solid rgba(120,180,240,.14); }
.row.cur { border-color: #7cd0ff; box-shadow: 0 0 0 1px rgba(124,208,255,.35) inset; }
.thumb { width: 92px; height: 52px; border-radius: 5px; background: #0a1420; object-fit: cover; display: block; cursor: pointer; border: 1px solid rgba(120,180,240,.18); }
.thumb.ph { display: flex; align-items: center; justify-content: center; color: #527392; font-size: 10px; }
.meta { display: flex; gap: 5px; align-items: center; flex-wrap: wrap; }
.cls { font-weight: 700; font-size: 10.5px; padding: 1px 5px; border-radius: 4px; background: rgba(40,140,230,.3); text-transform: uppercase; letter-spacing: .04em; }
.sev { font-size: 10px; padding: 1px 4px; border-radius: 4px; }
.sev.high { background: rgba(230,70,60,.35); color: #ffb4ad; }
.sev.medium { background: rgba(230,160,50,.28); color: #ffd38f; }
.sev.low { background: rgba(120,160,200,.2); color: #b8d0e6; }
.sub { color: #8ba9c4; font-size: 10.5px; }
.desc { color: #cdddea; margin: 3px 0; font-size: 11px; }
.metrics { color: #7fa2c2; font-size: 10px; font-family: ui-monospace, Consolas, monospace; word-break: break-word; }
.acts { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
.acts button { all: unset; cursor: pointer; padding: 2px 6px; border-radius: 4px; font-size: 10px; border: 1px solid rgba(120,180,240,.25); background: rgba(60,100,150,.2); }
.acts button:hover { background: rgba(60,100,150,.42); }
.acts button.go { background: rgba(35, 140, 90, .36); border-color: rgba(100, 220, 160, .45); }
.acts button.v.on.confirmed { background: rgba(220, 70, 60, .45); border-color: #ff9c92; }
.acts button.v.on.false-positive { background: rgba(110, 130, 150, .45); border-color: #a9c2d8; }
.acts button.v.on.fixed { background: rgba(40, 170, 100, .45); border-color: #7ef0b4; }
.verdict { color: #88a8c4; font-size: 10px; margin-top: 3px; }
.empty { padding: 22px; text-align: center; color: #6f8daa; }
.foot { padding: 5px 10px; border-top: 1px solid rgba(120,180,240,.14); color: #6f8daa; font-size: 10px; }
`;

export async function installAudit(args: AuditInstallArgs): Promise<void> {
  const { city, world, physics, camera, renderer, scene, iframe } = args;
  if ((window as any).__audit) return;

  let site: AuditSite | null = null;
  let flags: AuditFlag[] = [];
  const byId = new Map<string, AuditFlag>();
  const persisted = new Map<string, StoredFlag>();
  const deps: ProbeDeps = { city, physics, camera, world, extraVisual: world.extraVisual ?? null };
  let status = 'City Auditor ready';
  let busy = false;
  let currentId: string | null = null;
  let lastOcclusion = 0;
  let filterClass: string = 'all';
  let filterVerdict: string = 'open';
  let renderLimit = 150;
  let suppressedUntil = 0;

  // ---------------------------------------------------------------- UI shell
  const host = document.createElement('div');
  host.id = 'city-auditor';
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483000';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = PANEL_CSS;
  shadow.appendChild(style);
  const wrap = document.createElement('div');
  wrap.className = 'wrap';
  wrap.style.pointerEvents = 'auto';
  wrap.innerHTML = `
    <div class="hdr"><b>CITY AUDITOR</b><span class="sp"></span><span class="sub">${escapeHtml(city.toUpperCase())}</span></div>
    <div class="tools">
      <button data-act="static" class="primary">Run static</button>
      <button data-act="probes">Run probes</button>
      <button data-act="export">Export</button>
      <button data-act="import">Import</button>
      <input type="file" accept="application/json" data-act="file" style="display:none">
    </div>
    <div class="status">Loading city data…</div>
    <div class="chips"></div>
    <div class="filters">
      <select data-filter="verdict"><option value="open">Open (not false-positive)</option><option value="all">All verdicts</option><option value="none">Unverdicted</option><option value="confirmed">Confirmed</option><option value="false-positive">False positive</option><option value="fixed">Fixed</option></select>
      <select data-filter="class"><option value="all">All classes</option></select>
    </div>
    <div class="list"></div>
    <div class="foot">B: mark blemish · ?audit=1&amp;flag=&lt;id&gt; deep link · local IndexedDB</div>`;
  shadow.appendChild(wrap);
  document.body.appendChild(host);
  const $ = <T extends HTMLElement>(sel: string) => wrap.querySelector(sel) as T;
  const statusEl = $<HTMLDivElement>('.status');
  const chipsEl = $<HTMLDivElement>('.chips');
  const listEl = $<HTMLDivElement>('.list');
  const classSel = $<HTMLSelectElement>('select[data-filter="class"]');
  const setStatus = (msg: string) => { status = msg; statusEl.textContent = msg; };

  // ---------------------------------------------------------------- screen capture
  const shotCanvas = document.createElement('canvas');
  function captureComposite(): string {
    try {
      const aspect = Math.max(0.4, Math.min(2.2, window.innerWidth / Math.max(1, window.innerHeight)));
      const W = 480, H = Math.round(W / aspect);
      shotCanvas.width = W; shotCanvas.height = H;
      const g = shotCanvas.getContext('2d');
      if (!g) return '';
      g.fillStyle = '#0a1420'; g.fillRect(0, 0, W, H);
      const fw = iframe?.contentWindow as any;
      const ctx = fw?.scoot?.ctx;
      if (ctx?.render) { try { ctx.render(); } catch { /* render may need dt */ } }
      const canvases: HTMLCanvasElement[] = [];
      if (ctx?.canvas) canvases.push(ctx.canvas);
      if (fw?.document) for (const c of fw.document.querySelectorAll('canvas')) if (!canvases.includes(c as HTMLCanvasElement)) canvases.push(c as HTMLCanvasElement);
      for (const c of canvases) { try { g.drawImage(c, 0, 0, W, H); } catch { /* tainted or empty */ } }
      try { renderer.render(scene, camera); g.drawImage(renderer.domElement, 0, 0, W, H); } catch { /* ignore */ }
      const url = shotCanvas.toDataURL('image/jpeg', 0.62);
      return url.length > 200 ? url : '';
    } catch { return ''; }
  }

  // ---------------------------------------------------------------- flags state
  const mergeFlags = (incoming: AuditFlag[]): AuditFlag[] => {
    const added: AuditFlag[] = [];
    for (const f of incoming) {
      const prev = byId.get(f.id);
      const old = persisted.get(f.id);
      if (prev) {
        prev.metrics = f.metrics; prev.description = f.description; prev.severity = f.severity;
        continue;
      }
      const merged: AuditFlag = { ...f };
      if (old?.verdict) merged.verdict = old.verdict;
      if (old?.note) merged.note = old.note;
      if (old?.screenshot) merged.screenshot = old.screenshot;
      if (old?.createdAt) merged.createdAt = Math.min(merged.createdAt, old.createdAt);
      byId.set(merged.id, merged);
      flags.push(merged);
      added.push(merged);
    }
    if (added.length) void dbPut(added);
    return added;
  };
  const sortFlags = () => {
    const sev = { high: 0, medium: 1, low: 2 } as const;
    flags.sort((a, b) => sev[a.severity] - sev[b.severity] || b.createdAt - a.createdAt);
  };

  const openFlags = () => flags.filter((f) => f.verdict !== 'false-positive');
  const filtered = () => {
    return flags.filter((f) => {
      if (filterVerdict === 'open' && f.verdict === 'false-positive') return false;
      if (filterVerdict === 'none' && f.verdict) return false;
      if (filterVerdict === 'confirmed' && f.verdict !== 'confirmed') return false;
      if (filterVerdict === 'false-positive' && f.verdict !== 'false-positive') return false;
      if (filterVerdict === 'fixed' && f.verdict !== 'fixed') return false;
      if (filterClass !== 'all' && f.class !== filterClass) return false;
      return true;
    });
  };

  function renderChips(): void {
    const counts = new Map<string, number>();
    for (const f of openFlags()) counts.set(f.class, (counts.get(f.class) || 0) + 1);
    const classes = [...counts.keys()].sort((a, b) => (counts.get(b) || 0) - (counts.get(a) || 0));
    chipsEl.innerHTML = `<span class="chip ${filterClass === 'all' ? 'on' : ''}" data-cls="all">ALL <i>${openFlags().length}</i></span>` +
      classes.map((c) => `<span class="chip ${filterClass === c ? 'on' : ''}" data-cls="${c}">${c} <i>${counts.get(c)}</i></span>`).join('');
    const opts = ['all', ...classes];
    classSel.innerHTML = opts.map((c) => `<option value="${c}" ${filterClass === c ? 'selected' : ''}>${c === 'all' ? 'All classes' : c}</option>`).join('');
  }

  function metricSummary(m: AuditFlag['metrics']): string {
    return Object.entries(m).slice(0, 7).map(([k, v]) => `${k}=${typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(2)) : v}`).join(' · ');
  }

  function renderList(): void {
    renderChips();
    const rows = filtered();
    const shown = rows.slice(0, renderLimit);
    if (!shown.length) {
      listEl.innerHTML = `<div class="empty">${flags.length ? 'No flags match this filter.' : 'No flags yet. Run static or probes.'}</div>`;
      return;
    }
    listEl.innerHTML = shown.map((f) => {
      const thumb = f.screenshot
        ? `<img class="thumb" data-go="${f.id}" src="${f.screenshot}" alt="">`
        : `<div class="thumb ph" data-go="${f.id}">${f.verdict === 'fixed' ? 'fixed' : 'screenshot'}</div>`;
      const pos = `${f.position.x.toFixed(0)}, ${f.position.z.toFixed(0)} · y ${f.position.y.toFixed(1)}`;
      const note = f.note ? `<div class="verdict">note: ${escapeHtml(f.note)}</div>` : '';
      return `<div class="row ${currentId === f.id ? 'cur' : ''}" data-id="${f.id}">
        ${thumb}
        <div>
          <div class="meta"><span class="cls">${f.class}</span><span class="sev ${f.severity}">${f.severity}</span><span class="sub">${escapeHtml(f.street || f.subtype || '')} · ${pos}</span></div>
          <div class="desc">${escapeHtml(f.description)}</div>
          <div class="metrics">${escapeHtml(metricSummary(f.metrics))}</div>
          <div class="acts">
            <button class="go" data-act="go" data-id="${f.id}">Go</button>
            <button class="v confirmed ${f.verdict === 'confirmed' ? 'on' : ''}" data-verdict="confirmed" data-id="${f.id}">Confirmed</button>
            <button class="v false-positive ${f.verdict === 'false-positive' ? 'on' : ''}" data-verdict="false-positive" data-id="${f.id}">False positive</button>
            <button class="v fixed ${f.verdict === 'fixed' ? 'on' : ''}" data-verdict="fixed" data-id="${f.id}">Fixed</button>
          </div>
          ${note}
        </div>
      </div>`;
    }).join('') + (rows.length > shown.length ? `<div class="empty">Showing ${shown.length} of ${rows.length} — filter or scroll to narrow.</div>` : '');
  }

  // ---------------------------------------------------------------- verdicts
  async function setVerdict(id: string, verdict: AuditVerdict | undefined, note?: string): Promise<AuditFlag | null> {
    const f = byId.get(id);
    if (!f) return null;
    if (verdict) f.verdict = verdict; else delete f.verdict;
    if (note !== undefined) f.note = note;
    await dbPut([f]);
    renderList();
    return f;
  }

  // ---------------------------------------------------------------- teleport / screenshot
  function state(): AuditState {
    const p = physics.position;
    const sp = typeof physics.forwardSpeed === 'number' ? Math.abs(physics.forwardSpeed) : physics.velocity.length();
    return {
      position: { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) },
      heading: physics.heading,
      speed: +sp.toFixed(2),
      mode: physics.mode,
      city,
      fps: typeof physics.currentFps === 'number' ? physics.currentFps : 0,
      groundContact: !!physics.isGrounded,
      cameraOcclusion: lastOcclusion,
    };
  }
  function teleportTo(id: string): AuditState | null {
    const f = byId.get(id);
    if (!f) return null;
    if (f.city !== city) return state();
    physics.debugCamera = false;
    physics.velocity.set(0, 0, 0);
    const p = f.position;
    if (typeof f.heading === 'number' && Number.isFinite(f.heading)) physics.heading = f.heading;
    physics.position.set(p.x, p.y, p.z);
    try { physics.resetToSpawn(undefined, true); } catch { /* keep position */ }
    currentId = id;
    suppressedUntil = performance.now() + 800;
    renderList();
    return state();
  }
  async function captureFlag(id: string, teleport = true): Promise<string> {
    const f = byId.get(id);
    if (!f) return '';
    if (teleport) teleportTo(id);
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    await new Promise<void>((r) => setTimeout(r, city === 'sf' || city === 'toronto' ? 900 : 350));
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    const shot = captureComposite();
    if (shot) { f.screenshot = shot; await dbPut([f]); renderList(); }
    return shot;
  }

  // ---------------------------------------------------------------- run audits
  async function ensureSite(): Promise<AuditSite> {
    if (!site) {
      setStatus('Loading city data…');
      site = await loadAuditSite(city, world, (m) => setStatus(m));
      setStatus(site.note);
      renderChips();
    }
    return site;
  }
  async function runStatic(): Promise<AuditFlag[]> {
    if (busy) return flags;
    busy = true;
    updateTools();
    try {
      const s = await ensureSite();
      setStatus('Running static audits…');
      const found = await runStaticAudits(s, (m) => setStatus(m));
      const added = mergeFlags(found);
      sortFlags();
      setStatus(`Static audit: ${found.length} flags (${flags.length} total)`);
      renderList();
      return added;
    } finally {
      busy = false; updateTools();
    }
  }
  async function runProbes(): Promise<AuditFlag[]> {
    if (busy) return flags;
    busy = true;
    updateTools();
    try {
      const s = await ensureSite();
      setStatus('Probing road centre lines…');
      await new Promise<void>((r) => setTimeout(r, 0));
      const prof = runProfileProbes(s, (m) => setStatus(m));
      const addedProf = mergeFlags(prof);
      setStatus(`Autopilot probes… (${prof.length} profile flags so far)`);
      const seed = flags.slice(0, 400);
      const { flags: drv, driven } = await runDriveProbes(s, deps, seed, (m) => setStatus(m), 120000);
      const addedDrv = mergeFlags(drv);
      sortFlags();
      setStatus(`Probe drives: ${drv.length} flags from ${driven} driven edges; ${prof.length} profile flags`);
      renderList();
      return [...addedProf, ...addedDrv];
    } finally {
      busy = false; updateTools();
      try { physics.resetToSpawn(); } catch { /* ignore */ }
    }
  }

  // ---------------------------------------------------------------- export / import
  function buildReport(): AuditReport {
    return {
      version: 1, buildId: BUILD_ID, city, exportedAt: new Date().toISOString(),
      flags: flags.map((f) => ({ ...f })),
      whitelist: flags.filter((f) => f.verdict === 'false-positive').map((f) => f.id),
    };
  }
  function exportReport(): AuditReport {
    const rep = buildReport();
    const blob = new Blob([JSON.stringify(rep, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `city-audit-${city}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return rep;
  }
  async function importReport(text: string): Promise<number> {
    let rep: AuditReport;
    try { rep = JSON.parse(text) as AuditReport; } catch { return 0; }
    if (!rep || !Array.isArray(rep.flags)) return 0;
    let n = 0;
    for (const f of rep.flags) {
      if (!f || !f.id) continue;
      const cur = byId.get(f.id);
      if (cur) {
        if (f.verdict) cur.verdict = f.verdict;
        if (f.note) cur.note = f.note;
        if (f.screenshot) cur.screenshot = f.screenshot;
        n++;
      } else {
        byId.set(f.id, f);
        flags.push(f);
        n++;
      }
    }
    sortFlags();
    await dbPut(rep.flags);
    renderList();
    setStatus(`Imported ${n} flags`);
    return n;
  }

  // ---------------------------------------------------------------- UI events
  function updateTools(): void {
    for (const b of wrap.querySelectorAll<HTMLButtonElement>('.tools button[data-act]')) {
      if (b.dataset.act === 'static' || b.dataset.act === 'probes') b.disabled = busy;
    }
  }
  wrap.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const chip = t.closest('.chip') as HTMLElement | null;
    if (chip) { filterClass = chip.dataset.cls || 'all'; renderList(); return; }
    const act = t.closest('button') as HTMLButtonElement | null;
    if (!act) return;
    const a = act.dataset.act;
    if (a === 'static') { void runStatic(); return; }
    if (a === 'probes') { void runProbes(); return; }
    if (a === 'export') { exportReport(); setStatus('Report exported'); return; }
    if (a === 'import') { (wrap.querySelector('input[data-act="file"]') as HTMLInputElement).click(); return; }
    if (a === 'go') { const id = act.dataset.id; if (id) void captureFlag(id, true); return; }
    if (act.dataset.verdict) {
      const id = act.dataset.id;
      if (!id) return;
      const v = act.dataset.verdict as AuditVerdict;
      const cur = byId.get(id);
      const next = cur?.verdict === v ? undefined : v;
      void setVerdict(id, next);
      return;
    }
  });
  wrap.addEventListener('change', (ev) => {
    const t = ev.target as HTMLInputElement | HTMLSelectElement;
    if (t.matches('input[data-act="file"]')) {
      const file = (t as HTMLInputElement).files?.[0];
      if (file) void file.text().then(importReport);
      return;
    }
    if (t.matches('select[data-filter="class"]')) { filterClass = t.value; renderList(); }
    if (t.matches('select[data-filter="verdict"]')) { filterVerdict = t.value; renderList(); }
  });

  // ---------------------------------------------------------------- mark key + live telemetry
  const onKey = (ev: KeyboardEvent) => {
    if (ev.code !== 'KeyB' || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    const p = physics.position;
    const cam = camera.position;
    const st = state();
    const street = site?.edgeName(p.x, p.z);
    const flag: AuditFlag = {
      id: hashId('mark', city, Math.round(p.x * 2), Math.round(p.z * 2), Date.now() & 0xffff),
      class: 'mark', subtype: 'user-blemish', severity: 'high', city,
      position: { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) },
      heading: +physics.heading.toFixed(3), street,
      metrics: { camera: `${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.z.toFixed(1)}`, speed: st.speed, mode: st.mode },
      description: 'Manually marked blemish (B key) during audit play.',
      source: 'mark', createdAt: Date.now(),
    };
    const snap = captureComposite();
    if (snap) flag.screenshot = snap;
    byId.set(flag.id, flag); flags.unshift(flag);
    void dbPut([flag]);
    currentId = flag.id;
    renderList();
    setStatus(`Marked blemish at ${flag.position.x.toFixed(0)}, ${flag.position.z.toFixed(0)}`);
  };
  window.addEventListener('keydown', onKey);

  let prevY = Number.NaN, prevPitch = Number.NaN, prevGrounded = true;
  let airStart = 0, occStart = 0;
  let lastLive = { y: 0, air: 0, pitch: 0, occ: 0 };
  function liveTick(): void {
    if ((window as any).__audit) requestAnimationFrame(liveTick);
    try {
      const now = performance.now();
      const p = physics.position;
      if (site) lastOcclusion = cameraOcclusion(deps, site);
      if (now < suppressedUntil || physics.mode !== 'DRIVING') {
        prevY = p.y; prevPitch = physics.pitch; prevGrounded = physics.isGrounded; airStart = 0; occStart = 0;
        return;
      }
      const street = site?.edgeName(p.x, p.z);
      const makeLive = (subtype: string, desc: string, metrics: AuditFlag['metrics']): AuditFlag => {
        const f: AuditFlag = {
          id: hashId('live', subtype, city, Math.round(p.x * 2), Math.round(p.z * 2), Math.floor(now / 1000)),
          class: subtype === 'camera-blocked' ? 'camera-occlusion' : subtype === 'pitch-spike' ? 'probe-pitch' : subtype === 'airborne' ? 'probe-contact' : 'probe-yjump',
          subtype: `live-${subtype}`, severity: 'high', city,
          position: { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(3) },
          heading: +physics.heading.toFixed(3), street,
          metrics: { ...metrics, speed: +(physics.forwardSpeed ?? 0).toFixed(1) },
          description: desc, source: 'live', createdAt: Date.now(),
        };
        const snap = captureComposite();
        if (snap) f.screenshot = snap;
        return f;
      };
      if (Number.isFinite(prevY)) {
        const dy = p.y - prevY;
        if (Math.abs(dy) > 0.65 && now - lastLive.y > 2000) {
          lastLive.y = now;
          const f = makeLive('level-snap', `Live play: car height snapped ${dy.toFixed(2)} m in one frame.`, { dy_m: +dy.toFixed(2), fromY: +prevY.toFixed(2), toY: +p.y.toFixed(2) });
          byId.set(f.id, f); flags.unshift(f); void dbPut([f]); renderList();
        }
        const dp = Math.abs(physics.pitch - prevPitch);
        if (dp > 0.22 && now - lastLive.pitch > 2000) {
          lastLive.pitch = now;
          const f = makeLive('pitch-spike', `Live play: chassis pitch changed ${(dp * 180 / Math.PI).toFixed(1)}° in one frame.`, { pitchDelta_deg: +(dp * 180 / Math.PI).toFixed(1) });
          byId.set(f.id, f); flags.unshift(f); void dbPut([f]); renderList();
        }
      }
      if (!physics.isGrounded && physics.mode === 'DRIVING' && Math.abs(physics.forwardSpeed ?? 0) > 3) {
        if (!airStart) airStart = now;
        if (now - airStart > 350 && now - lastLive.air > 3000) {
          lastLive.air = now;
          const f = makeLive('airborne', 'Live play: ground contact lost on a road for over 0.35 s.', { airMs: Math.round(now - airStart) });
          byId.set(f.id, f); flags.unshift(f); void dbPut([f]); renderList();
        }
      } else airStart = 0;
      if (lastOcclusion > 0.5 && Math.abs(physics.forwardSpeed ?? 0) > 1) {
        if (!occStart) occStart = now;
        if (now - occStart > 120 && now - lastLive.occ > 4000) {
          lastLive.occ = now;
          const f = makeLive('camera-blocked', `Live play: camera view blocked by geometry (${Math.round(lastOcclusion * 100)}%).`, { occlusion: +lastOcclusion.toFixed(2) });
          byId.set(f.id, f); flags.unshift(f); void dbPut([f]); renderList();
        }
      } else occStart = 0;
      prevY = p.y; prevPitch = physics.pitch; prevGrounded = physics.isGrounded;
      void prevGrounded;
    } catch { /* never let telemetry break play */ }
  }

  // ---------------------------------------------------------------- API
  const api = {
    runStatic,
    runProbes,
    flags: () => flags.map((f) => ({ ...f })),
    teleportTo: (id: string) => teleportTo(id),
    screenshot: async (id: string) => await captureFlag(id, true),
    state,
    setVerdict: async (id: string, verdict: AuditVerdict, note?: string) => { await setVerdict(id, verdict, note); return byId.get(id) || null; },
    export: () => buildReport(),
    import: async (json: string) => await importReport(json),
    mark: () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' })); },
    status: () => status,
    site: () => site,
    capture: () => captureComposite(),
  };
  (window as any).__audit = api;

  // ---------------------------------------------------------------- boot
  void (async () => {
    const stored = await dbLoadAll();
    for (const f of stored) persisted.set(f.id, f);
    // Show stored flags for this city immediately; verdicts survive reloads.
    for (const f of stored) {
      if (f.city !== city) continue;
      if (!byId.has(f.id)) { byId.set(f.id, f); flags.push(f); }
    }
    sortFlags();
    renderList();
    requestAnimationFrame(liveTick);
    try {
      await runStatic();
    } catch (err) {
      setStatus('Static audit failed: ' + String(err).slice(0, 160));
    }
    const params = new URLSearchParams(location.search);
    const deep = params.get('flag');
    if (deep) {
      if (!byId.has(deep)) {
        try { await ensureSite(); await runStatic(); } catch { /* ignore */ }
      }
      if (byId.has(deep)) {
        await captureFlag(deep, true);
        setStatus(`Deep link: ${deep}`);
      } else {
        setStatus(`Deep link flag not found: ${deep}`);
      }
      return;
    }
  })();
}
