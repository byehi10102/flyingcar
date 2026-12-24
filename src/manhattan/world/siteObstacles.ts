import { WorldData, demAt } from './data';
import { SIDEWALK } from './roads';
import { PropCollider, PropColliderKind } from './props';

const CELL = 16;
const cellKey = (ix: number, iz: number) => (ix + 2048) * 8192 + (iz + 2048);

// Type codes written by the offline extractor for public/models/site-obstacles.bin.
const KINDS: PropColliderKind[] = [
  'tree', 'lamp', 'signal', 'sign', 'hydrant', 'bollard',
  'bench', 'rack', 'basket', 'meter', 'busstop',
];

/**
 * Street-level collision for the embedded BikeNYC city: tree trunks, lamps, signals,
 * signs, hydrants, racks, benches, kiosks and other solid sidewalk objects extracted
 * from BikeNYC's own world packs + tree census. Cells are materialised lazily.
 */
export class SiteObstacles {
  private readonly dv: DataView;
  private readonly cells = new Map<number, number[]>();
  private readonly built = new Map<number, PropCollider[]>();

  constructor(
    buf: ArrayBuffer,
    private readonly w: WorldData,
    private readonly onRoad?: (x: number, z: number) => boolean,
  ) {
    this.dv = new DataView(buf);
    if (this.dv.getUint32(0, true) !== 0x53424f53) throw new Error('Invalid site obstacle asset');
    const count = this.dv.getUint32(8, true);
    const base = this.dv.getUint32(12, true);
    for (let i = 0; i < count; i++) {
      const o = base + i * 16;
      const x = this.dv.getFloat32(o, true);
      const z = this.dv.getFloat32(o + 4, true);
      const k = cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
      let a = this.cells.get(k);
      if (!a) this.cells.set(k, (a = []));
      a.push(o);
    }
  }

  private cell(ix: number, iz: number): PropCollider[] {
    const k = cellKey(ix, iz);
    let list = this.built.get(k);
    if (list) return list;
    list = [];
    for (const o of this.cells.get(k) || []) {
      const x = this.dv.getFloat32(o, true);
      const z = this.dv.getFloat32(o + 4, true);
      const radius = this.dv.getUint16(o + 8, true) / 100;
      const height = this.dv.getUint16(o + 10, true) / 100;
      const kind = KINDS[this.dv.getUint8(o + 12)] || 'sign';
      // Raw BikeNYC point positions can sit slightly inside the carriageway even when the
      // site renderer shifts the visible object onto the sidewalk; never collide with those.
      if (this.onRoad && this.onRoad(x, z)) continue;
      list.push({
        kind, x, y: demAt(this.w, x, z) + SIDEWALK, z, rot: 0,
        radius, height, broken: false, mesh: null, instanceId: -1,
      });
    }
    this.built.set(k, list);
    return list;
  }

  query(x: number, z: number, outProps: PropCollider[]): void {
    outProps.length = 0;
    const ix = Math.floor(x / CELL);
    const iz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const p of this.cell(ix + dx, iz + dz)) {
          if (!p.broken) outProps.push(p);
        }
      }
    }
  }

  breakProp(p: PropCollider): void {
    if (p.broken) return;
    p.broken = true;
    if (p.peer) p.peer.broken = true;
  }
}

export async function loadSiteObstacles(
  w: WorldData,
  url: string,
  onRoad?: (x: number, z: number) => boolean,
): Promise<SiteObstacles> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Site obstacle asset failed (${res.status})`);
  return new SiteObstacles(await res.arrayBuffer(), w, onRoad);
}
