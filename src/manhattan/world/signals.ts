import type { JEnd, Junction } from './roads';

export const SIGNAL_CYCLE = 26;
export const SIGNAL_GREEN_END = 10;
export const SIGNAL_YELLOW_END = 12;
export const SIGNAL_CROSS_OFFSET = 13;
export const SIGNAL_WAVE_SPEED = 12;

/** Red, yellow, green. Kept numeric so the same values reach the lens shader. */
export type SignalPhase = 0 | 1 | 2;

export interface SignalPlan {
  offset: number;
  /** 0 and 1 are the two alternating movements; -1 is a safe permanent red. */
  groups: Map<JEnd, number>;
  priority: JEnd | null;
}

export interface ApproachStop {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
}

const positiveMod = (v: number, m: number) => ((v % m) + m) % m;
const PARALLEL_DOT = 0.94;

export function signalPhaseAt(time: number, offset: number, group: number): SignalPhase {
  if (group < 0) return 0;
  const local = positiveMod(time + offset - (group === 1 ? SIGNAL_CROSS_OFFSET : 0), SIGNAL_CYCLE);
  return local < SIGNAL_GREEN_END ? 2 : local < SIGNAL_YELLOW_END ? 1 : 0;
}

interface Pair {
  a: JEnd;
  b: JEnd;
  score: number;
  key: number[];
}

function bestOppositePair(ends: JEnd[], clsOf: (way: number) => number): Pair | null {
  let best: Pair | null = null;
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    const a = ends[i], b = ends[j];
    const dot = a.dx * b.dx + a.dz * b.dz;
    if (dot > -PARALLEL_DOT) continue;
    const score = (20 - clsOf(a.way) - clsOf(b.way)) * 1000 + (a.half + b.half) * 10 - dot;
    const key = [Math.min(a.way, b.way), Math.max(a.way, b.way), Math.min(a.k, b.k), Math.max(a.k, b.k)];
    let keyCmp = 0;
    if (best) for (let k = 0; k < key.length; k++) if (key[k] !== best.key[k]) { keyCmp = key[k] - best.key[k]; break; }
    if (!best || score > best.score + 1e-6 || (Math.abs(score - best.score) <= 1e-6 && keyCmp < 0)) {
      best = { a, b, score, key };
    }
  }
  return best;
}

function firstByPriority(ends: JEnd[], clsOf: (way: number) => number): JEnd | null {
  let best: JEnd | null = null;
  for (const e of ends) {
    if (!best || clsOf(e.way) < clsOf(best.way) ||
      (clsOf(e.way) === clsOf(best.way) && (e.half > best.half ||
        (e.half === best.half && (e.way < best.way || (e.way === best.way && e.k < best.k)))))) best = e;
  }
  return best;
}

function canonicalDirection(e: JEnd): [number, number] {
  return e.dx < -1e-6 || (Math.abs(e.dx) <= 1e-6 && e.dz < 0) ? [-e.dx, -e.dz] : [e.dx, e.dz];
}

export function makeSignalPlan(J: Junction, ends: JEnd[], clsOf: (way: number) => number): SignalPlan {
  const groups = new Map<JEnd, number>();
  const ordered = [...ends].sort((a, b) =>
    clsOf(a.way) - clsOf(b.way) || b.half - a.half || a.way - b.way || a.k - b.k || a.dir - b.dir);
  const pair = bestOppositePair(ordered, clsOf);
  const priority = pair?.a ?? firstByPriority(ordered, clsOf);
  if (!priority) return { offset: 0, groups, priority: null };
  const [px, pz] = canonicalDirection(priority);

  const assign = (candidates: JEnd[], seed: JEnd, group: number) => {
    const movement: JEnd[] = [];
    for (const e of [seed, ...candidates]) {
      if (groups.has(e)) continue;
      if (movement.every((m) => Math.abs(e.dx * m.dx + e.dz * m.dz) >= PARALLEL_DOT)) {
        groups.set(e, group);
        movement.push(e);
      }
    }
  };
  assign(ordered, priority, 0);

  const remaining = ordered.filter((e) => !groups.has(e));
  const crossingPair = bestOppositePair(remaining, clsOf);
  const crossing = crossingPair?.a ?? firstByPriority(remaining, clsOf);
  if (crossing) assign(remaining, crossing, 1);
  const priorityMovement = ordered.filter((e) => groups.get(e) === 0);
  for (const e of ordered) {
    if (groups.get(e) === 1 && priorityMovement.some((m) => e.dx * m.dx + e.dz * m.dz <= -PARALLEL_DOT)) {
      groups.set(e, -1);
    }
  }
  // Odd-angle arms cannot share either movement without a conflict.
  for (const e of ordered) if (!groups.has(e)) groups.set(e, -1);

  return {
    offset: positiveMod((J.x * px + J.z * pz) / SIGNAL_WAVE_SPEED, SIGNAL_CYCLE),
    groups,
    priority,
  };
}

export function approachStop(J: Junction, end: JEnd): ApproachStop {
  const d = J.radius + 1.0;
  return { x: J.x + end.dx * d, z: J.z + end.dz * d, dirX: -end.dx || 0, dirZ: -end.dz || 0 };
}
