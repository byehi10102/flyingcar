/** Browser Performance entries let load probes compare cold/warm starts without UI overhead. */
export function markCityLoad(city: string, stage: 'start' | 'city' | 'ready' | 'error'): void {
  const name = `aero:${city}:${stage}`;
  performance.clearMarks(name);
  performance.mark(name);
  if (stage !== 'start' && performance.getEntriesByName(`aero:${city}:start`).length) {
    const measure = `aero:${city}:start-to-${stage}`;
    performance.clearMeasures(measure);
    performance.measure(measure, `aero:${city}:start`, name);
  }
}
