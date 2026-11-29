import { lonLatToXZ } from './data';

export type HoodKind = 'fidi' | 'tribeca' | 'soho' | 'village' | 'lowereast' | 'chinatown' | 'chelsea' | 'midtown' | 'hells' | 'murray' | 'ues' | 'uws' | 'harlem' | 'heights' | 'park' | 'civic' | 'island' | 'campus' | 'bpc' | 'gramercy';
interface H { name: string; lat: number; lon: number; kind: HoodKind }

const HOODS: H[] = [
  { name: 'Battery Park', lat: 40.7033, lon: -74.0170, kind: 'fidi' },
  { name: 'Financial District', lat: 40.7075, lon: -74.0089, kind: 'fidi' },
  { name: 'Civic Center', lat: 40.7137, lon: -74.0040, kind: 'civic' },
  { name: 'Battery Park City', lat: 40.7125, lon: -74.0160, kind: 'bpc' },
  { name: 'Tribeca', lat: 40.7195, lon: -74.0095, kind: 'tribeca' },
  { name: 'SoHo', lat: 40.7233, lon: -74.0020, kind: 'soho' },
  { name: 'NoHo', lat: 40.7272, lon: -73.9935, kind: 'soho' },
  { name: 'Chinatown', lat: 40.7158, lon: -73.9965, kind: 'chinatown' },
  { name: 'Little Italy', lat: 40.7195, lon: -73.9965, kind: 'chinatown' },
  { name: 'Two Bridges', lat: 40.7110, lon: -73.9890, kind: 'lowereast' },
  { name: 'Lower East Side', lat: 40.7165, lon: -73.9850, kind: 'lowereast' },
  { name: 'East Village', lat: 40.7265, lon: -73.9830, kind: 'lowereast' },
  { name: 'Alphabet City', lat: 40.7232, lon: -73.9760, kind: 'lowereast' },
  { name: 'Greenwich Village', lat: 40.7330, lon: -73.9998, kind: 'village' },
  { name: 'West Village', lat: 40.7343, lon: -74.0055, kind: 'village' },
  { name: 'Meatpacking District', lat: 40.7405, lon: -74.0060, kind: 'chelsea' },
  { name: 'Stuyvesant Town', lat: 40.7317, lon: -73.9783, kind: 'gramercy' },
  { name: 'Flatiron District', lat: 40.7410, lon: -73.9897, kind: 'gramercy' },
  { name: 'Gramercy', lat: 40.7370, lon: -73.9840, kind: 'gramercy' },
  { name: 'Chelsea', lat: 40.7465, lon: -74.0014, kind: 'chelsea' },
  { name: 'Kips Bay', lat: 40.7423, lon: -73.9790, kind: 'gramercy' },
  { name: 'Murray Hill', lat: 40.7479, lon: -73.9757, kind: 'murray' },
  { name: 'Koreatown / Midtown South', lat: 40.7476, lon: -73.9866, kind: 'midtown' },
  { name: 'Hudson Yards', lat: 40.7535, lon: -74.0005, kind: 'chelsea' },
  { name: 'Garment District', lat: 40.7536, lon: -73.9925, kind: 'midtown' },
  { name: 'Times Square / Theater District', lat: 40.7585, lon: -73.9850, kind: 'midtown' },
  { name: 'Midtown', lat: 40.7549, lon: -73.9800, kind: 'midtown' },
  { name: 'Midtown East', lat: 40.7560, lon: -73.9720, kind: 'midtown' },
  { name: 'Turtle Bay', lat: 40.7525, lon: -73.9660, kind: 'midtown' },
  { name: 'Sutton Place', lat: 40.7580, lon: -73.9605, kind: 'ues' },
  { name: "Hell's Kitchen", lat: 40.7640, lon: -73.9910, kind: 'hells' },
  { name: 'Lincoln Square', lat: 40.7740, lon: -73.9850, kind: 'uws' },
  { name: 'Lenox Hill', lat: 40.7690, lon: -73.9600, kind: 'ues' },
  { name: 'Upper East Side', lat: 40.7770, lon: -73.9565, kind: 'ues' },
  { name: 'Yorkville', lat: 40.7770, lon: -73.9490, kind: 'ues' },
  { name: 'Carnegie Hill', lat: 40.7855, lon: -73.9555, kind: 'ues' },
  { name: 'Upper West Side', lat: 40.7870, lon: -73.9770, kind: 'uws' },
  { name: 'Manhattan Valley', lat: 40.7980, lon: -73.9680, kind: 'uws' },
  { name: 'Central Park', lat: 40.7829, lon: -73.9654, kind: 'park' },
  { name: 'Morningside Heights', lat: 40.8090, lon: -73.9630, kind: 'campus' },
  { name: 'Manhattanville', lat: 40.8180, lon: -73.9570, kind: 'harlem' },
  { name: 'Harlem', lat: 40.8100, lon: -73.9465, kind: 'harlem' },
  { name: 'East Harlem', lat: 40.7960, lon: -73.9390, kind: 'harlem' },
  { name: 'Hamilton Heights', lat: 40.8250, lon: -73.9500, kind: 'harlem' },
  { name: 'Sugar Hill', lat: 40.8300, lon: -73.9420, kind: 'harlem' },
  { name: 'Washington Heights', lat: 40.8470, lon: -73.9390, kind: 'heights' },
  { name: 'Fort George', lat: 40.8590, lon: -73.9290, kind: 'heights' },
  { name: 'Inwood', lat: 40.8680, lon: -73.9210, kind: 'heights' },
  { name: 'Marble Hill', lat: 40.8760, lon: -73.9115, kind: 'heights' },
  { name: 'Roosevelt Island', lat: 40.7615, lon: -73.9500, kind: 'island' },
  { name: "Randall's / Wards Island", lat: 40.7930, lon: -73.9210, kind: 'island' },
  { name: 'Governors Island', lat: 40.6895, lon: -74.0168, kind: 'island' },
];

const pts = HOODS.map((h) => ({ ...h, xz: lonLatToXZ(h.lon, h.lat) }));

export function hoodAt(x: number, z: number): { name: string; kind: HoodKind } {
  let best = pts[0], bd = 1e18;
  for (const p of pts) { const d = (p.xz[0] - x) ** 2 + (p.xz[1] - z) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}

export const hoodList = pts;
