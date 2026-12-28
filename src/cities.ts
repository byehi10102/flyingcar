export type CityId = 'manhattan' | 'sf' | 'toronto' | 'dc';

export interface CityChoice {
  id: CityId;
  name: string;
  region: string;
  tagline: string;
  detail: string;
  snapshot: string;
}

export const CITIES: CityChoice[] = [
  {
    id: 'manhattan',
    name: 'Manhattan',
    region: 'NEW YORK CITY',
    tagline: 'Midtown, Central Park & the Hudson',
    detail: 'Dense skyscraper streets, bridges and the classic island grid.',
    snapshot: 'cities/manhattan.jpg',
  },
  {
    id: 'sf',
    name: 'San Francisco',
    region: 'CALIFORNIA',
    tagline: 'Nob Hill, the Bay & Golden Gate',
    detail: 'Steep hills, Victorian blocks, cable-car streets and ocean views.',
    snapshot: 'cities/sanfrancisco.jpg',
  },
  {
    id: 'toronto',
    name: 'Toronto',
    region: 'ONTARIO',
    tagline: 'City Hall, CN Tower & the Harbour',
    detail: 'Downtown towers, Queen Street, Nathan Phillips Square and the lake.',
    snapshot: 'cities/toronto.jpg',
  },
  {
    id: 'dc',
    name: 'Washington, D.C.',
    region: 'DISTRICT OF COLUMBIA',
    tagline: 'The Mall, Capitol Hill & the Potomac',
    detail: 'Monuments, museums, Pennsylvania Avenue and the real District grid.',
    snapshot: 'cities/washington-dc.jpg',
  },
];

/** `?city=manhattan`, `?city=sf`, `?city=toronto` or `?city=dc` skips the picker; with no parameter the picker is shown. */
export function cityFromQuery(): CityId | null {
  if (typeof location === 'undefined') return null;
  const c = new URLSearchParams(location.search).get('city');
  if (c === 'sf' || c === 'sanfrancisco') return 'sf';
  if (c === 'toronto' || c === 'to' || c === 'yyz') return 'toronto';
  if (c === 'dc' || c === 'washington' || c === 'washingtondc' || c === 'washington-dc') return 'dc';
  if (c === 'manhattan' || c === 'nyc') return 'manhattan';
  return null;
}

/** Keeps the chosen city in the URL so a reload or crash lands back in that city, not the picker. */
export function setCityQuery(id: CityId | null): void {
  if (typeof location === 'undefined' || !window.history?.replaceState) return;
  const url = new URL(location.href);
  if (id) url.searchParams.set('city', id);
  else url.searchParams.delete('city');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}
