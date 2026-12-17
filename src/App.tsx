import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { MobileControls } from './components/MobileControls';
import { SupercarAvionicsHud } from './components/SupercarAvionicsHud';
import { InputState, PhysicsEngine } from './physics/PhysicsEngine';
import { TelemetryData } from './types/game';
import { SupercarModel } from './vehicle/SupercarModel';
import { buildManhattanCity } from './world/CityBuilder';
import { MinimapData } from './world/ManhattanCity';
import { generateWorldTextures } from './world/ProceduralTextures';

const INITIAL_TELEMETRY: TelemetryData = {
  mode: 'DRIVING',
  wingStatus: 'STOWED',
  wingProgress: 0,
  wingTarget: 0,
  speedMph: 0,
  speedKts: 0,
  rpm: 1100,
  gear: 'N',
  throttle: 0,
  brake: 0,
  altitudeFeet: 0,
  altitudeAglFeet: 0,
  verticalSpeedFpm: 0,
  headingDeg: 0,
  pitchDeg: 0,
  rollDeg: 0,
  positionX: 0,
  positionZ: 0,
  liftRatio: 0,
  takeoffReady: false,
  stallWarning: false,
  landingAligned: true,
  surfaceType: 'ROAD',
  districtName: 'TIMES SQUARE / THEATER DISTRICT',
  health: 100,
  damage: {
    frontBumper: 0,
    rearDiffuser: 0,
    leftDoor: 0,
    rightDoor: 0,
    windshield: 0,
    leftWing: 0,
    rightWing: 0,
    wheelFL: 0,
    wheelFR: 0,
    wheelRL: 0,
    wheelRR: 0,
    engine: 0,
  },
  statusBanner: 'VEHICLE & SYSTEMS READY — PRESS [F] TO UNFOLD WINGS AT ANY TIME',
  statusBannerSeverity: 'ready',
  fps: 60,
};

function detectMobileOrTabletDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const navWithUAData = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (navWithUAData.userAgentData?.mobile) return true;
  const ua = navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua)) {
    return true;
  }
  // iPadOS 13+ Safari reports desktop Macintosh UA with multi-touch support
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) {
    return true;
  }
  // Touchscreen laptops can be small and report touch points, but their primary input is still fine.
  if (
    window.matchMedia?.('(pointer: coarse)').matches &&
    window.matchMedia?.('(hover: none)').matches
  ) {
    return true;
  }
  return false;
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const physicsRef = useRef<PhysicsEngine | null>(null);
  const touchInputRef = useRef<InputState>({
    w: false,
    s: false,
    a: false,
    d: false,
    space: false,
    arrowUp: false,
    arrowDown: false,
    arrowLeft: false,
    arrowRight: false,
  });
  const [isMobile, setIsMobile] = useState<boolean>(() => detectMobileOrTabletDevice());
  const [telemetry, setTelemetry] = useState<TelemetryData>(INITIAL_TELEMETRY);
  const [minimap, setMinimap] = useState<MinimapData | null>(null);
  const [loading, setLoading] = useState<{ text: string; fraction: number } | null>({
    text: 'Preparing real Manhattan dataset',
    fraction: 0,
  });

  useEffect(() => {
    const coarseMq = window.matchMedia?.('(pointer: coarse)');
    const hoverMq = window.matchMedia?.('(hover: none)');

    const syncDeviceType = () => {
      const detected = detectMobileOrTabletDevice();
      setIsMobile(detected);
      if (!detected) {
        const t = touchInputRef.current;
        t.w = t.s = t.a = t.d = t.space = false;
        t.arrowUp = t.arrowDown = t.arrowLeft = t.arrowRight = false;
      }
    };

    coarseMq?.addEventListener?.('change', syncDeviceType);
    hoverMq?.addEventListener?.('change', syncDeviceType);

    return () => {
      coarseMq?.removeEventListener?.('change', syncDeviceType);
      hoverMq?.removeEventListener?.('change', syncDeviceType);
    };
  }, []);

  const handleToggleWings = useCallback(() => {
    physicsRef.current?.toggleWings();
  }, []);

  const WORLD_BUILD_REV = 'manhattan-flat-sidewalks-v16';

  const handleResetVehicle = useCallback(() => {
    physicsRef.current?.resetToSpawn();
  }, []);

  const handleRepairVehicle = useCallback(() => {
    physicsRef.current?.repairInPlace();
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let cleanup: (() => void) | null = null;

    const init = async () => {
      // 1. Initialize WebGL Renderer with ACES Filmic Tone Mapping & Hardware Early-Z Depth Buffer
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // 2. Scene & Atmospheric Sunny Daylight Sky + Horizon Haze
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x5fa2e2);
      scene.fog = new THREE.FogExp2(0xbad6f2, 0.00013);

      const camera = new THREE.PerspectiveCamera(
        62,
        window.innerWidth / window.innerHeight,
        0.65,
        18000
      );

      // 3. Sunny Daylight Lighting (Hemisphere Sky Bounce + Shadow-Casting Sun)
      const hemiLight = new THREE.HemisphereLight(0xdbeeff, 0x3b424c, 0.68);
      hemiLight.position.set(0, 500, 0);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
      const sunDirection = new THREE.Vector3(150, 260, 130).normalize();
      sunLight.position.copy(sunDirection).multiplyScalar(360);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 2048;
      sunLight.shadow.mapSize.height = 2048;
      sunLight.shadow.camera.near = 20;
      sunLight.shadow.camera.far = 620;
      const shadowBound = 135;
      sunLight.shadow.camera.left = -shadowBound;
      sunLight.shadow.camera.right = shadowBound;
      sunLight.shadow.camera.top = shadowBound;
      sunLight.shadow.camera.bottom = -shadowBound;
      sunLight.shadow.camera.updateProjectionMatrix();
      sunLight.shadow.bias = -0.0001;
      sunLight.shadow.normalBias = 0.08;
      scene.add(sunLight);
      scene.add(sunLight.target);

      const sunDisc = new THREE.Mesh(
        new THREE.SphereGeometry(22, 20, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff3cf, toneMapped: false, fog: false }),
      );
      sunDisc.frustumCulled = false;
      scene.add(sunDisc);
      const glowCanvas = document.createElement('canvas');
      glowCanvas.width = glowCanvas.height = 128;
      const glowContext = glowCanvas.getContext('2d')!;
      const glow = glowContext.createRadialGradient(64, 64, 0, 64, 64, 64);
      glow.addColorStop(0, 'rgba(255,245,210,0.65)');
      glow.addColorStop(0.15, 'rgba(255,236,190,0.2)');
      glow.addColorStop(1, 'rgba(255,236,190,0)');
      glowContext.fillStyle = glow;
      glowContext.fillRect(0, 0, 128, 128);
      const glowTexture = new THREE.CanvasTexture(glowCanvas);
      const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
      sunGlow.scale.set(220, 220, 1);
      scene.add(sunGlow);

      // High-altitude fair-weather cumulus cloud layer
      const cloudGroup = new THREE.Group();
      const cloudMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.42,
      });
      const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
      const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, 65);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 65; i++) {
        const angle = (i / 65) * Math.PI * 2;
        const radius = 350 + ((i * 173) % 1650);
        dummy.position.set(
          Math.cos(angle) * radius,
          520 + (i % 5) * 35,
          Math.sin(angle) * radius
        );
        dummy.scale.set(140 + (i % 4) * 55, 14 + (i % 3) * 6, 95 + (i % 5) * 40);
        dummy.updateMatrix();
        cloudInst.setMatrixAt(i, dummy.matrix);
      }
      cloudGroup.add(cloudInst);
      scene.add(cloudGroup);

      // 4. Real-data Manhattan city (OSM + NYC Open Data + DEM), streamed in chunks
      const cityWorld = await buildManhattanCity((text, fraction) => {
        if (!disposed) setLoading({ text, fraction });
      });
      if (disposed) {
        renderer.dispose();
        return;
      }
      scene.add(cityWorld.group);

      const textures = generateWorldTextures();
      scene.environment = textures.envMap;

      const supercar = new SupercarModel(textures);
      scene.add(supercar.root);

      // 5. Initialize Physics Engine (WASD / Space / F / Q / R / arrows)
      const physics = new PhysicsEngine(supercar, cityWorld, scene, camera);
      physicsRef.current = physics;
      setMinimap(cityWorld.minimap);

      // Link the extra-PointLight shader variant now, behind the loading screen.
      // Without this the first explosion relinks every city material and freezes
      // the frame for ~1.7s on some drivers.
      scene.add(physics.explosionLight);
      await renderer.compileAsync(scene, camera);
      scene.remove(physics.explosionLight);
      if (disposed) {
        renderer.dispose();
        return;
      }
      setLoading(null);

      // Dev-only inspection hook for visual verification (not in production build)
      if (import.meta.env.DEV) {
        (window as unknown as Record<string, unknown>).__dbg = {
          tp: (x: number, z: number, heading = 0) => {
            (physics as unknown as { forwardSpeed: number }).forwardSpeed = 0;
            physics.velocity.set(0, 0, 0);
            physics.heading = heading;
            physics.position.set(x, cityWorld.groundAt(x, z, 800).height, z);
          },
          cam: (x: number, y: number, z: number, lx: number, ly: number, lz: number) => {
            physics.debugCamera = true;
            camera.position.set(x, y, z);
            camera.lookAt(lx, ly, lz);
          },
          follow: () => {
            physics.debugCamera = false;
          },
          g: (x: number, z: number) => cityWorld.groundAt(x, z, 800).height,
          THREE,
          renderer,
          scene,
          camera,
          world: cityWorld,
          physics,
          perf: () => ({
            calls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            programs: renderer.info.programs?.length ?? 0,
            objects: (() => {
              let n = 0;
              scene.traverse(() => n++);
              return n;
            })(),
          }),
        };
      }

      // 6. Keyboard Input Listeners
      const input: InputState = {
        w: false,
        s: false,
        a: false,
        d: false,
        space: false,
        arrowUp: false,
        arrowDown: false,
        arrowLeft: false,
        arrowRight: false,
      };

      const onKeyDown = (e: KeyboardEvent) => {
        switch (e.code) {
          case 'KeyW':
            input.w = true;
            break;
          case 'KeyS':
            input.s = true;
            break;
          case 'KeyA':
            input.a = true;
            break;
          case 'KeyD':
            input.d = true;
            break;
          case 'Space':
            e.preventDefault();
            input.space = true;
            break;
          case 'ArrowUp':
            e.preventDefault();
            input.arrowUp = true;
            break;
          case 'ArrowDown':
            e.preventDefault();
            input.arrowDown = true;
            break;
          case 'ArrowLeft':
            e.preventDefault();
            input.arrowLeft = true;
            break;
          case 'ArrowRight':
            e.preventDefault();
            input.arrowRight = true;
            break;
          case 'KeyF':
            if (!e.repeat) {
              physics.toggleWings();
            }
            break;
          case 'KeyR':
            if (!e.repeat) {
              physics.resetToSpawn();
            }
            break;
          case 'KeyQ':
            if (!e.repeat) {
              physics.repairInPlace();
            }
            break;
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        switch (e.code) {
          case 'KeyW':
            input.w = false;
            break;
          case 'KeyS':
            input.s = false;
            break;
          case 'KeyA':
            input.a = false;
            break;
          case 'KeyD':
            input.d = false;
            break;
          case 'Space':
            input.space = false;
            break;
          case 'ArrowUp':
            input.arrowUp = false;
            break;
          case 'ArrowDown':
            input.arrowDown = false;
            break;
          case 'ArrowLeft':
            input.arrowLeft = false;
            break;
          case 'ArrowRight':
            input.arrowRight = false;
            break;
        }
      };

      const onResize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('resize', onResize);

      // 7. Real-Time Delta-Time Game Loop
      let animationFrameId = 0;
      let lastTime = performance.now();
      let hudUpdateTimer = 0;
      let shadowFrame = 0;
      let lastShadowX = 1e9;
      let lastShadowZ = 1e9;
      let lastNearCount = -1;
      const combinedInput: InputState = {
        w: false,
        s: false,
        a: false,
        d: false,
        space: false,
        arrowUp: false,
        arrowDown: false,
        arrowLeft: false,
        arrowRight: false,
      };

      const animate = (now: number) => {
        animationFrameId = requestAnimationFrame(animate);
        const rawDt = (now - lastTime) / 1000;
        lastTime = now;

        const touch = touchInputRef.current;
        combinedInput.w = input.w || touch.w;
        combinedInput.s = input.s || touch.s;
        combinedInput.a = input.a || touch.a;
        combinedInput.d = input.d || touch.d;
        combinedInput.space = input.space || touch.space;
        combinedInput.arrowUp = input.arrowUp || touch.arrowUp;
        combinedInput.arrowDown = input.arrowDown || touch.arrowDown;
        combinedInput.arrowLeft = input.arrowLeft || touch.arrowLeft;
        combinedInput.arrowRight = input.arrowRight || touch.arrowRight;

        const latestTelemetry = physics.update(rawDt, combinedInput);
        cityWorld.update(rawDt, physics.position);

        shadowFrame++;
        const nearCount = cityWorld.inner.stats.near;
        const movedShadowSq =
          (physics.position.x - lastShadowX) ** 2 + (physics.position.z - lastShadowZ) ** 2;
        if (shadowFrame >= 3 || movedShadowSq > 0.25 || nearCount !== lastNearCount) {
          shadowFrame = 0;
          lastShadowX = physics.position.x;
          lastShadowZ = physics.position.z;
          lastNearCount = nearCount;
          sunLight.position.copy(physics.position).addScaledVector(sunDirection, 360);
          sunLight.target.position.copy(physics.position);
          sunLight.target.updateMatrixWorld();
          renderer.shadowMap.needsUpdate = true;
        }
        sunDisc.position.copy(camera.position).addScaledVector(sunDirection, 5000);
        sunGlow.position.copy(sunDisc.position);

        renderer.render(scene, camera);

        // Throttle React HUD state updates to ~20 Hz for ultra-smooth 60fps rendering
        hudUpdateTimer += rawDt;
        if (hudUpdateTimer >= 0.05) {
          hudUpdateTimer = 0;
          setTelemetry(latestTelemetry);
        }
      };

      animationFrameId = requestAnimationFrame(animate);

      cleanup = () => {
        cancelAnimationFrame(animationFrameId);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', onResize);
        sunDisc.geometry.dispose();
        sunDisc.material.dispose();
        sunGlow.material.dispose();
        glowTexture.dispose();
        renderer.dispose();
      };
    };

    void init();
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [WORLD_BUILD_REV]);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-black select-none">
      {/* Full-Viewport 3D WebGL Canvas Container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Hybrid Supercar & Avionics Telemetry HUD */}
      <SupercarAvionicsHud
        telemetry={telemetry}
        minimap={minimap}
        isMobile={isMobile}
        onToggleWings={handleToggleWings}
        onResetVehicle={handleResetVehicle}
        onRepairVehicle={handleRepairVehicle}
      />

      {/* Auto-detected Mobile/Tablet Controls: Left WASD + Green Transform, Right Blue Brake + Arrows */}
      {isMobile && (
        <MobileControls
          touchInputRef={touchInputRef}
          onToggleWings={handleToggleWings}
          wingsDeployedOrDeploying={telemetry.wingTarget === 1}
        />
      )}

      {/* Real-city dataset loading progress */}
      {loading && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-slate-950/90">
          <div className="font-rajdhani text-xl font-bold tracking-[0.25em] text-sky-300 uppercase">
            Manhattan // Real-World City Data
          </div>
          <div className="h-1.5 w-80 overflow-hidden rounded bg-white/10">
            <div
              className="h-full bg-sky-400 transition-all duration-200"
              style={{ width: `${Math.round(loading.fraction * 100)}%` }}
            />
          </div>
          <div className="font-mono-tech text-xs text-slate-400">{loading.text}</div>
        </div>
      )}
    </div>
  );
}

export default App;
