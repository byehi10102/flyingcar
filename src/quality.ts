/**
 * One graphics-quality setting for the whole game (default: auto).
 * Each city applies it to its own engine without reloading:
 * - our Three.js car renderer: resolution scale (pixel ratio)
 * - Manhattan (BikeNYC iframe): renderer pixel-ratio cap
 * - San Francisco (RideAroundSF iframe): its quality governor (low / mid / high, plus burn scale)
 * - Toronto (toronto-simulator iframe): its own setQuality (auto / performance / balanced / ultra)
 * - Washington, D.C. (open-dc iframe): window.__dc.setQuality, with an auto tier governor on low/medium/high
 */

export type QualitySetting = 'auto' | 'performance' | 'balanced' | 'ultra';

export const QUALITY_OPTIONS: { id: QualitySetting; label: string; hint: string }[] = [
  { id: 'auto', label: 'Auto', hint: 'Lets each city pick the best balance for this device' },
  { id: 'performance', label: 'Performance', hint: 'Lower resolution, fastest frame rate' },
  { id: 'balanced', label: 'Balanced', hint: 'Sharp picture with a steady frame rate' },
  { id: 'ultra', label: 'Ultra', hint: 'Full detail and highest resolution' },
];

const STORAGE_KEY = 'aero.quality';

/** Phones/tablets: keep embedded engines on their lighter, memory-friendly presets. */
export function isHandheldDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
    if (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1) return true;
    return !!window.matchMedia?.('(pointer: coarse)').matches && !!window.matchMedia?.('(hover: none)').matches;
  } catch {
    return false;
  }
}

export function loadQualitySetting(): QualitySetting {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'auto' || saved === 'performance' || saved === 'balanced' || saved === 'ultra') return saved;
  } catch { /* private mode / storage disabled */ }
  return 'auto';
}

export function saveQualitySetting(q: QualitySetting): void {
  try { localStorage.setItem(STORAGE_KEY, q); } catch { /* ignore */ }
}

/** Pixel ratio for the main Three.js renderer (the car, lights and local textures). */
export function rendererPixelRatio(q: QualitySetting): number {
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  switch (q) {
    case 'performance': return Math.min(dpr, 0.75);
    case 'balanced': return Math.min(dpr, 1);
    case 'ultra': return Math.min(dpr, 2);
    default: return Math.min(dpr, 1.5);
  }
}

type SiteWin = Window & {
  __aeroMotionScale?: number;
  scoot?: { ctx?: { governor?: { pick?: (q: string) => boolean; burn?: number } } };
  __siteCtx?: { quality?: { ratio?: number; __aeroBaseRatio?: number } };
  __sim?: { setQuality?: (q: 'auto' | 'performance' | 'balanced' | 'ultra') => void };
  __dc?: { mode?: string; setQuality?: (q: QualitySetting) => void };
};

/** Only very high speeds soften internal resolution; geometry and texture detail stay intact. */
export function motionResolutionScale(speedMph: number, flying: boolean, previous: number): number {
  const start = flying ? 180 : 120;
  const speed = Number.isFinite(speedMph) ? Math.abs(speedMph) : 0;
  const amount = Math.max(0, Math.min(1, (speed - start) / (flying ? 80 : 60)));
  const target = 1 - Math.round(amount * 4) * 0.02;
  // Hysteresis prevents repeated render-target reallocations near a speed threshold.
  return Math.abs(target - previous) > 0.025 || target === 1 ? target : previous;
}

export function applyMotionQuality(cityId: 'manhattan' | 'sf' | 'toronto' | 'dc', win: Window | null, scale: number): void {
  const w = win as SiteWin | null;
  if (!w) return;
  const next = Math.min(1, Math.max(0.92, Number.isFinite(scale) ? scale : 1));
  const previous = w.__aeroMotionScale ?? 1;
  w.__aeroMotionScale = next;
  if (next === previous || cityId === 'toronto') return;
  // The D.C. bridge reads __aeroMotionScale itself and rescales its post chain in its own frame.
  if (cityId === 'dc') return;
  if (cityId === 'sf') {
    const gov = w.scoot?.ctx?.governor;
    if (gov && typeof gov.burn === 'number') gov.burn = gov.burn / previous * next;
  } else {
    const quality = w.__siteCtx?.quality;
    if (quality && typeof quality.ratio === 'number') {
      quality.ratio = quality.ratio / previous * next;
      w.dispatchEvent(new Event('resize'));
    }
  }
}

/** Applies the setting to the embedded city engine behind the car. Safe to call at any time. */
export function applySiteQuality(cityId: 'manhattan' | 'sf' | 'toronto' | 'dc', win: Window | null, q: QualitySetting): void {
  const w = win as SiteWin | null;
  if (!w) return;
  try {
    if (cityId === 'dc') {
      // The bridge rebuilds post-processing/tier only when the mapped tier changes; Auto keeps its governor.
      const dc = w.__dc;
      if (!dc?.setQuality) return;
      if (dc.mode !== q) dc.setQuality(q);
      return;
    }
    if (cityId === 'toronto') {
      // setQuality() resets calibration and temporal reconstruction; only apply actual changes.
      const sim = w.__sim as { setQuality?: (q: QualitySetting) => void; state?: { quality?: string } } | undefined;
      if (!sim?.setQuality) return;
      const current = sim.state?.quality;
      if (current !== q) sim.setQuality?.(q);
      return;
    }
    if (cityId === 'sf') {
      const gov = w.scoot?.ctx?.governor as
        | { pick?: (q: string) => boolean; burn?: number; fixed?: boolean }
        | undefined;
      if (!gov?.pick) return;
      if (q === 'auto') {
        // Leave the site's own adaptive governor alone unless the user had forced a level.
        if (gov.fixed) {
          gov.burn = w.__aeroMotionScale ?? 1;
          gov.pick('');
        }
      } else if (q === 'performance') {
        gov.burn = w.__aeroMotionScale ?? 1;
        gov.pick('low');
      } else if (q === 'balanced') {
        gov.burn = w.__aeroMotionScale ?? 1;
        gov.pick('mid');
      } else {
        gov.burn = 1.25 * (w.__aeroMotionScale ?? 1);
        gov.pick('high');
      }
      return;
    }
    // Manhattan (BikeNYC): the site's resize handler reads quality.ratio and sets the renderer pixel ratio.
    const quality = w.__siteCtx?.quality;
    if (!quality || typeof quality.ratio !== 'number') return;
    if (quality.__aeroBaseRatio === undefined) quality.__aeroBaseRatio = quality.ratio / (w.__aeroMotionScale ?? 1);
    const base = quality.__aeroBaseRatio;
    quality.ratio = (q === 'auto' ? base : q === 'performance' ? Math.min(base, 0.7) : q === 'balanced' ? Math.min(base, 1) : 2) * (w.__aeroMotionScale ?? 1);
    w.dispatchEvent(new Event('resize'));
  } catch {
    /* the engine may still be starting; it is applied again once ready */
  }
}
