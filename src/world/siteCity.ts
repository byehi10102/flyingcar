import { legacyCityRequested } from '../manhattan/world/cityModel';
import { gameToLocal } from '../manhattan/world/siteCoords';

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
  'bikenyc/index.html?ride=1&no=cars,traffic,crowd,people,bike,ride,tricks,rider.body,rider.motion,' +
  'sound,credits,ui,film,eggs,clutter,rooms,boats,tram,wires';

/**
 * BikeNYC also models the cities around Manhattan (Jersey City, Hoboken, Brooklyn, Queens, the Bronx…)
 * as low-detail "shore" land + buildings, but the game's OSM dataset only covers Manhattan.
 * The embedded engine answers ground queries for that shore, so ManhattanCity uses it as a fallback
 * whenever the OSM land mask has no land.
 */
type ShoreProbe = (lx: number, lz: number) => { water: boolean; y: number };
let shoreProbe: ShoreProbe | null = null;

export function setShoreProbe(fn: ShoreProbe | null): void {
  shoreProbe = fn;
}

/** Ground info for an area outside the OSM dataset, in game coordinates. */
export function shoreAt(gx: number, gz: number): { water: boolean; y: number } | null {
  if (!shoreProbe) return null;
  const [lx, lz] = gameToLocal(gx, gz);
  return shoreProbe(lx, lz);
}
