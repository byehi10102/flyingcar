import * as THREE from 'three';
import type { CityId } from '../cities';
import type { AuditFlag, AuditRoad, AuditSite } from './types';
import { hashId, nearestOnEdge, pointAlong } from './detectors';

export interface ProbeDeps {
  city: CityId;
  physics: any;
  camera: THREE.PerspectiveCamera;
  world: any;
  extraVisual?: THREE.Object3D | null;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function mkFlag(
  site: AuditSite, cls: AuditFlag['class'], subtype: string, severity: AuditFlag['severity'],
  x: number, y: number, z: number, heading: number, street: string | undefined,
  metrics: AuditFlag['metrics'], description: string, source: AuditFlag['source'],
): AuditFlag {
  return {
    id: hashId(cls, subtype, site.city, Math.round(x * 2), Math.round(z * 2), Math.round(y)),
    class: cls, subtype, severity, city: site.city,
    position: { x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2) },
    heading: +heading.toFixed(3), street: street || undefined, metrics, description, source, createdAt: Date.now(),
  };
}

/** Camera occlusion 0..1: fraction of the camera→car sight line blocked by city geometry or the tunnel shell. */
const _ray = new THREE.Raycaster();
const _orig = new THREE.Vector3();
const _dir = new THREE.Vector3();
export function cameraOcclusion(deps: ProbeDeps, site: AuditSite): number {
  const cam = deps.camera.position;
  const car = deps.physics.position;
  let blocked = 0;
  const N = 5;
  for (let i = 1; i <= N; i++) {
    const t = i / (N + 1);
    const x = cam.x + (car.x - cam.x) * t, y = cam.y + (car.y + 0.8 - cam.y) * t, z = cam.z + (car.z - cam.z) * t;
    if (site.inside(x, z, y)) { blocked++; continue; }
  }
  let frac = blocked / N;
  if (deps.extraVisual) {
    _orig.set(cam.x, cam.y, cam.z);
    _dir.set(car.x - cam.x, car.y + 0.8 - cam.y, car.z - cam.z);
    const dist = _dir.length();
    if (dist > 0.5) {
      _dir.multiplyScalar(1 / dist);
      _ray.set(_orig, _dir);
      _ray.far = Math.max(0.5, dist - 0.5);
      try {
        const hits = _ray.intersectObject(deps.extraVisual, true);
        if (hits.length) frac = Math.max(frac, Math.min(1, hits[0].distance / dist <= 0.9 ? 1 : 0.5));
      } catch { /* ignore raycast errors */ }
    }
  }
  return frac;
}

