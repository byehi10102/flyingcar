import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { SupercarModel } from '../vehicle/SupercarModel';
import { generateWorldTextures } from '../world/ProceduralTextures';

function createStudioEnv(): THREE.CubeTexture {
  const size = 256;
  const canvases: HTMLCanvasElement[] = [];
  for (let face = 0; face < 6; face++) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    if (face === 2) {
      const grad = g.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, '#2b4264');
      grad.addColorStop(0.5, '#577ba6');
      grad.addColorStop(1, '#18263d');
      g.fillStyle = grad; g.fillRect(0, 0, size, size);
      g.fillStyle = 'rgba(244,250,255,1)';
      g.fillRect(34, 24, 188, 86);
      g.fillStyle = 'rgba(255,242,218,0.82)';
      g.fillRect(18, 156, 220, 46);
    } else if (face === 3) {
      g.fillStyle = '#070c16'; g.fillRect(0, 0, size, size);
      g.fillStyle = 'rgba(44,68,104,0.65)'; g.fillRect(0, 0, size, size * 0.5);
    } else {
      const grad = g.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#15243a');
      grad.addColorStop(0.42, '#41638e');
      grad.addColorStop(0.55, '#0a111d');
      grad.addColorStop(1, '#03050a');
      g.fillStyle = grad; g.fillRect(0, 0, size, size);
      // Long overhead softbox strips for crisp bodywork highlights.
      g.fillStyle = face % 2 === 0 ? 'rgba(238,248,255,1)' : 'rgba(255,232,202,0.98)';
      g.fillRect(size * 0.06, size * 0.12, size * 0.88, size * 0.11);
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(size * 0.18, size * 0.31, size * 0.64, size * 0.055);
      g.fillStyle = face === 0 ? 'rgba(65,170,255,0.95)' : 'rgba(255,132,64,0.9)';
      g.fillRect(size * 0.74, size * 0.4, size * 0.14, size * 0.46);
      g.fillStyle = face === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(120,190,255,0.5)';
      g.fillRect(size * 0.08, size * 0.44, size * 0.07, size * 0.4);
    }
    canvases.push(c);
  }
  const tex = new THREE.CubeTexture(canvases);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSoftGlow(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, color);
  grad.addColorStop(0.35, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function LoadingCar3D({ text, fraction, error }: { text: string; fraction: number; error?: string }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04060a);
    scene.fog = new THREE.FogExp2(0x04060a, 0.038);

    const camera = new THREE.PerspectiveCamera(31, (host.clientWidth || 1) / (host.clientHeight || 1), 0.1, 80);
    camera.position.set(4.9, 1.55, 6.6);
    camera.lookAt(0, 0.66, 0);

    const studioEnv = createStudioEnv();
    const shared = generateWorldTextures();
    scene.environment = studioEnv;

    scene.add(new THREE.HemisphereLight(0xbdd8ff, 0x0a0d14, 0.95));

    const key = new THREE.SpotLight(0xfff4e6, 260, 34, 0.55, 0.5, 1.25);
    key.position.set(4.8, 5.8, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const keyFill = new THREE.DirectionalLight(0xfff6ea, 2.2);
    keyFill.position.set(3.5, 4.2, 5.5);
    scene.add(keyFill);

    const rimBlue = new THREE.SpotLight(0x3da5ff, 380, 30, 0.6, 0.55, 1.2);
    rimBlue.position.set(-4.8, 3.2, -4.4);
    scene.add(rimBlue);

    const rimWarm = new THREE.SpotLight(0xff9552, 200, 24, 0.65, 0.65, 1.3);
    rimWarm.position.set(4.2, 1.7, -4.8);
    scene.add(rimWarm);

    const coolFill = new THREE.DirectionalLight(0x7fb8ff, 1.1);
    coolFill.position.set(-5, 2.5, 4);
    scene.add(coolFill);

    const underGlow = new THREE.PointLight(0x2ea8ff, 26, 9, 1.7);
    underGlow.position.set(0, 0.25, -0.8);
    scene.add(underGlow);

    // Dark polished studio floor + turntable rings.
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1018,
      roughness: 0.3,
      metalness: 0.7,
      envMap: studioEnv,
      envMapIntensity: 2.0,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(10, 96), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const turntable = new THREE.Mesh(
      new THREE.CylinderGeometry(2.55, 2.62, 0.045, 80),
      new THREE.MeshStandardMaterial({ color: 0x0d1118, roughness: 0.28, metalness: 0.85, envMap: studioEnv, envMapIntensity: 1.4 })
    );
    turntable.position.y = 0.022;
    turntable.receiveShadow = true;
    scene.add(turntable);

    const ringCyan = new THREE.Mesh(
      new THREE.RingGeometry(2.66, 2.7, 96),
      new THREE.MeshBasicMaterial({ color: 0x2fb7ff, transparent: true, opacity: 0.62, side: THREE.DoubleSide, toneMapped: false })
    );
    ringCyan.rotation.x = -Math.PI / 2;
    ringCyan.position.y = 0.05;
    scene.add(ringCyan);
    const ringWarm = new THREE.Mesh(
      new THREE.RingGeometry(2.86, 2.885, 96),
      new THREE.MeshBasicMaterial({ color: 0xff8c3a, transparent: true, opacity: 0.34, side: THREE.DoubleSide, toneMapped: false })
    );
    ringWarm.rotation.x = -Math.PI / 2;
    ringWarm.position.y = 0.05;
    scene.add(ringWarm);

    // Soft studio backlights.
    const glowB = makeSoftGlow('rgba(45,145,255,0.5)');
    const glowA = makeSoftGlow('rgba(255,145,70,0.42)');
    const halo1 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowB, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo1.position.set(-3.1, 2.0, -4.0); halo1.scale.set(8, 6, 1); scene.add(halo1);
    const halo2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowA, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo2.position.set(3.2, 1.6, -3.6); halo2.scale.set(7, 5, 1); scene.add(halo2);

    // Dust motes in the studio air.
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(120 * 3);
    for (let i = 0; i < 120; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 13;
      dustPos[i * 3 + 1] = 0.2 + Math.random() * 4.2;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 12 - 1.5;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0x9fd4ff, size: 0.018, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(dust);

    const car = new SupercarModel({ ...shared, envMap: studioEnv });
    car.root.position.set(0, 0.045, 0);
    scene.add(car.root);
    car.updateWingAnimation(0, 0, 0, 0, false);

    const start = performance.now();
    let raf = 0;
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const t = (now - start) / 1000;
      car.root.rotation.y = Math.PI + 0.55 + t * 0.3;
      const p = Math.min(1, Math.max(0, (t - 0.35) / 3.4));
      car.updateWingAnimation(p * p * (3 - 2 * p), 0, 0, 0, false);
      for (const w of car.wheelSpinGroups) w.rotation.x = -t * 1.1;
      camera.position.x = 4.9 + Math.sin(t * 0.28) * 0.34;
      camera.position.y = 1.55 + Math.sin(t * 0.22) * 0.1;
      camera.position.z = 6.6 + Math.cos(t * 0.24) * 0.26;
      camera.lookAt(0, 0.66, 0);
      dust.rotation.y = t * 0.035;
      ringCyan.material.opacity = 0.48 + Math.sin(t * 2.1) * 0.14;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    const onResize = () => {
      const w = host.clientWidth || window.innerWidth, h = host.clientHeight || window.innerHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
      });
      dustGeo.dispose();
      studioEnv.dispose();
      glowA.dispose();
      glowB.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  const pct = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  return (
    <div className="absolute inset-0 z-30 overflow-hidden bg-[#04060a] select-none">
      <div ref={mountRef} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-6 pt-5 sm:px-10 sm:pt-7">
        <div>
          <div className="font-rajdhani text-[10px] font-bold tracking-[0.35em] text-sky-400 uppercase sm:text-xs">AERO-V12 // CITY SERIES</div>
          <div className="mt-0.5 font-orbitron text-lg font-bold tracking-[0.08em] text-white sm:text-2xl">SUPERCAR LOADING BAY</div>
        </div>
        <div className="hidden text-right font-mono-tech text-[10px] leading-relaxed text-slate-500 sm:block">
          <div>ACTIVE MODEL // REAL 3D CITY PACK</div>
          <div>PROJECTION // STREET-LEVEL MESH</div>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-gradient-to-t from-[#04060a] via-[#04060a]/80 to-transparent px-6 pb-7 pt-16 sm:pb-10">
        <div className="flex w-full max-w-md items-end justify-between font-rajdhani text-[11px] font-bold tracking-[0.18em] text-sky-200 uppercase">
          <span>{text}</span>
          <span className="font-mono-tech text-xs text-sky-300">{pct}%</span>
        </div>
        <div className="relative h-1.5 w-full max-w-md overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-300 to-amber-300 shadow-[0_0_18px_rgba(56,189,248,0.75)] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        {error ? (
          <div className="max-w-md text-center font-mono-tech text-[11px] tracking-[0.06em] text-red-300 normal-case">
            {error}
          </div>
        ) : (
          <div className="font-mono-tech text-[10px] tracking-[0.12em] text-slate-500 uppercase">
            Building facades · roofs · storefronts · street network
          </div>
        )}
      </div>
    </div>
  );
}
