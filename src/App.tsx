import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { MobileControls } from './components/MobileControls';
import { SupercarAvionicsHud } from './components/SupercarAvionicsHud';
import { InputState, PhysicsEngine } from './physics/PhysicsEngine';
import { TelemetryData } from './types/game';
import type { ManhattanCity } from './world/ManhattanCity';
import type { CityWorld, MinimapData } from './world/CityWorld';
import { generateWorldTextures } from './world/ProceduralTextures';
import { LoadingCar3D } from './components/LoadingCar3D';
import { CitySelect } from './components/CitySelect';
import { CityId, cityFromQuery, setCityQuery, CITIES } from './cities';
import { siteCityEnabled, setShoreProbe, SITE_FRAME_PATH } from './world/siteCity';
import { loadSanFranciscoCity, SF_FRAME_PATH, SfSiteWindow } from './world/SanFranciscoCity';
import { loadTorontoCity, TOR_FRAME_PATH, TorontoSiteWindow } from './world/TorontoCity';
import { loadWashingtonDcCity, DC_FRAME_PATH, DcSiteWindow } from './world/WashingtonDcCity';
import { gameToLocal } from './manhattan/world/siteCoords';
import { QualitySetting, loadQualitySetting, saveQualitySetting, rendererPixelRatio, applySiteQuality, motionResolutionScale, applyMotionQuality } from './quality';
import { markCityLoad } from './loadingMetrics';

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

