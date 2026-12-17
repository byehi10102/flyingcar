export type ImpactZone = 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT' | 'LEFT_WING' | 'RIGHT_WING' | 'BOTTOM' | 'TOP';

/** Six damped crush springs with plastic rest positions, in vehicle-local space. */
export class CrumpleBody {
  readonly offset = new Float64Array(6);
  readonly velocity = new Float64Array(6);
  readonly rest = new Float64Array(6);

  reset() { this.offset.fill(0); this.velocity.fill(0); this.rest.fill(0); }

  impact(zone: ImpactZone, severity: number) {
    if (!Number.isFinite(severity) || severity <= 0) return;
    const i = zone === 'FRONT' ? 0 : zone === 'REAR' ? 1 :
      zone === 'LEFT' || zone === 'LEFT_WING' ? 2 : zone === 'RIGHT' || zone === 'RIGHT_WING' ? 3 : zone === 'TOP' ? 4 : 5;
    const strength = Math.min(1, severity / 65);
    this.rest[i] = Math.min(0.52, this.rest[i] + strength * 0.22);
    this.velocity[i] = Math.min(3, this.velocity[i] + strength * 2.5);
  }

  step(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const elapsed = Math.min(dt, 0.1), steps = Math.ceil(elapsed * 240), h = elapsed / steps;
    for (let s = 0; s < steps; s++) for (let i = 0; i < 6; i++) {
      this.velocity[i] += (100 * (this.rest[i] - this.offset[i]) - 13 * this.velocity[i]) * h;
      this.offset[i] += this.velocity[i] * h;
    }
  }
}
