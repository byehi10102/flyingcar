import { legacyCityRequested } from '../manhattan/world/cityModel';

/** True when the embedded BikeNYC renderer is the city (default). `?siteCity=0` or legacy flags restore the old visuals. */
export function siteCityEnabled(): boolean {
  if (legacyCityRequested()) return false;
  if (typeof location !== 'undefined') {
    const q = new URLSearchParams(location.search);
    if (q.get('siteCity') === '0') return false;
  }
  return true;
}

// `no=` removes BikeNYC's traffic, parked/moving cars, crowds, bike/rider and other heavy or
// non-city systems so only the detailed city, streets and the player's supercar remain.
export const SITE_FRAME_PATH =
  'bikenyc/index.html?ride=1&no=cars,traffic,crowd,bike,ride,tricks,rider.body,rider.motion,' +
  'sound,credits,ui,film,eggs,clutter,rooms,boats,tram,wires';