function preparingText(id: CityId, restarting = false): string {
  const verb = restarting ? 'Restarting' : 'Preparing';
  if (id === 'sf') return `${verb} San Francisco model`;
  if (id === 'toronto') return `${verb} Toronto model`;
  if (id === 'dc') return `${verb} Washington, D.C. model`;
  return `${verb} real Manhattan dataset`;
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const siteFrameRef = useRef<HTMLIFrameElement | null>(null);
  const [cityId, setCityId] = useState<CityId | null>(() => cityFromQuery());
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [quality, setQuality] = useState<QualitySetting>(() => loadQualitySetting());
  const qualityRef = useRef<QualitySetting>(quality);
  qualityRef.current = quality;
  const applyMainQualityRef = useRef<((q: QualitySetting) => void) | null>(null);
  const siteCity = cityId === null ? false : cityId === 'manhattan' ? siteCityEnabled() : true;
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
  const [loading, setLoading] = useState<{ text: string; fraction: number; error?: string } | null>(() => {
    const initial = cityFromQuery();
    if (!initial) return null;
    return { text: preparingText(initial), fraction: 0 };
  });

  const handleSelectCity = useCallback((id: CityId) => {
    setCityQuery(id);
    setMinimap(null);
    setLoadAttempt((n) => n + 1);
    setLoading({ text: preparingText(id), fraction: 0 });
    setCityId(id);
  }, []);

  const handleBackToCitySelect = useCallback(() => {
    setCityQuery(null);
    setMinimap(null);
    setLoading(null);
    setCityId(null);
  }, []);

  const handleRetryCity = useCallback(() => {
    if (!cityId) return;
    setLoadAttempt((n) => n + 1);
    setLoading({ text: preparingText(cityId, true), fraction: 0.02 });
  }, [cityId]);

  const handleQualityChange = useCallback((q: QualitySetting) => {
    saveQualitySetting(q);
    setQuality(q);
  }, []);

  useEffect(() => {
    // React owns this subtree. Unmount it on a fatal fault so animation and iframe workers stop.
    const stop = () => setCityId(null);
    window.addEventListener('aero-game-stopped', stop);
    return () => window.removeEventListener('aero-game-stopped', stop);
  }, []);

  // Live-apply quality changes to the car renderer and the embedded city engine.
  useEffect(() => {
    applyMainQualityRef.current?.(quality);
    if (cityId) applySiteQuality(cityId, siteFrameRef.current?.contentWindow ?? null, quality);
  }, [quality, cityId]);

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
    if (!cityId) return;
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let cleanup: (() => void) | null = null;
    let releaseRenderer: (() => void) | null = null;

    const init = async () => {
      markCityLoad(cityId, 'start');
      try {
        // 1. Initialize WebGL Renderer with ACES Filmic Tone Mapping & Hardware Early-Z Depth Buffer
        const { SupercarModel } = await import('./vehicle/SupercarModel');
        if (disposed) return;
        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: 'high-performance',
          alpha: siteCity,
        });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(rendererPixelRatio(qualityRef.current));
        if (siteCity) renderer.setClearColor(0x000000, 0);
        renderer.shadowMap.enabled = !siteCity;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = true;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        // One way out for every exit (picker, city switch, fault unmount, load error or retry):
        // dispose the renderer and release the GPU context and its buffers now instead of waiting
        // for garbage collection. game-fault.js ignores context-loss events for canvases marked
        // aeroRelease, so this intentional release is not reported as a crash.
        let released = false;
        const release = () => {
          if (released) return;
          released = true;
          renderer.dispose();
          renderer.domElement.dataset.aeroRelease = '1';
          renderer.forceContextLoss();
        };
        releaseRenderer = release;

        // 2. Scene & Atmospheric Sunny Daylight Sky + Horizon Haze
        // In embedded mode this renderer only draws the supercar over the BikeNYC canvas.
        const scene = new THREE.Scene();
        if (!siteCity) {
          scene.background = new THREE.Color(0x5fa2e2);
          scene.fog = new THREE.FogExp2(0xbad6f2, 0.00013);
        }

        const camera = new THREE.PerspectiveCamera(
          62,
          window.innerWidth / window.innerHeight,
          0.65,
          18000
        );

        // Quality setting → car renderer resolution (the city has its own hooks below).
        let currentQuality = qualityRef.current;
        let motionScale = 1;
        let motionCheckAt = 0;
        applyMainQualityRef.current = (q) => {
          currentQuality = q;
          renderer.setPixelRatio(rendererPixelRatio(q) * motionScale);
          renderer.setSize(window.innerWidth, window.innerHeight);
        };

        // The city renderer runs in the same-origin iframe beneath this canvas.
        // Feed it our camera pose in its world frame so the city streams around the car.
        const camDir = new THREE.Vector3();
        const streamEye = new THREE.Vector3();
        const syncSiteCamera = () => {
          if (!siteCity) return;
          const siteWin = siteFrameRef.current?.contentWindow as
            | (SfSiteWindow & {
                __extCam?: unknown;
                __shoreHooked?: boolean;
                __siteCtx?: {
                  eye?: THREE.Vector3;
                  world?: {
                    footing?: (x: number, z: number, y: number, out: { y: number; nx: number; ny: number; nz: number; kind: string }) => unknown;
                  };
                };
                scoot?: {
                  ctx?: {
                    cameraman?: (dt: number, c: { camera: THREE.PerspectiveCamera }) => void;
                    __aeroCam?: boolean;
                  };
                };
              })
            | null;
          if (!siteWin) return;
          const isSf = cityId === 'sf';
          const isToronto = cityId === 'toronto';
          const isDc = cityId === 'dc';
          if (cityId === 'manhattan') {
            const world = siteWin.__siteCtx?.world;
            if (world?.footing && !siteWin.__shoreHooked) {
              siteWin.__shoreHooked = true;
              const out = { y: 0, nx: 0, ny: 1, nz: 0, kind: '' };
              setShoreProbe((lx, lz) => {
                out.kind = '';
                world.footing!(lx, lz, 120, out);
                return { water: out.kind === 'water', y: out.y };
              });
            }
          }
          if (isToronto) {
            camera.getWorldDirection(camDir);
            siteWin.__extCam = {
              x: camera.position.x,
              y: camera.position.y,
              z: camera.position.z,
              yaw: Math.atan2(-camDir.x, -camDir.z),
              pitch: Math.asin(Math.max(-1, Math.min(1, camDir.y))),
            };
            return;
          }
          const direct = isSf || isDc;
          const [lx, lz] = direct
            ? [camera.position.x, camera.position.z]
            : gameToLocal(camera.position.x, camera.position.z);
          const q = camera.quaternion;
          // BikeNYC otherwise prioritizes its parked rider's map eye over the external camera.
          if (!direct && siteWin.__siteCtx && physicsRef.current) {
            const car = physicsRef.current.position;
            const [x, z] = gameToLocal(car.x, car.z);
            siteWin.__siteCtx.eye = streamEye.set(x, car.y, z);
          }
          siteWin.__extCam = {
            pos: { x: lx, y: camera.position.y, z: lz },
            quat: { x: q.x, y: q.y, z: q.z, w: q.w },
            fov: camera.fov,
          };
          if (isSf) {
            const sctx = siteWin.scoot?.ctx;
            if (sctx && !sctx.__aeroCam) {
              sctx.__aeroCam = true;
              // RideAroundSF calls cameraman(dt, ctx) right before rendering and skips
              // its scooter camera while it is set, so our chase camera drives the world.
              sctx.cameraman = (_dt, c) => {
                const ext = siteWin.__extCam as
                  | { pos: { x: number; y: number; z: number }; quat: { x: number; y: number; z: number; w: number }; fov: number }
                  | undefined;
                if (!ext) return;
                const cam = c.camera;
                cam.position.set(ext.pos.x, ext.pos.y, ext.pos.z);
                cam.quaternion.set(ext.quat.x, ext.quat.y, ext.quat.z, ext.quat.w);
                cam.fov = ext.fov;
                cam.updateProjectionMatrix();
              };
            }
          }
        };

        // 3. Sunny Daylight Lighting (Hemisphere Sky Bounce + Shadow-Casting Sun)
        const hemiLight = new THREE.HemisphereLight(0xdbeeff, 0x3b424c, 0.68);
        hemiLight.position.set(0, 500, 0);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.25);
        const sunDirection = new THREE.Vector3(150, 260, 130).normalize();
        sunLight.position.copy(sunDirection).multiplyScalar(360);
        sunLight.castShadow = !siteCity;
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
        if (siteCity) {
          sunDisc.visible = false;
          sunGlow.visible = false;
          cloudGroup.visible = false;
          scene.add(cloudGroup);
        } else {
          scene.add(cloudGroup);
        }

        // Let the loading bay paint its first 3D frame before heavy city work starts.
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        if (disposed) {
          release();
          return;
        }

        // 4. Supercar overlay first: build it while the city frame downloads its data, so the
        // car setup (textures, geometry merge, crumple buffers) overlaps the city load instead
        // of running after it. In embedded cities this renderer draws only the car and its shadow.
        const textures = generateWorldTextures();
        scene.environment = textures.envMap;

        const supercar = new SupercarModel();
        scene.add(supercar.root);

        // Soft contact shadow under the car for the embedded city (its real shadow map is off
        // because the city is drawn by the city engine's own canvas). Gives the car a planted look.
        let carShadow: THREE.Mesh | null = null;
        let shadowTex: THREE.CanvasTexture | null = null;
        if (siteCity) {
          const sc = document.createElement('canvas');
          sc.width = sc.height = 128;
          const sg = sc.getContext('2d')!;
          const gr = sg.createRadialGradient(64, 64, 6, 64, 64, 62);
          gr.addColorStop(0, 'rgba(0,0,0,0.78)');
          gr.addColorStop(0.5, 'rgba(0,0,0,0.42)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          sg.fillStyle = gr;
          sg.fillRect(0, 0, 128, 128);
          shadowTex = new THREE.CanvasTexture(sc);
          carShadow = new THREE.Mesh(
            new THREE.PlaneGeometry(4.0, 7.0),
            new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.62, toneMapped: false }),
          );
          carShadow.rotation.order = 'YXZ';
          carShadow.renderOrder = 1;
          scene.add(carShadow);
        }

        const shadowFlatQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
        const shadowEuler = new THREE.Euler();

        // 5. Selected real-data city: Manhattan (BikeNYC), San Francisco, Washington, D.C. or Toronto
        let cityWorld: CityWorld;
        let manhattan: ManhattanCity | null = null;
        if (cityId === 'manhattan') {
          const { buildManhattanCity } = await import('./world/CityBuilder');
          if (disposed) { release(); return; }
          const m = await buildManhattanCity((text, fraction) => {
            // Own setup/loading occupies the first ~55% of the bar; the embedded site takes it from there.
            if (!disposed) setLoading({ text, fraction: 0.02 + Math.max(0, Math.min(1, fraction / 0.85)) * 0.53 });
          });
          if (disposed) {
            release();
            return;
          }
          manhattan = m;
          if (!siteCity) scene.add(m.group);
          cityWorld = m;
        } else if (cityId === 'sf') {
          const sfWin = siteFrameRef.current?.contentWindow as unknown as SfSiteWindow | null;
          if (!sfWin) throw new Error('San Francisco city frame unavailable');
          if (!disposed) setLoading({ text: 'Starting San Francisco city engine', fraction: 0.1 });
          const sf = await loadSanFranciscoCity(
            sfWin,
            (text, fraction) => {
              if (!disposed) setLoading({ text, fraction: Math.min(0.9, fraction * 0.9) });
            },
            () => disposed
          );
          if (disposed || !sf) {
            if (!disposed) throw new Error('San Francisco city failed to load');
            release();
            return;
          }
          cityWorld = sf;
        } else if (cityId === 'dc') {
          // Washington, D.C.: open-dc city model built into public/dc (see scripts/build-dc-site.mjs).
          const dcWin = siteFrameRef.current?.contentWindow as unknown as DcSiteWindow | null;
          if (!dcWin) throw new Error('Washington, D.C. city frame unavailable');
          if (!disposed) setLoading({ text: 'Starting Washington, D.C. city engine', fraction: 0.05 });
          const dc = await loadWashingtonDcCity(
            dcWin,
            (text, fraction) => {
              if (!disposed) setLoading({ text, fraction: Math.min(0.94, 0.06 + fraction * 0.88) });
            },
            () => disposed
          );
          if (disposed || !dc) {
            if (!disposed) throw new Error('Washington, D.C. city failed to load');
            release();
            return;
          }
          cityWorld = dc;
        } else {
          // Toronto: built from github.com/hhaidar/toronto-simulator and served from public/toronto.
          const torWin = siteFrameRef.current?.contentWindow as unknown as TorontoSiteWindow | null;
          if (!torWin) throw new Error('Toronto city frame unavailable');
          if (!disposed) setLoading({ text: 'Starting Toronto city engine', fraction: 0.05 });
          const tor = await loadTorontoCity(
            torWin,
            (text, fraction) => {
              if (!disposed) setLoading({ text, fraction: Math.min(0.94, fraction * 0.94) });
            },
            () => disposed
          );
          if (disposed || !tor) {
            if (!disposed) throw new Error('Toronto city failed to load');
            release();
            return;
          }
          cityWorld = tor;
        }

        markCityLoad(cityId, 'city');
        if (cityWorld.extraVisual) scene.add(cityWorld.extraVisual);

        // 6. Initialize Physics Engine (WASD / Space / F / Q / R / arrows)
        const physics = new PhysicsEngine(supercar, cityWorld, scene, camera);
        physicsRef.current = physics;
        setMinimap(cityWorld.minimap);

        // Link the extra-PointLight shader variant now, behind the loading screen.
        // Without this the first explosion relinks every city material and freezes
        // the frame for ~1.7s on some drivers.
        scene.add(physics.explosionLight);
        if (!disposed) setLoading({ text: 'Compiling street shaders', fraction: cityId === 'manhattan' ? 0.58 : 0.94 });
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        // Cap the wait so a driver that never reports shader completion cannot strand the loader.
        await Promise.race([
          renderer.compileAsync(scene, camera).catch((err) => console.warn('Shader precompile skipped:', err)),
          new Promise<void>((resolve) => setTimeout(resolve, 4000)),
        ]);
        scene.remove(physics.explosionLight);
        if (disposed) {
          release();
          return;
        }

        if (!siteCity) {
          if (!disposed) setLoading({ text: 'Ready', fraction: 1 });
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          await new Promise<void>((resolve) => setTimeout(resolve, 400));
        }

        if (siteCity) {
          if (cityId === 'manhattan') {
            const sw = siteFrameRef.current?.contentWindow as
              | (Window & { __fw?: any; __siteCtx?: any })
              | null;
            const waitStart = performance.now();
            let progress = 0.58;
            let maxTw = 1;
            let maxWaits = 1;
            let lastText = '';
            let lastFrac = -1;
            const emit = (text: string, frac: number) => {
              const f = Math.round(frac * 200) / 200;
              if (text === lastText && f === lastFrac) return;
              lastText = text; lastFrac = f;
              if (!disposed) setLoading({ text, fraction: f });
            };
            emit('Starting BikeNYC city engine', progress);
            let rafWait = 0;
            const tickWait = () => {
              syncSiteCamera();
              if (!disposed) rafWait = requestAnimationFrame(tickWait);
            };
            tickWait();
            let siteReady = false;
            while (!disposed && performance.now() - waitStart < 300000) {
              const siteMessage = sw?.document.getElementById('stopped')?.textContent?.trim();
              if (siteMessage) {
                cancelAnimationFrame(rafWait);
                throw new Error(siteMessage.replace(/\s+/g, ' ').trim().slice(0, 400));
              }
              try {
                const fw = sw && sw.__fw;
                const ctx = sw && sw.__siteCtx;
                if (fw && ctx) {
                  const st = fw.stats();
                  const waitsArr = fw.waiting ? fw.waiting() : [];
                  const waits = waitsArr.length;
                  const tw = Number(st.tilesWaiting) || 0;
                  maxTw = Math.max(maxTw, tw);
                  maxWaits = Math.max(maxWaits, waits);
                  const fileShare = ctx.files?.share ? Math.max(0, Math.min(1, ctx.files.share())) : 0;
                  const waitFrac = 1 - Math.min(1, waits / Math.max(4, maxWaits));
                  const tileFrac = maxTw > 0 ? 1 - Math.min(1, Math.max(0, tw) / maxTw) : (st.tilesClose > 0 ? 1 : 0);
                  const elapsed = performance.now() - waitStart;
                  const creep = 1 - Math.exp(-elapsed / 15000);
                  const raw = 0.58 + 0.07 * fileShare + 0.10 * waitFrac + 0.18 * tileFrac + 0.05 * creep;
                  const readyNow = fw.ready === true && waits === 0;
                  progress = Math.max(progress, Math.min(readyNow ? 0.985 : 0.95, raw));
                  const stageText = readyNow
                    ? 'Finalizing BikeNYC city'
                    : fileShare < 0.85
                      ? 'Downloading BikeNYC city assets'
                      : 'Building BikeNYC Manhattan';
                  emit(stageText, progress);
                  if (readyNow) { siteReady = true; break; }
                } else {
                  progress = Math.max(progress, 0.59 + 0.03 * (1 - Math.exp(-(performance.now() - waitStart) / 8000)));
                  emit('Starting BikeNYC city engine', progress);
                }
              } catch {
                // iframe engine still starting
              }
              await new Promise<void>((resolve) => setTimeout(resolve, 150));
            }
            if (siteReady && sw?.__fw?.settle) {
              emit('Finishing BikeNYC city', Math.max(progress, 0.985));
              try {
                await Promise.race([
                  sw.__fw.settle() as Promise<unknown>,
                  new Promise<void>((resolve) => setTimeout(resolve, 7000)),
                ]);
              } catch {
                // keep streaming live if settle times out
              }
            }
            cancelAnimationFrame(rafWait);
            if (disposed) return;
            if (!siteReady) throw new Error('Manhattan timed out while loading the city. Please retry or choose another city.');
            syncSiteCamera();
            emit('Ready', 1);
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            await new Promise<void>((resolve) => setTimeout(resolve, 120));
          } else {
            // SF tiles around spawn were built before the car; hand the camera over now.
            syncSiteCamera();
            if (!disposed) setLoading({ text: 'Ready', fraction: 1 });
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            await new Promise<void>((resolve) => setTimeout(resolve, 350));
          }
          applySiteQuality(cityId, siteFrameRef.current?.contentWindow ?? null, qualityRef.current);
        }
        markCityLoad(cityId, 'ready');
        setLoading(null);
        if (disposed) return;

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

        // Hidden City Auditor: loaded only with ?audit=1; normal play never imports it.
        if (new URLSearchParams(location.search).get('audit') === '1') {
          void import('./audit')
            .then(({ installAudit }) =>
              installAudit({
                city: cityId,
                world: cityWorld,
                physics,
                camera,
                renderer,
                scene,
                iframe: siteFrameRef.current,
              })
            )
            .catch((err) => console.error('City Auditor failed:', err));
        }

        // 7. Keyboard Input Listeners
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
          renderer.setPixelRatio(rendererPixelRatio(currentQuality) * motionScale);
          renderer.setSize(window.innerWidth, window.innerHeight);
        };

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('resize', onResize);

        // 8. Real-Time Delta-Time Game Loop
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
          // Effect cleanup runs after paint; stop now if the city subtree was already removed.
          if (disposed || !container.isConnected) return;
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
          if (now >= motionCheckAt) {
            motionCheckAt = now + 1000;
            const next = motionResolutionScale(physics.velocity.length() * 2.236936, latestTelemetry.mode === 'AIRBORNE', motionScale);
            if (next !== motionScale) {
              motionScale = next;
              renderer.setPixelRatio(rendererPixelRatio(currentQuality) * motionScale);
              applyMotionQuality(cityId, siteFrameRef.current?.contentWindow ?? null, motionScale);
            }
          }
          cityWorld.update(rawDt, physics.position);
          if (siteCity) syncSiteCamera();
          if (carShadow) {
            const cp = physics.position;
            const gy = cityWorld.groundAt(cp.x, cp.z, cp.y + 5).height;
            const agl = Math.max(0, cp.y - gy);
            const air = THREE.MathUtils.smoothstep(agl, 0.5, 20);
            const ss = 1 + air * 0.6;
            carShadow.position.set(cp.x, gy + 0.07, cp.z);
            if (agl < 0.9) {
              // Slope SF hills: follow the car's terrain pitch/roll so the shadow hugs the road.
              shadowEuler.set(physics.pitch, physics.heading, physics.roll, 'YXZ');
              carShadow.quaternion.setFromEuler(shadowEuler).multiply(shadowFlatQ);
            } else {
              shadowEuler.set(-Math.PI / 2, physics.heading, 0, 'YXZ');
              carShadow.quaternion.setFromEuler(shadowEuler);
            }
            carShadow.scale.set(ss, ss, 1);
            (carShadow.material as THREE.MeshBasicMaterial).opacity = 0.62 * (1 - air * 0.72);
            carShadow.visible = agl < 40;
          }

          shadowFrame++;
          const nearCount = manhattan ? manhattan.inner.stats.near : 0;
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

          // Throttle React HUD state updates to ~10 Hz for ultra-smooth 60fps rendering
          hudUpdateTimer += rawDt;
          if (hudUpdateTimer >= 0.1) {
            hudUpdateTimer = 0;
            setTelemetry(latestTelemetry);
          }
        };

        animationFrameId = requestAnimationFrame(animate);

        cleanup = () => {
          cancelAnimationFrame(animationFrameId);
          applyMainQualityRef.current = null;
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('resize', onResize);
          sunDisc.geometry.dispose();
          sunDisc.material.dispose();
          sunGlow.material.dispose();
          glowTexture.dispose();
          cloudGeo.dispose();
          cloudMat.dispose();
          carShadow?.geometry.dispose();
          if (carShadow) (carShadow.material as THREE.Material).dispose();
          shadowTex?.dispose();
          scene.environment = null;
          release();
        };
      } catch (err) {
        releaseRenderer?.();
        markCityLoad(cityId, 'error');
        console.error('Game initialization failed:', err);
        if (!disposed) {
          setLoading({
            text: 'Game failed to load',
            fraction: 0,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    };

    void init();
    return () => {
      disposed = true;
      physicsRef.current = null;
      setShoreProbe(null);
      cleanup?.();
    };
  }, [cityId, WORLD_BUILD_REV, loadAttempt]);

  if (!cityId) {
    return <CitySelect onSelect={handleSelectCity} quality={quality} onQualityChange={handleQualityChange} />;
  }

  const framePath = cityId === 'sf' ? SF_FRAME_PATH : cityId === 'toronto' ? TOR_FRAME_PATH : cityId === 'dc' ? DC_FRAME_PATH : SITE_FRAME_PATH;
  const frameTitle = cityId === 'sf' ? 'San Francisco city' : cityId === 'toronto' ? 'Toronto city' : cityId === 'dc' ? 'Washington, D.C. city' : 'BikeNYC city';
  const cityName = CITIES.find((c) => c.id === cityId)?.name ?? cityId;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-black select-none">
      {/* Real city renderer: BikeNYC Manhattan, RideAroundSF San Francisco, Toronto Simulator or Open DC */}
      {siteCity && (
        <iframe
          key={`${cityId}-${loadAttempt}`}
          ref={siteFrameRef}
          src={`${import.meta.env.BASE_URL || '/'}${framePath}`}
          title={frameTitle}
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none absolute inset-0 z-0 h-full w-full border-0"
        />
      )}
      {/* Full-Viewport 3D WebGL Canvas Container (supercar overlay when embedded) */}
      <div ref={mountRef} className="relative z-10 h-full w-full" />

      {/* Hybrid Supercar & Avionics Telemetry HUD */}
      <SupercarAvionicsHud
        telemetry={telemetry}
        minimap={minimap}
        isMobile={isMobile}
        onToggleWings={handleToggleWings}
        onResetVehicle={handleResetVehicle}
        onRepairVehicle={handleRepairVehicle}
        quality={quality}
        onQualityChange={handleQualityChange}
      />

      {/* Auto-detected Mobile/Tablet Controls: Left WASD + Green Transform, Right Blue Brake + Arrows */}
      {isMobile && (
        <MobileControls
          touchInputRef={touchInputRef}
          onToggleWings={handleToggleWings}
          wingsDeployedOrDeploying={telemetry.wingTarget === 1}
        />
      )}

      {/* Hyper-real 3D supercar loading bay */}
      {loading && (
        <LoadingCar3D
          text={loading.text}
          fraction={loading.fraction}
          error={loading.error}
          onBack={handleBackToCitySelect}
          onRetry={handleRetryCity}
          cityName={cityName}
        />
      )}
    </div>
  );
}

export default App;