// ------------------------------------------------------------------ fast centreline probes (every road)
export function runProfileProbes(site: AuditSite, progress: (msg: string) => void): AuditFlag[] {
  const out: AuditFlag[] = [];
  let done = 0;
  for (const e of site.edges) {
    if (e.len < 8) continue;
    done++;
    if ((done & 1023) === 0) progress(`Probing road profiles ${done}/${site.edges.length}`);
    const n = Math.floor(e.len);
    if (n < 4) continue;
    const ys = new Float32Array(n + 1);
    let prevY = NaN;
    let lastYjump = -99, lastContact = -99, lastPitch = -99;
    const seenSub = new Set<string>();
    const push = (cls: AuditFlag['class'], subtype: string, severity: AuditFlag['severity'], s: number, y: number, metrics: AuditFlag['metrics'], desc: string) => {
      const p = pointAlong(e, s);
      const bucket = `${cls}:${Math.round(s / 24)}`;
      if (seenSub.has(bucket)) return;
      seenSub.add(bucket);
      out.push(mkFlag(site, cls, subtype, severity, p.x, y, p.z, Math.atan2(-p.dx, -p.dz), e.name, { ...metrics, edge: e.id, s: +s.toFixed(1) }, desc, 'probe'));
    };
    for (let i = 0; i <= n; i++) {
      const p = pointAlong(e, i);
      const L = e.elevated ? e.levelAt(i) : null;
      const hint = L ?? (Number.isFinite(prevY) ? prevY : site.groundAt(p.x, p.z, -1e9).height);
      const g = site.groundAt(p.x, p.z, L !== null ? L + 0.25 : hint);
      const y = L !== null ? L : g.height;
      ys[i] = y;
      if (g.type === 'WATER') {
        if (i - lastContact > 12) { lastContact = i; push('probe-contact', 'water-on-road', 'high', i, y, { groundY: +g.height.toFixed(2) }, 'Drivable road centerline has water as its ground surface (no drivable deck here).'); }
        prevY = y;
        continue;
      }
      if (L !== null && Math.abs(g.height - L) > 0.6) {
        if (i - lastContact > 12) {
          lastContact = i;
          push('probe-contact', 'missing-deck', 'high', i, L, { deckY: +L.toFixed(2), returnedY: +g.height.toFixed(2) }, `No drivable surface at the deck height ${L.toFixed(2)} m (ground query returned ${g.height.toFixed(2)} m).`);
        }
      } else if (Number.isFinite(prevY)) {
        const dy = g.height - prevY;
        if (Math.abs(dy) > 0.55 && i - lastYjump > 12) {
          lastYjump = i;
          push('probe-yjump', 'level-snap', Math.abs(dy) > 1.2 ? 'high' : 'medium', i, g.height, { dy_m: +dy.toFixed(2), fromY: +prevY.toFixed(2), toY: +g.height.toFixed(2) }, `Driving the centreline, the ground height jumps ${dy.toFixed(2)} m in 1 m of travel.`);
        }
      }
      prevY = y;
    }
    // Second pass: compare the 6 m grade before and after each sample (the forward heights must
    // already be filled). The 4 m height grid's cell-boundary jitter on steep streets stays
    // below this threshold; a sharp vertical kink (grade change > 50% over 12 m) trips it.
    for (let i = 8; i <= n - 8; i++) {
      const gb = (ys[i] - ys[i - 6]) / 6;
      const ga = (ys[i + 6] - ys[i]) / 6;
      const jerk = Math.abs(ga - gb);
      if (jerk > 0.5 && i - lastPitch > 16) {
        lastPitch = i;
        const p = pointAlong(e, i);
        push('probe-pitch', 'pitch-spike', jerk > 0.9 ? 'high' : 'medium', i, ys[i], { gradeBefore: +gb.toFixed(2), gradeAfter: +ga.toFixed(2), gradeChange: +jerk.toFixed(2), x: +p.x.toFixed(1), z: +p.z.toFixed(1) }, `Road grade changes from ${(gb * 100).toFixed(0)}% to ${(ga * 100).toFixed(0)}% inside a 12 m window — a sharp vertical jerk at driving speed.`);
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------ physical autopilot drive probes
interface DriveHit { kind: 'yjump' | 'air' | 'pitch' | 'occl'; step: number; s: number; x: number; y: number; z: number; heading: number; value: number; extra?: Record<string, number | string> }

function driveOne(site: AuditSite, deps: ProbeDeps, e: AuditRoad): AuditFlag[] {
  const phys = deps.physics;
  const start = pointAlong(e, 1);
  const L0 = e.elevated ? (e.levelAt(1) ?? site.groundAt(start.x, start.z, 800).height) : site.groundAt(start.x, start.z, -1e9).height;
  phys.position.set(start.x, L0, start.z);
  phys.velocity.set(0, 0, 0);
  phys.heading = Math.atan2(-start.dx, -start.dz);
  phys.resetToSpawn(undefined, true);
  let s = 1;
  let prevY = phys.position.y;
  let prevPitch = phys.pitch;
  let airRun = 0;
  const hits: DriveHit[] = [];
  const push = (h: DriveHit) => { if (hits.length < 40) hits.push(h); };
  const maxSteps = Math.min(5000, Math.ceil((e.len + 50) / 0.16));
  for (let step = 0; step < maxSteps; step++) {
    const sAhead = Math.min(e.len - 0.5, s + 9);
    const tgt = pointAlong(e, sAhead);
    const desired = Math.atan2(-(tgt.x - phys.position.x), -(tgt.z - phys.position.z));
    const err = wrapAngle(desired - phys.heading);
    const speed = phys.forwardSpeed ?? 0;
    const input = { w: speed < 11, s: speed > 14, a: err > 0.025, d: err < -0.025, space: false, arrowUp: false, arrowDown: false, arrowLeft: false, arrowRight: false };
    phys.update(1 / 60, input);
    const x = phys.position.x, y = phys.position.y, z = phys.position.z;
    s = Math.min(e.len, Math.max(s, s + 0.18));
    const cur = pointAlong(e, s);
    const heading = phys.heading;
    // Ground contact loss while the physics still thinks it is driving on the road.
    if (!phys.isGrounded && phys.mode === 'DRIVING') {
      airRun++;
      if (airRun === 4) push({ kind: 'air', step, s, x, y, z, heading, value: y, extra: { mode: phys.mode } });
    } else airRun = 0;
    // Level snap / y jump.
    const dy = y - prevY;
    if (Math.abs(dy) > 0.5) push({ kind: 'yjump', step, s, x, y, z, heading, value: dy, extra: { fromY: +prevY.toFixed(2), toY: +y.toFixed(2) } });
    // Pitch spike.
    const dp = Math.abs(phys.pitch - prevPitch);
    if (dp > 0.14) push({ kind: 'pitch', step, s, x, y, z, heading, value: dp, extra: { pitch: +(phys.pitch * 180 / Math.PI).toFixed(1) } });
    // Camera occlusion while moving.
    const occ = cameraOcclusion(deps, site);
    if (occ > 0.5) push({ kind: 'occl', step, s, x, y, z, heading, value: occ, extra: { cam: `${deps.camera.position.x.toFixed(1)},${deps.camera.position.y.toFixed(1)},${deps.camera.position.z.toFixed(1)}` } });
    prevY = y;
    prevPitch = phys.pitch;
    if (s >= e.len - 2) break;
    if (Math.hypot(x - cur.x, z - cur.z) > 30) break;
    if (Math.hypot(x - start.x, z - start.z) > e.len + 80) break;
  }
  const flags: AuditFlag[] = [];
  const typeLimit = new Map<string, number>();
  for (const h of hits) {
    let cls: AuditFlag['class'] = 'probe-yjump', subtype = 'drive-yjump', severity: AuditFlag['severity'] = Math.abs(h.value) > 1.2 ? 'high' : 'medium';
    let desc = `Autopilot drive: car height jumped ${h.value.toFixed(2)} m in one frame on ${e.name || e.id}.`;
    let metrics: AuditFlag['metrics'] = { dy_m: +h.value.toFixed(2), step: h.step, s: +h.s.toFixed(1), edge: e.id, ...h.extra };
    if (h.kind === 'air') {
      cls = 'probe-contact'; subtype = 'airborne-on-road'; severity = 'high';
      desc = `Autopilot drive: ground contact lost for 4 frames while driving ${e.name || e.id}.`;
    } else if (h.kind === 'pitch') {
      cls = 'probe-pitch'; subtype = 'drive-pitch-spike'; severity = h.value > 0.3 ? 'high' : 'medium';
      desc = `Autopilot drive: pitch spiked by ${(h.value * 180 / Math.PI).toFixed(1)}° in one frame on ${e.name || e.id}.`;
      metrics = { pitchDelta_deg: +(h.value * 180 / Math.PI).toFixed(1), ...(h.extra?.pitch !== undefined ? { pitch_deg: h.extra.pitch } : {}), step: h.step, s: +h.s.toFixed(1), edge: e.id };
    } else if (h.kind === 'occl') {
      cls = 'camera-occlusion'; subtype = 'drive-camera-blocked'; severity = 'high';
      desc = `Autopilot drive: camera view of the car was blocked by geometry (${Math.round(h.value * 100)}%) on ${e.name || e.id}.`;
      metrics = { occlusion: +h.value.toFixed(2), ...(h.extra?.cam !== undefined ? { cam: h.extra.cam } : {}), step: h.step, s: +h.s.toFixed(1), edge: e.id };
    }
    const bucket = `${cls}:${Math.round(h.s / 20)}`;
    const count = typeLimit.get(bucket) || 0;
    if (count >= 1) continue;
    typeLimit.set(bucket, count + 1);
    flags.push(mkFlag(site, cls, subtype, severity, h.x, h.y, h.z, h.heading, e.name, metrics, desc, 'probe'));
  }
  return flags;
}

export async function runDriveProbes(
  site: AuditSite,
  deps: ProbeDeps,
  seedFlags: AuditFlag[],
  progress: (msg: string) => void,
  budgetMs = 120000,
): Promise<{ flags: AuditFlag[]; driven: number }> {
  // Every elevated deck/tunnel, plus the roads under/near any static flag.
  const chosen = new Map<string, AuditRoad>();
  for (const e of site.edges) if (e.elevated && e.len > 10 && e.len < 800) chosen.set(e.id, e);
  for (const f of seedFlags) {
    let best: { e: AuditRoad; d: number } | null = null;
    for (const e of site.edges) {
      if (chosen.has(e.id) || e.len < 10 || e.len > 900) continue;
      const n = nearestOnEdge(e, f.position.x, f.position.z);
      if (n.d < 14 && (!best || n.d < best.d)) best = { e, d: n.d };
    }
    if (best) chosen.set(best.e.id, best.e);
  }
  const list = [...chosen.values()].sort((a, b) => a.len - b.len).slice(0, 260);
  const out: AuditFlag[] = [];
  const t0 = performance.now();
  let driven = 0;
  for (const e of list) {
    if (performance.now() - t0 > budgetMs) break;
    progress(`Autopilot probing ${driven}/${list.length}: ${e.name || e.id}`);
    try { out.push(...driveOne(site, deps, e)); } catch (err) { console.warn('[audit] drive', e.id, err); }
    driven++;
    await new Promise<void>((r) => setTimeout(r, 0));
  }
  // Leave the car back at spawn.
  try { deps.physics.resetToSpawn(); } catch { /* ignore */ }
  return { flags: out, driven };
}
