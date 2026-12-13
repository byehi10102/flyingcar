import * as THREE from 'three';
import { G } from './materials';
import { SIGNAL_CROSS_OFFSET, SIGNAL_CYCLE, SIGNAL_GREEN_END, SIGNAL_YELLOW_END } from './signals';

/** Unlit lenses whose phase comes from the same deterministic clock as the CPU query. */
export function makeSignalLensMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  m.customProgramCacheKey = () => 'signal-cycle-v1';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = G.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aGlow;
        attribute vec2 aSignal;
        varying float vLamp;
        varying vec2 vSignal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLamp = aGlow;
        vSignal = aSignal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime;
        varying float vLamp;
        varying vec2 vSignal;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float local = mod(uTime + vSignal.y - (vSignal.x > 0.5 ? ${SIGNAL_CROSS_OFFSET.toFixed(1)} : 0.0), ${SIGNAL_CYCLE.toFixed(1)});
        float activeLamp = local < ${SIGNAL_GREEN_END.toFixed(1)} ? 2.0 : local < ${SIGNAL_YELLOW_END.toFixed(1)} ? 1.0 : 0.0;
        float lampOn = vSignal.x < -0.5 ? (vLamp < 0.5 ? 1.0 : 0.0) : 1.0 - step(0.25, abs(vLamp - activeLamp));
        diffuseColor.rgb *= mix(0.055, 1.65, lampOn);`);
  };
  return m;
}
