// Converts between the BikeNYC world frame (Transverse Mercator, origin 40.7233/-74.0003)
// and this game's metric frame (origin 40.758/-73.9855). Same math used to project the
// bike-city building packs, so the embedded renderer and game physics agree on positions.
const H = Math.PI / 180;
const K0 = 0.9996;
const CM = -75 * H;
const FE = 5e5;
const F = 1 / 298.257223563;
const E = Math.sqrt(F * (2 - F));
const NF = F / (2 - F);
const A_ = 6378137 / 1.0016792203863838;
const C = A_ * (1 + NF ** 2 / 4 + NF ** 4 / 64) * K0;
const W = [NF / 2 - 2 * NF ** 2 / 3 + 5 * NF ** 3 / 16, 13 * NF ** 2 / 48 - 3 * NF ** 3 / 5, 61 * NF ** 3 / 240];
const LAT0 = 40.7233;
const LON0 = -74.0003;
const GAME = { LAT0: 40.758, LON0: -73.9855, KX: 84422.7, KZ: 111050 };

function forward(lat: number, lon: number): [number, number] {
  const n = Math.sin(lat * H);
  const r = lon * H - CM;
  const i = Math.sinh(Math.atanh(n) - E * Math.atanh(E * n));
  const a = Math.atan2(i, Math.cos(r));
  const o = Math.asinh(Math.sin(r) / Math.hypot(i, Math.cos(r)));
  let s = a;
  let c = o;
  for (let t = 0; t < 3; t++) {
    const k = 2 * t + 2;
    const fw = W[t];
    s += fw * Math.sin(k * a) * Math.cosh(k * o);
    c += fw * Math.cos(k * a) * Math.sinh(k * o);
  }
  return [FE + C * c, C * s];
}

const [TE, EE] = forward(LAT0, LON0);

function toLocal(lat: number, lon: number): [number, number] {
  const [E_, N_] = forward(lat, lon);
  return [E_ - TE, EE - N_];
}

function toLatLon(x: number, z: number): [number, number] {
  const E_ = TE + x;
  const N_ = EE - z;
  const s = N_ / C;
  const c = (E_ - FE) / C;
  let a = s;
  let o = c;
  for (let it = 0; it < 5; it++) {
    let ds = 0;
    let dc = 0;
    for (let t = 0; t < 3; t++) {
      const k = 2 * t + 2;
      const fw = W[t];
      ds += fw * Math.sin(k * a) * Math.cosh(k * o);
      dc += fw * Math.cos(k * a) * Math.sinh(k * o);
    }
    a = s - ds;
    o = c - dc;
  }
  const r = Math.atan2(Math.sinh(o), Math.cos(a));
  const i = Math.cos(r) * Math.tan(a);
  const q = Math.asinh(i);
  let n = Math.tanh(q);
  for (let it = 0; it < 6; it++) {
    const fn = Math.atanh(n) - E * Math.atanh(E * n) - q;
    const df = (1 - E * E) / ((1 - n * n) * (1 - E * E * n * n));
    n -= fn / df;
  }
  return [Math.asin(n) / H, (CM + r) / H];
}

export function localToGame(x: number, z: number): [number, number] {
  const [lat, lon] = toLatLon(x, z);
  return [(lon - GAME.LON0) * GAME.KX, -(lat - GAME.LAT0) * GAME.KZ];
}

export function gameToLocal(gx: number, gz: number): [number, number] {
  const lon = GAME.LON0 + gx / GAME.KX;
  const lat = GAME.LAT0 - gz / GAME.KZ;
  return toLocal(lat, lon);
}

/** BikeNYC's starting dock / rider point in its own world frame. */
export const SITE_RIDER_SPAWN = { x: -386.7565, z: -1332.1677 };
