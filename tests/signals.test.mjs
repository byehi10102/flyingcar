import assert from 'node:assert/strict';
import {
  SIGNAL_CYCLE,
  approachStop,
  makeSignalPlan,
  signalPhaseAt,
} from '../src/manhattan/world/signals.ts';

const RED = 0, YELLOW = 1, GREEN = 2;
let assertions = 0;
const eq = (actual, expected, message) => { assert.equal(actual, expected, message); assertions++; };

// Exact 26-second phase boundaries from the approved design.
for (const [t, primary, crossing] of [
  [0, GREEN, RED], [9.999, GREEN, RED], [10, YELLOW, RED],
  [11.999, YELLOW, RED], [12, RED, RED], [12.999, RED, RED],
  [13, RED, GREEN], [22.999, RED, GREEN], [23, RED, YELLOW],
  [24.999, RED, YELLOW], [25, RED, RED], [26, GREEN, RED],
]) {
  eq(signalPhaseAt(t, 0, 0), primary, `primary phase at ${t}`);
  eq(signalPhaseAt(t, 0, 1), crossing, `crossing phase at ${t}`);
}
eq(SIGNAL_CYCLE, 26, 'approved cycle length');
eq(signalPhaseAt(-1, 0, 0), RED, 'negative clock wraps safely');
eq(signalPhaseAt(-1, 0, 1), RED, 'negative crossing clock wraps safely');
eq(signalPhaseAt(26 * 1000 + 5, 0, 0), GREEN, 'large clock wraps safely');
eq(signalPhaseAt(5, 0, -1), RED, 'unassigned arm is always red');

let sawClearance = 0;
for (let t = -80; t <= 80; t += 0.05) {
  const a = signalPhaseAt(t, 3.7, 0), b = signalPhaseAt(t, 3.7, 1);
  assert.ok(!(a !== RED && b !== RED), `conflicting active phases at ${t}`);
  if (a === RED && b === RED) sawClearance++;
  assertions++;
}
assert.ok(sawClearance > 0, 'cycle includes all-red clearance'); assertions++;

const end = (way, dx, dz, half = 6) => ({
  way, k: 0, dir: 1, dx, dz, half,
  ang: Math.atan2(dz, dx), trimPos: 0, trimNeg: 0,
});
const junction = (ends, x = 120, z = 240) => ({
  x, z, ends, fillets: [], radius: 7, cross: 7, minCls: 3, isMerge: false,
});
const classes = new Map([[1, 3], [2, 3], [3, 4], [4, 4], [5, 4]]);
const clsOf = (way) => classes.get(way) ?? 5;
const E = end(1, 1, 0, 7), W = end(2, -1, 0, 7);
const N = end(3, 0, 1, 5), S = end(4, 0, -1, 5);
const diagonal = end(5, Math.SQRT1_2, Math.SQRT1_2, 4);

const baseEnds = [E, W, N, S];
const plan = makeSignalPlan(junction(baseEnds), baseEnds, clsOf);
eq(plan.groups.get(E), 0, 'east is priority');
eq(plan.groups.get(W), 0, 'west shares the opposite priority phase');
eq(plan.groups.get(N), 1, 'north is crossing');
eq(plan.groups.get(S), 1, 'south shares the opposite crossing phase');
eq(plan.offset, 10, '120m along +X at 12m/s gives a 10s offset');
for (let t = 0; t < SIGNAL_CYCLE; t += 0.1) {
  eq(signalPhaseAt(t, plan.offset, plan.groups.get(E)), signalPhaseAt(t, plan.offset, plan.groups.get(W)), 'opposite priority arms match');
  eq(signalPhaseAt(t, plan.offset, plan.groups.get(N)), signalPhaseAt(t, plan.offset, plan.groups.get(S)), 'opposite crossing arms match');
}

const shuffledEnds = [S, E, N, W];
const shuffled = makeSignalPlan(junction(shuffledEnds), shuffledEnds, clsOf);
eq(shuffled.offset, plan.offset, 'arm order cannot change offset');
for (const arm of baseEnds) eq(shuffled.groups.get(arm), plan.groups.get(arm), `arm ${arm.way} grouping is deterministic`);

const fiveEnds = [E, W, N, S, diagonal];
const five = makeSignalPlan(junction(fiveEnds), fiveEnds, clsOf);
eq(five.groups.get(diagonal), -1, 'incompatible fifth arm stays red');
eq(five.groups.get(N), 1, 'compatible crossing pair is retained with fifth arm');
eq(five.groups.get(S), 1, 'opposite compatible crossing arm is retained');

const fanAngle = Math.PI * 35 / 180;
const fanA = end(6, Math.cos(fanAngle), Math.sin(fanAngle), 4);
const fanB = end(7, Math.cos(fanAngle), -Math.sin(fanAngle), 4);
const fanEnds = [E, W, N, S, fanA, fanB];
const fan = makeSignalPlan(junction(fanEnds), fanEnds, clsOf);
eq(fan.groups.get(fanA), -1, 'first non-parallel fan arm stays red');
eq(fan.groups.get(fanB), -1, 'conflicting fan arms cannot share the priority green');

const splitA = end(10, 0.0812150196, -0.9966966041);
const splitB = end(11, -0.4388305885, -0.8985698162);
const splitC = end(12, 0.1830249985, 0.9831082595);
const splitEnds = [splitA, splitB, splitC];
const split = makeSignalPlan(junction(splitEnds), splitEnds, clsOf);
eq(split.groups.get(splitA), 0, 'priority through arm is retained');
eq(split.groups.get(splitC), 0, 'opposite priority through arm is retained');
eq(split.groups.get(splitB), -1, 'skewed arm cannot oppose its strict-opposite partner');

const teeEnds = [E, W, N];
const tee = makeSignalPlan(junction(teeEnds), teeEnds, clsOf);
eq(tee.groups.get(E), 0, 'T through street east');
eq(tee.groups.get(W), 0, 'T through street west');
eq(tee.groups.get(N), 1, 'T terminating street');

const stop = approachStop(junction(baseEnds), E);
eq(stop.x, 128, 'stop line is one metre beyond the junction radius');
eq(stop.z, 240, 'stop line stays on the approach axis');
eq(stop.dirX, -1, 'incoming travel faces west');
eq(stop.dirZ, 0, 'incoming travel has no Z component');

console.log(`signals: ${assertions} assertions passed`);
