/**
 * One graphics-quality setting for the whole game (default: auto).
 * Each city applies it to its own engine without reloading:
 * - our Three.js car renderer: resolution scale (pixel ratio)
 * - Manhattan (BikeNYC iframe): renderer pixel-ratio cap
 * - San Francisco (RideAroundSF iframe): its quality governor (low / mid / high, plus burn scale)
 * - Toronto (toronto-simulator iframe): its own setQuality (auto / performance / balanced / ultra)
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
  scoot?: { ctx?: { governor?: { pick?: (q: string) => boolean; burn?: number } } };
  __siteCtx?: { quality?: { ratio?: number; __aeroBaseRatio?: number } };
  __sim?: { setQuality?: (q: 'auto' | 'performance' | 'balanced' | 'ultra') => void };
};

/** Applies the setting to the embedded city engine behind the car. Safe to call at any time. */
export function applySiteQuality(cityId: 'manhattan' | 'sf' | 'toronto', win: Window | null, q: QualitySetting): void {
  const w = win as SiteWin | null;
  if (!w) return;
  try {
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
          gov.burn = 1;
          gov.pick('');
        }
      } else if (q === 'performance') {
        gov.burn = 1;
        gov.pick('low');
      } else if (q === 'balanced') {
        gov.burn = 1;
        gov.pick('mid');
      } else {
        gov.burn = 1.25;
        gov.pick('high');
      }
      return;
    }
    // Manhattan (BikeNYC): the site's resize handler reads quality.ratio and sets the renderer pixel ratio.
    const quality = w.__siteCtx?.quality;
    if (!quality || typeof quality.ratio !== 'number') return;
    if (quality.__aeroBaseRatio === undefined) quality.__aeroBaseRatio = quality.ratio;
    const base = quality.__aeroBaseRatio;
    quality.ratio = q === 'auto' ? base : q === 'performance' ? Math.min(base, 0.7) : q === 'balanced' ? Math.min(base, 1) : 2;
    w.dispatchEvent(new Event('resize'));
  } catch {
    /* the engine may still be starting; it is applied again once ready */
  }
}
