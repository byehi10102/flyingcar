import * as THREE from 'three';
import { ComponentDamage, WingStatus } from '../types/game';
import { WorldTextureSet } from '../world/ProceduralTextures';
import { CrumpleBody } from '../physics/CrumpleBody';

/** Catmull-Rom scalar interpolation for smooth lofted surfaces. */
function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

interface LoftStation { z: number; w: number; y: number; h: number; n?: number }

/** Sculpted closed body shell: superellipse cross-sections lofted through smooth stations. */
function loftGeometry(stations: LoftStation[], radial = 32, samples = 42): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const S = stations.length;
  const at = (i: number) => stations[Math.max(0, Math.min(S - 1, i))];
  const sample = (u: number) => {
    const f = u * (S - 1);
    const k = Math.min(S - 2, Math.floor(f));
    const t = f - k;
    const a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2);
    return {
      z: catmull(a.z, b.z, c.z, d.z, t),
      w: Math.max(0.01, catmull(a.w, b.w, c.w, d.w, t)),
      y: catmull(a.y, b.y, c.y, d.y, t),
      h: Math.max(0.006, catmull(a.h, b.h, c.h, d.h, t)),
      n: Math.max(1.8, catmull(a.n ?? 3, b.n ?? 3, c.n ?? 3, d.n ?? 3, t)),
    };
  };
  for (let si = 0; si <= samples; si++) {
    const s = sample(si / samples);
    for (let j = 0; j < radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const cx = Math.cos(th), sy = Math.sin(th);
      const x = s.w * Math.sign(cx) * Math.pow(Math.abs(cx), 2 / s.n);
      const y = s.y + s.h * Math.sign(sy) * Math.pow(Math.abs(sy), 2 / s.n);
      pos.push(x, y, s.z);
    }
  }
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < radial; j++) {
      const j2 = (j + 1) % radial;
      const a = i * radial + j, b = i * radial + j2, c = (i + 1) * radial + j2, d = (i + 1) * radial + j;
      idx.push(a, b, c, a, c, d);
    }
  }
  const s0 = sample(0), s1 = sample(1);
  const c0 = pos.length / 3;
  pos.push(0, s0.y, s0.z);
  for (let j = 0; j < radial; j++) idx.push(c0, (j + 1) % radial, j);
  const base = samples * radial;
  const c1 = pos.length / 3;
  pos.push(0, s1.y, s1.z);
  for (let j = 0; j < radial; j++) idx.push(c1, base + j, base + ((j + 1) % radial));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Tapered swept airfoil extending along +X from its root, used for wings, ailerons and tailplanes. */
function wingGeometry(span: number, rootChord: number, tipChord: number, thickness: number, sweep: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const NS = 9, M = 12;
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    const x = t * span;
    const chord = rootChord + (tipChord - rootChord) * t;
    const thick = thickness * (1 - 0.42 * t);
    const zc = sweep * t * t;
    for (let j = 0; j < M; j++) {
      const th = (j / M) * Math.PI * 2;
      const cz = Math.cos(th), sz = Math.sin(th);
      const z = zc - cz * chord * 0.5;
      const y = sz * thick * 0.5 * (0.64 + 0.36 * Math.abs(cz));
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < NS; i++) {
    for (let j = 0; j < M; j++) {
      const j2 = (j + 1) % M;
      const a = i * M + j, b = i * M + j2, c = (i + 1) * M + j2, d = (i + 1) * M + j;
      idx.push(a, b, c, a, c, d);
    }
  }
  const c0 = pos.length / 3;
  pos.push(0, 0, 0);
  for (let j = 0; j < M; j++) idx.push(c0, (j + 1) % M, j);
  const base = NS * M;
  const c1 = pos.length / 3;
  pos.push(span, 0, sweep);
  for (let j = 0; j < M; j++) idx.push(c1, base + j, base + ((j + 1) % M));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class SupercarModel {
  public root: THREE.Group;
  public chassisBody: THREE.Group;
  public charredCoreGroup: THREE.Group;
  private isExploded = false;
  private readonly bodyMeshes: THREE.Mesh[] = [];
  public readonly crumple = new CrumpleBody();
  private readonly bodyVertices: { mesh: THREE.Mesh; original: Float32Array; local: THREE.Vector3[] }[] = [];

  // Detachable / deformable sub-assemblies
  public frontBumperGroup: THREE.Group;
  public rearDiffuserGroup: THREE.Group;
  public leftDoorGroup: THREE.Group;
  public rightDoorGroup: THREE.Group;
  public windshieldMesh: THREE.Mesh;
  public windshieldCracks: THREE.Group;
  public activeSpoiler: THREE.Group;

  // 4 Wheels (steer pivot -> spin group)
  public wheelSteerPivots: THREE.Group[] = [];
  public wheelSpinGroups: THREE.Group[] = [];

  // Multi-stage mechanical wing transformation hierarchy
  public leftBayDoor: THREE.Group;
  public rightBayDoor: THREE.Group;
  public leftRootSpar: THREE.Group;
  public rightRootSpar: THREE.Group;
  public leftMainWingPivot: THREE.Group;
  public rightMainWingPivot: THREE.Group;
  public leftOuterWingPivot: THREE.Group;
  public rightOuterWingPivot: THREE.Group;
  public leftAileron: THREE.Mesh;
  public rightAileron: THREE.Mesh;
  public leftTailStabilizer: THREE.Group;
  public rightTailStabilizer: THREE.Group;

  private wingLockLights: THREE.MeshStandardMaterial;
  private brakeLightMat: THREE.MeshStandardMaterial;
  private thrusterGlowMat: THREE.MeshStandardMaterial;

  constructor(textures: WorldTextureSet) {
    this.root = new THREE.Group();
    this.chassisBody = new THREE.Group();
    this.root.add(this.chassisBody);

    // ---------------------------------------------------------------------
    // 0. SCORCHED SPACEFRAME (revealed only when the car is blown apart)
    // ---------------------------------------------------------------------
    this.charredCoreGroup = new THREE.Group();
    this.charredCoreGroup.visible = false;
    const scorchedMat = new THREE.MeshStandardMaterial({ color: 0x151412, roughness: 0.92, metalness: 0.35 });
    const emberMat = new THREE.MeshStandardMaterial({ color: 0x2b1105, emissive: 0xff4500, emissiveIntensity: 2.2, roughness: 0.7 });
    const coreFloor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 2.9), scorchedMat);
    coreFloor.position.set(0, 0.38, 0.05);
    this.charredCoreGroup.add(coreFloor);
    const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.95), emberMat);
    engineBlock.position.set(0, 0.56, 0.95);
    engineBlock.rotation.set(0.08, 0.05, -0.09);
    this.charredCoreGroup.add(engineBlock);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 3.4), scorchedMat);
      rail.position.set(side * 0.53, 0.42, 0);
      this.charredCoreGroup.add(rail);
      const hoop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.08), scorchedMat);
      hoop.position.set(side * 0.43, 0.72, 0.2);
      hoop.rotation.z = -side * 0.2;
      this.charredCoreGroup.add(hoop);
    }
    this.root.add(this.charredCoreGroup);

    // ---------------------------------------------------------------------
    // Materials
    // ---------------------------------------------------------------------
    const paint = new THREE.MeshPhysicalMaterial({
      color: 0x8f101a, metalness: 0.7, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06,
      envMap: textures.envMap, envMapIntensity: 1.85, side: THREE.DoubleSide,
    });
    const satinCarbon = new THREE.MeshStandardMaterial({
      map: textures.carbonFiber, color: 0x1a1e25, roughness: 0.34, metalness: 0.56,
      envMap: textures.envMap, side: THREE.DoubleSide,
    });
    const glossBlack = new THREE.MeshPhysicalMaterial({
      color: 0x05070a, roughness: 0.18, metalness: 0.55, clearcoat: 0.8, envMap: textures.envMap, envMapIntensity: 1.2,
    });
    const titanium = new THREE.MeshStandardMaterial({
      color: 0x9aa4af, roughness: 0.24, metalness: 0.94, envMap: textures.envMap, envMapIntensity: 1.3,
    });
    const goldAccent = new THREE.MeshStandardMaterial({ color: 0xc8a15a, roughness: 0.32, metalness: 0.9, envMap: textures.envMap });
    const canopyGlass = new THREE.MeshPhysicalMaterial({
      color: 0x0a111a, roughness: 0.05, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04,
      transparent: true, opacity: 0.84, envMap: textures.envMap, envMapIntensity: 1.65,
    });
    const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdff4ff, emissiveIntensity: 2.6 });
    this.brakeLightMat = new THREE.MeshStandardMaterial({ color: 0xff1a22, emissive: 0xff1220, emissiveIntensity: 1.5 });
    this.wingLockLights = new THREE.MeshStandardMaterial({ color: 0x00e8ff, emissive: 0x00cfff, emissiveIntensity: 0.0 });
    this.thrusterGlowMat = new THREE.MeshStandardMaterial({ color: 0x2c8ec4, emissive: 0x16a8f0, emissiveIntensity: 0.25, metalness: 0.5 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.88, metalness: 0.08 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xc2cad3, roughness: 0.22, metalness: 0.95, envMap: textures.envMap, envMapIntensity: 1.3 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xe0b04a, roughness: 0.35, metalness: 0.55 });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.86 });
    const seatAccentMat = new THREE.MeshStandardMaterial({ color: 0x5b1116, roughness: 0.7 });

    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, body = false): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      if (body) this.bodyMeshes.push(m);
      return m;
    };

    // ---------------------------------------------------------------------
    // 1. SCULPTED BODY SHELL, CANOPY & INTERIOR
    // ---------------------------------------------------------------------
    const bodyStations: LoftStation[] = [
      { z: -2.34, w: 0.34, y: 0.46, h: 0.035, n: 2.3 },
      { z: -2.18, w: 0.70, y: 0.47, h: 0.11, n: 2.8 },
      { z: -1.86, w: 0.90, y: 0.50, h: 0.18, n: 3.0 },
      { z: -1.42, w: 0.97, y: 0.52, h: 0.22, n: 3.2 },
      { z: -0.92, w: 0.90, y: 0.51, h: 0.23, n: 3.2 },
      { z: -0.25, w: 0.88, y: 0.50, h: 0.25, n: 3.2 },
      { z: 0.45, w: 0.90, y: 0.51, h: 0.26, n: 3.2 },
      { z: 1.05, w: 0.97, y: 0.54, h: 0.27, n: 3.2 },
      { z: 1.42, w: 1.00, y: 0.55, h: 0.26, n: 3.2 },
      { z: 1.95, w: 0.88, y: 0.53, h: 0.20, n: 3.0 },
      { z: 2.26, w: 0.68, y: 0.49, h: 0.10, n: 2.7 },
      { z: 2.36, w: 0.36, y: 0.47, h: 0.025, n: 2.3 },
    ];
    add(this.chassisBody, loftGeometry(bodyStations, 36, 46), paint, 0, 0, 0, 0, 0, 0, true);

    const canopyStations: LoftStation[] = [
      { z: -1.02, w: 0.36, y: 0.72, h: 0.015, n: 2.3 },
      { z: -0.70, w: 0.56, y: 0.84, h: 0.20, n: 2.6 },
      { z: -0.14, w: 0.62, y: 0.87, h: 0.27, n: 2.7 },
      { z: 0.45, w: 0.56, y: 0.87, h: 0.25, n: 2.7 },
      { z: 0.92, w: 0.40, y: 0.83, h: 0.10, n: 2.5 },
      { z: 1.08, w: 0.24, y: 0.80, h: 0.012, n: 2.3 },
    ];
    const canopy = add(this.chassisBody, loftGeometry(canopyStations, 30, 30), canopyGlass, 0, 0, 0, 0, 0, 0);
    canopy.castShadow = false;
    this.windshieldMesh = canopy;

    // Dorsal spine running from roof to engine cover.
    const spineStations: LoftStation[] = [
      { z: -0.72, w: 0.055, y: 1.06, h: 0.022, n: 2.2 },
      { z: -0.10, w: 0.09, y: 1.15, h: 0.028, n: 2.2 },
      { z: 0.55, w: 0.10, y: 1.11, h: 0.026, n: 2.2 },
      { z: 1.05, w: 0.085, y: 0.92, h: 0.02, n: 2.2 },
      { z: 1.72, w: 0.065, y: 0.86, h: 0.016, n: 2.2 },
    ];
    add(this.chassisBody, loftGeometry(spineStations, 12, 18), paint, 0, 0, 0, 0, 0, 0, true);

    // Interior silhouettes seen through the tinted canopy.
    for (const side of [-1, 1]) {
      const seat = add(this.chassisBody, new THREE.BoxGeometry(0.42, 0.42, 0.5), interiorMat, side * 0.34, 0.75, 0.02, -0.2, 0, 0);
      seat.castShadow = false;
      const insert = add(this.chassisBody, new THREE.BoxGeometry(0.24, 0.3, 0.08), seatAccentMat, side * 0.34, 0.82, -0.22, -0.2, 0, 0);
      insert.castShadow = false;
    }
    const dash = add(this.chassisBody, new THREE.BoxGeometry(1.02, 0.14, 0.32), interiorMat, 0, 0.76, -0.62, 0.1, 0, 0);
    dash.castShadow = false;
    const wheelRimInt = add(this.chassisBody, new THREE.TorusGeometry(0.115, 0.022, 6, 16), interiorMat, -0.34, 0.87, -0.42, 0.55, 0, 0);
    wheelRimInt.castShadow = false;

    // Windshield crack overlay (hidden until damaged).
    this.windshieldCracks = new THREE.Group();
    const crackMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.72 });
    for (let i = 0; i < 6; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.62), crackMat);
      line.position.set((i - 2.5) * 0.13, 1.055 - Math.abs(i - 2.5) * 0.018, -0.48);
      line.rotation.set(0.5, (i % 2 === 0 ? 1 : -1) * 0.4, 0);
      this.windshieldCracks.add(line);
    }
    this.windshieldCracks.visible = false;
    this.chassisBody.add(this.windshieldCracks);

    // Hood vents and engine-cover louvers.
    for (const side of [-1, 1]) {
      add(this.chassisBody, new THREE.BoxGeometry(0.24, 0.014, 0.44), satinCarbon, side * 0.25, 0.732, -1.15, 0.08, 0, side * 0.05);
    }
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      add(this.chassisBody, new THREE.BoxGeometry(0.9 - t * 0.12, 0.018, 0.056), satinCarbon, 0, 0.845 - t * 0.055, 1.24 + t * 0.62, -0.26, 0, 0);
    }

    // Carbon side skirts and front-of-rear-wheel aero blades.
    for (const side of [-1, 1]) {
      add(this.chassisBody, new THREE.BoxGeometry(0.075, 0.055, 2.2), satinCarbon, side * 0.915, 0.235, 0.02);
      add(this.chassisBody, new THREE.BoxGeometry(0.055, 0.13, 0.32), satinCarbon, side * 0.955, 0.29, 0.88, 0, 0, side * 0.14);
      // Recessed side air intake with cyan edge.
      add(this.chassisBody, new THREE.BoxGeometry(0.07, 0.15, 0.46), glossBlack, side * 0.9, 0.61, 0.72, 0, side * -0.18, 0);
      add(this.chassisBody, new THREE.BoxGeometry(0.012, 0.018, 0.44), this.wingLockLights, side * 0.94, 0.685, 0.72, 0, side * -0.18, 0);
      // Sculpted carbon wheel-arch lips.
      const archF = add(this.chassisBody, new THREE.TorusGeometry(0.415, 0.024, 7, 20, Math.PI), paint, side * 0.98, 0.36, -1.42, 0, Math.PI / 2, 0);
      archF.castShadow = true;
      const archR = add(this.chassisBody, new THREE.TorusGeometry(0.445, 0.026, 7, 20, Math.PI), paint, side * 1.015, 0.38, 1.36, 0, Math.PI / 2, 0);
      archR.castShadow = true;
      // Wing mirrors.
      add(this.chassisBody, new THREE.BoxGeometry(0.17, 0.055, 0.12), paint, side * 0.98, 0.84, -0.5, 0, side * 0.2, smartSign(side) * 0.12);
      add(this.chassisBody, new THREE.BoxGeometry(0.035, 0.11, 0.04), satinCarbon, side * 0.9, 0.8, -0.48);
    }

    // Side doors (thin flush blade panels + dark window insert).
    this.leftDoorGroup = new THREE.Group();
    this.leftDoorGroup.position.set(-0.935, 0.62, -0.08);
    this.rightDoorGroup = new THREE.Group();
    this.rightDoorGroup.position.set(0.935, 0.62, -0.08);
    this.chassisBody.add(this.leftDoorGroup, this.rightDoorGroup);
    for (const [grp, side] of [[this.leftDoorGroup, -1], [this.rightDoorGroup, 1]] as const) {
      add(grp, new THREE.BoxGeometry(0.035, 0.24, 1.42), paint, side * 0.012, 0, 0, 0, side * 0.025, 0, true);
      add(grp, new THREE.BoxGeometry(0.03, 0.13, 0.72), canopyGlass, side * 0.03, 0.17, -0.12, 0, side * 0.025, 0).castShadow = false;
      add(grp, new THREE.BoxGeometry(0.02, 0.018, 1.15), titanium, side * 0.035, -0.055, 0.05);
    }

    // ---------------------------------------------------------------------
    // 2. FRONT AERO, SPLITTER & LED HEADLIGHTS (detachable)
    // ---------------------------------------------------------------------
    this.frontBumperGroup = new THREE.Group();
    this.frontBumperGroup.position.set(0, 0.44, -2.17);
    this.chassisBody.add(this.frontBumperGroup);
    add(this.frontBumperGroup, new THREE.BoxGeometry(1.86, 0.035, 0.48), satinCarbon, 0, -0.205, 0.02, 0.04, 0, 0, true);
    for (const side of [-1, 1]) {
      add(this.frontBumperGroup, new THREE.BoxGeometry(0.22, 0.085, 0.16), satinCarbon, side * 0.9, -0.12, -0.02, 0, side * -0.18, side * 0.1, true);
      add(this.frontBumperGroup, new THREE.BoxGeometry(0.05, 0.15, 0.3), satinCarbon, side * 0.91, -0.13, 0.14, 0, 0, 0, true);
      const led = add(this.frontBumperGroup, new THREE.BoxGeometry(0.42, 0.032, 0.05), headlightMat, side * 0.63, 0.035, 0.025, 0, side * 0.24, side * 0.08);
      led.castShadow = false;
      const branch = add(this.frontBumperGroup, new THREE.BoxGeometry(0.2, 0.024, 0.04), headlightMat, side * 0.55, 0.085, 0.045, 0, side * 0.5, side * 0.12);
      branch.castShadow = false;
    }
    add(this.frontBumperGroup, new THREE.BoxGeometry(1.02, 0.115, 0.06), glossBlack, 0, -0.09, 0.035);
    add(this.frontBumperGroup, new THREE.BoxGeometry(0.62, 0.022, 0.05), satinCarbon, 0, -0.16, 0.055);

    // ---------------------------------------------------------------------
    // 3. REAR DIFFUSER, EXHAUSTS & LIGHT BLADES (detachable)
    // ---------------------------------------------------------------------
    this.rearDiffuserGroup = new THREE.Group();
    this.rearDiffuserGroup.position.set(0, 0.47, 2.12);
    this.chassisBody.add(this.rearDiffuserGroup);
    add(this.rearDiffuserGroup, new THREE.BoxGeometry(1.5, 0.135, 0.3), satinCarbon, 0, -0.135, 0.03, 0, 0, 0, true);
    for (let i = -3; i <= 3; i++) {
      add(this.rearDiffuserGroup, new THREE.BoxGeometry(0.026, 0.19, 0.38), satinCarbon, i * 0.21, -0.15, 0.04, 0, 0, 0, true);
    }
    for (const side of [-1, 1]) {
      const pipe = add(this.rearDiffuserGroup, new THREE.CylinderGeometry(0.05, 0.062, 0.18, 14), titanium, side * 0.27, -0.015, 0.08, Math.PI / 2, 0, 0);
      pipe.castShadow = false;
      add(this.rearDiffuserGroup, new THREE.CylinderGeometry(0.032, 0.032, 0.185, 12), glossBlack, side * 0.27, -0.015, 0.085, Math.PI / 2, 0, 0);
    }
    add(this.rearDiffuserGroup, new THREE.CylinderGeometry(0.085, 0.1, 0.16, 18), titanium, 0, 0.0, 0.08, Math.PI / 2, 0, 0);
    const thrusterCore = add(this.rearDiffuserGroup, new THREE.CylinderGeometry(0.058, 0.058, 0.17, 16), this.thrusterGlowMat, 0, 0.0, 0.086, Math.PI / 2, 0, 0);
    thrusterCore.castShadow = false;

    // Full-width tail light blade on the tail fascia.
    const tailBar = add(this.chassisBody, new THREE.BoxGeometry(1.18, 0.032, 0.045), this.brakeLightMat, 0, 0.635, 2.295);
    tailBar.castShadow = false;
    for (const side of [-1, 1]) {
      const slash = add(this.chassisBody, new THREE.BoxGeometry(0.032, 0.15, 0.04), this.brakeLightMat, side * 0.56, 0.57, 2.285, 0, 0, side * -0.2);
      slash.castShadow = false;
    }

    // ---------------------------------------------------------------------
    // 4. ACTIVE REAR SPOILER
    // ---------------------------------------------------------------------
    this.activeSpoiler = new THREE.Group();
    this.activeSpoiler.position.set(0, 0.86, 2.06);
    this.chassisBody.add(this.activeSpoiler);
    const spoilerBlade = add(this.activeSpoiler, wingGeometry(1.86, 0.3, 0.23, 0.05, 0.04), satinCarbon, -0.93, 0, 0);
    spoilerBlade.castShadow = true;
    for (const side of [-1, 1]) {
      add(this.activeSpoiler, new THREE.BoxGeometry(0.045, 0.15, 0.3), satinCarbon, side * 0.93, 0.035, 0.025);
      add(this.activeSpoiler, new THREE.BoxGeometry(0.04, 0.2, 0.12), titanium, side * 0.4, -0.14, 0.05);
    }
    add(this.activeSpoiler, new THREE.BoxGeometry(1.7, 0.018, 0.04), this.brakeLightMat, 0, -0.015, 0.16);

    // ---------------------------------------------------------------------
    // 5. FOUR WHEELS (original proportions & positions)
    // ---------------------------------------------------------------------
    const wheelPositions: [number, number, number, boolean][] = [
      [-0.96, 0.36, -1.42, true], // FL
      [0.96, 0.36, -1.42, true], // FR
      [-0.99, 0.38, 1.36, false], // RL
      [0.99, 0.38, 1.36, false], // RR
    ];
    for (const [wx, wy, wz, isFront] of wheelPositions) {
      const side = wx < 0 ? -1 : 1;
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wx, wy, wz);
      this.root.add(steerPivot);
      this.wheelSteerPivots.push(steerPivot);

      const radius = isFront ? 0.35 : 0.38;
      const width = isFront ? 0.3 : 0.36;

      // Brake disc + gold caliper fixed to the steering knuckle.
      const disc = add(steerPivot, new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.035, 20), titanium, side * -0.045, 0, 0, 0, 0, Math.PI / 2);
      disc.castShadow = false;
      add(steerPivot, new THREE.BoxGeometry(0.085, 0.2, 0.13), caliperMat, side * -0.02, 0.06, isFront ? 0.12 : -0.12);

      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);
      this.wheelSpinGroups.push(spinGroup);

      const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 32);
      tireGeo.rotateZ(Math.PI / 2);
      const tireMesh = new THREE.Mesh(tireGeo, tireMat);
      tireMesh.castShadow = true;
      spinGroup.add(tireMesh);
      // Rounded sidewall shoulders.
      for (const s of [-1, 1]) {
        const shoulderGeo = new THREE.TorusGeometry(radius * 0.86, radius * 0.12, 8, 24);
        shoulderGeo.rotateY(Math.PI / 2);
        const shoulder = new THREE.Mesh(shoulderGeo, tireMat);
        shoulder.position.x = s * width * 0.34;
        spinGroup.add(shoulder);
      }

      const rimGeo = new THREE.CylinderGeometry(radius * 0.69, radius * 0.69, width + 0.02, 24);
      rimGeo.rotateZ(Math.PI / 2);
      spinGroup.add(new THREE.Mesh(rimGeo, rimMat));
      const hubGeo = new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width + 0.045, 14);
      hubGeo.rotateZ(Math.PI / 2);
      spinGroup.add(new THREE.Mesh(hubGeo, goldAccent));
      for (let sp = 0; sp < 5; sp++) {
        const spokeGeo = new THREE.BoxGeometry(width + 0.032, radius * 1.34, 0.032);
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.rotation.x = (sp * Math.PI) / 5;
        spinGroup.add(spoke);
        const twin = new THREE.Mesh(spokeGeo, glossBlack);
        twin.rotation.x = (sp * Math.PI) / 5 + 0.16;
        twin.scale.y = 0.34;
        spinGroup.add(twin);
      }
    }

    // ---------------------------------------------------------------------
    // 6. UNFURLING AIRCRAFT WINGS
    // ---------------------------------------------------------------------
    const mainSpan = 2.45;
    const outerSpan = 2.15;
    const buildWingSide = (side: -1 | 1) => {
      // Hinged carbon bay covers on the rear haunches.
      const bayDoor = new THREE.Group();
      bayDoor.position.set(side * 0.94, 0.80, 0.14);
      this.chassisBody.add(bayDoor);
      add(bayDoor, new THREE.BoxGeometry(0.05, 0.2, 1.55), satinCarbon, side * 0.02, -0.1, 0);
      const lockStrip = add(bayDoor, new THREE.BoxGeometry(0.018, 0.022, 1.3), this.wingLockLights, side * 0.052, -0.035, 0);
      lockStrip.castShadow = false;

      // Telescoping titanium root spars.
      const rootSpar = new THREE.Group();
      rootSpar.position.set(side * 0.35, 0.7, 0.15);
      this.chassisBody.add(rootSpar);
      add(rootSpar, new THREE.BoxGeometry(0.78, 0.065, 0.09), titanium, side * 0.25, 0.02, -0.33);
      add(rootSpar, new THREE.BoxGeometry(0.78, 0.065, 0.09), titanium, side * 0.25, 0.02, 0.33);
      add(rootSpar, new THREE.BoxGeometry(0.64, 0.03, 0.56), glossBlack, side * 0.26, -0.035, 0, 0, 0, 0);
      const joint = add(rootSpar, new THREE.CylinderGeometry(0.12, 0.12, 0.13, 16), titanium, side * 0.62, 0.0, -0.25, 0, 0, Math.PI / 2);
      joint.castShadow = true;

      // Main swept wing section.
      const mainWingPivot = new THREE.Group();
      mainWingPivot.position.set(side * 0.62, 0, -0.25);
      rootSpar.add(mainWingPivot);
      const mainFoil = add(mainWingPivot, wingGeometry(mainSpan, 1.1, 0.62, 0.105, 0.16), paint, 0, 0.02, 0.36);
      mainFoil.scale.x = side;
      const mainEdge = add(mainWingPivot, new THREE.BoxGeometry(mainSpan * 0.94, 0.03, 0.075), this.wingLockLights, side * mainSpan * 0.48, 0.062, -0.14);
      mainEdge.scale.x = 1;
      mainEdge.castShadow = false;
      // Under-wing hydraulic brace.
      add(mainWingPivot, new THREE.BoxGeometry(1.35, 0.045, 0.07), titanium, side * 0.68, -0.095, 0.24, 0, side * -0.12, 0);
      // Outer hinge knuckle.
      add(mainWingPivot, new THREE.BoxGeometry(0.17, 0.11, 0.78), satinCarbon, side * mainSpan, 0.02, 0.38);

      // Outer folding wing panel.
      const outerWingPivot = new THREE.Group();
      outerWingPivot.position.set(side * mainSpan, 0.05, 0.32);
      mainWingPivot.add(outerWingPivot);
      const outerFoil = add(outerWingPivot, wingGeometry(outerSpan, 0.62, 0.34, 0.066, 0.14), paint, 0, 0.015, 0);
      outerFoil.scale.x = side;
      const outerStripe = add(outerWingPivot, new THREE.BoxGeometry(outerSpan * 0.86, 0.026, 0.05), this.wingLockLights, side * outerSpan * 0.5, 0.054, -0.1);
      outerStripe.castShadow = false;

      // Articulating trailing-edge aileron.
      const ailSpan = outerSpan * 0.82;
      const aileron = add(outerWingPivot, wingGeometry(ailSpan, 0.16, 0.11, 0.036, 0.02), satinCarbon,
        side * (outerSpan * 0.56 - ailSpan * 0.5), 0.0, 0.3);
      aileron.scale.x = side;

      // Raked sharklet winglet with navigation light.
      const winglet = add(outerWingPivot, new THREE.BoxGeometry(0.055, 0.44, 0.44), satinCarbon, side * outerSpan, 0.2, 0.14, 0, side * -0.12, side * -0.32);
      winglet.castShadow = true;
      const navMat = new THREE.MeshStandardMaterial({
        color: side === -1 ? 0xff2222 : 0x22ff55,
        emissive: side === -1 ? 0xff0000 : 0x00ff44,
        emissiveIntensity: 2.2,
      });
      const nav = add(outerWingPivot, new THREE.BoxGeometry(0.07, 0.07, 0.15), navMat, side * (outerSpan + 0.07), 0.42, 0.16);
      nav.castShadow = false;

      return { bayDoor, rootSpar, mainWingPivot, outerWingPivot, aileron };
    };
    const leftWing = buildWingSide(-1);
    const rightWing = buildWingSide(1);
    this.leftBayDoor = leftWing.bayDoor; this.rightBayDoor = rightWing.bayDoor;
    this.leftRootSpar = leftWing.rootSpar; this.rightRootSpar = rightWing.rootSpar;
    this.leftMainWingPivot = leftWing.mainWingPivot; this.rightMainWingPivot = rightWing.mainWingPivot;
    this.leftOuterWingPivot = leftWing.outerWingPivot; this.rightOuterWingPivot = rightWing.outerWingPivot;
    this.leftAileron = leftWing.aileron; this.rightAileron = rightWing.aileron;

    // Rear horizontal tail stabilizers.
    this.leftTailStabilizer = new THREE.Group();
    this.leftTailStabilizer.position.set(-0.35, 0.78, 2.02);
    this.chassisBody.add(this.leftTailStabilizer);
    const leftTail = add(this.leftTailStabilizer, wingGeometry(0.98, 0.44, 0.25, 0.042, 0.12), satinCarbon, 0, 0, 0);
    leftTail.scale.x = -1;
    add(this.leftTailStabilizer, new THREE.BoxGeometry(0.045, 0.18, 0.26), satinCarbon, -0.94, 0.07, 0.13, 0, 0, 0.16);

    this.rightTailStabilizer = new THREE.Group();
    this.rightTailStabilizer.position.set(0.35, 0.78, 2.02);
    this.chassisBody.add(this.rightTailStabilizer);
    add(this.rightTailStabilizer, wingGeometry(0.98, 0.44, 0.25, 0.042, 0.12), satinCarbon, 0, 0, 0);
    add(this.rightTailStabilizer, new THREE.BoxGeometry(0.045, 0.18, 0.26), satinCarbon, 0.94, 0.07, 0.13, 0, 0, -0.16);

    this.updateWingAnimation(0, 0, 0, 0, false);
    this.chassisBody.updateMatrixWorld(true);
    const inverseBody = this.chassisBody.matrixWorld.clone().invert();
    for (const mesh of this.bodyMeshes) {
      mesh.geometry = mesh.geometry.clone();
      const attr = mesh.geometry.getAttribute('position');
      const transform = inverseBody.clone().multiply(mesh.matrixWorld);
      const local = Array.from({ length: attr.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(attr, i).applyMatrix4(transform));
      this.bodyVertices.push({ mesh, original: new Float32Array(attr.array), local });
    }
  }

  public updateCrumple(dt: number) {
    this.crumple.step(dt);
    this.chassisBody.updateMatrixWorld(true);
    const bodyInverse = this.chassisBody.matrixWorld.clone().invert();
    const delta = new THREE.Vector3();
    for (const { mesh, original, local } of this.bodyVertices) {
      const toMesh = new THREE.Matrix3().setFromMatrix4(bodyInverse.clone().multiply(mesh.matrixWorld)).invert();
      const attr = mesh.geometry.getAttribute('position');
      const c = this.crumple.offset;
      for (let i = 0; i < local.length; i++) {
        const p = local[i];
        const front = Math.max(0, Math.min(1, (-p.z - 0.35) / 1.9));
        const rear = Math.max(0, Math.min(1, (p.z - 0.35) / 1.9));
        const left = Math.max(0, Math.min(1, (-p.x - 0.2) / 0.85));
        const right = Math.max(0, Math.min(1, (p.x - 0.2) / 0.85));
        const top = Math.max(0, Math.min(1, (p.y - 0.55) / 0.65));
        const bottom = Math.max(0, Math.min(1, (0.55 - p.y) / 0.4));
        const buckle = Math.sin(p.z * 7 + p.x * 3) * (c[0] * front + c[1] * rear) * 0.12;
        delta.set(c[2] * left - c[3] * right, -c[4] * top + c[5] * bottom + buckle, c[0] * front - c[1] * rear).applyMatrix3(toMesh);
        attr.setXYZ(i, original[i * 3] + delta.x, original[i * 3 + 1] + delta.y, original[i * 3 + 2] + delta.z);
      }
      attr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
    }
  }

  private smoothStep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  /** Drives the four-stage dramatic wing transformation. */
  public updateWingAnimation(
    progress: number,
    pitchInput: number,
    rollInput: number,
    brakeInput: number,
    isAirborne: boolean,
    damage?: ComponentDamage
  ): WingStatus {
    const p = Math.max(0, Math.min(1, progress));
    const s1 = this.smoothStep(0.0, 0.2, p);
    const s2 = this.smoothStep(0.16, 0.45, p);
    const s3 = this.smoothStep(0.4, 0.76, p);
    const s4 = this.smoothStep(0.7, 1.0, p);

    // Stage 1: haunches peel open and the active rear wing lifts.
    const bayAngle = s1 * 0.62 - s4 * 0.3;
    this.leftBayDoor.rotation.z = -bayAngle;
    this.rightBayDoor.rotation.z = bayAngle;

    // Stage 2: titanium root spars telescope outward from the side pods.
    const rootOut = 0.08 + s2 * 0.42;
    this.leftRootSpar.position.x = -rootOut;
    this.rightRootSpar.position.x = rootOut;
    this.leftRootSpar.visible = p > 0.02 && (!damage || damage.leftWing < 1);
    this.rightRootSpar.visible = p > 0.02 && (!damage || damage.rightWing < 1);

    // Stage 3: main wing sections sweep out of their rearward stowed fold.
    const sweepAngle = (1 - s3) * 1.48 + 0.08;
    const leftDmgTilt = damage ? damage.leftWing * 0.28 : 0;
    const rightDmgTilt = damage ? damage.rightWing * 0.28 : 0;
    this.leftMainWingPivot.rotation.y = sweepAngle;
    this.leftMainWingPivot.rotation.z = -leftDmgTilt;
    this.rightMainWingPivot.rotation.y = -sweepAngle;
    this.rightMainWingPivot.rotation.z = rightDmgTilt;
    const emergeScale = 0.45 + 0.55 * this.smoothStep(0.15, 0.55, p);
    this.leftMainWingPivot.scale.set(emergeScale, 1, emergeScale);
    this.rightMainWingPivot.scale.set(emergeScale, 1, emergeScale);

    // Stage 4: outer panels unfold from their vertical fold into full aircraft span.
    const foldAngle = (1 - s4) * 3.05;
    this.leftOuterWingPivot.rotation.z = -foldAngle + 0.04;
    this.rightOuterWingPivot.rotation.z = foldAngle - 0.04;

    // Tail stabilizers slide out of the tail cone.
    const tailExt = this.smoothStep(0.25, 0.85, p);
    this.leftTailStabilizer.visible = p > 0.1;
    this.rightTailStabilizer.visible = p > 0.1;
    this.leftTailStabilizer.position.x = -0.35 - tailExt * 0.52;
    this.rightTailStabilizer.position.x = 0.35 + tailExt * 0.52;
    this.leftTailStabilizer.rotation.x = -pitchInput * 0.28;
    this.rightTailStabilizer.rotation.x = -pitchInput * 0.28;

    this.leftAileron.rotation.x = rollInput * 0.35 - brakeInput * 0.25;
    this.rightAileron.rotation.x = -rollInput * 0.35 - brakeInput * 0.25;

    this.activeSpoiler.position.y = 0.86 + (p * 0.11 + brakeInput * 0.06);
    this.activeSpoiler.rotation.x = -0.08 - brakeInput * 0.38 - (isAirborne ? pitchInput * 0.2 : 0) - s1 * 0.16;

    this.wingLockLights.emissiveIntensity = p > 0.96 ? 2.8 : p > 0.02 ? 1.1 : 0.18;
    this.brakeLightMat.emissiveIntensity = brakeInput > 0.1 ? 3.5 : 1.4;
    this.thrusterGlowMat.emissiveIntensity = isAirborne ? 3.0 : 0.35 + s2 * 0.5;

    if (damage && (damage.leftWing >= 0.85 || damage.rightWing >= 0.85)) return 'JAMMED_DAMAGED';
    if (p <= 0.005) return 'STOWED';
    if (p >= 0.995) return 'DEPLOYED_LOCKED';
    if (p < 0.22) return 'STAGE_1_BAYS_UNLOCKING';
    if (p < 0.46) return 'STAGE_2_ROOT_SPARS_EXTENDING';
    if (p < 0.76) return 'STAGE_3_MAIN_FOIL_SWEEPING';
    return 'STAGE_4_OUTER_WINGS_LOCKING';
  }

  public applyDamageVisuals(dmg: ComponentDamage) {
    this.frontBumperGroup.visible = dmg.frontBumper < 1;
    this.frontBumperGroup.rotation.z = dmg.frontBumper * 0.22;
    this.frontBumperGroup.rotation.x = dmg.frontBumper * 0.18;
    this.frontBumperGroup.position.y = 0.44 - dmg.frontBumper * 0.08;

    this.rearDiffuserGroup.visible = dmg.rearDiffuser < 1;
    this.rearDiffuserGroup.rotation.z = -dmg.rearDiffuser * 0.2;

    this.leftDoorGroup.visible = dmg.leftDoor < 1;
    this.leftDoorGroup.rotation.y = -dmg.leftDoor * 0.35;
    this.leftDoorGroup.rotation.z = dmg.leftDoor * 0.18;

    this.rightDoorGroup.visible = dmg.rightDoor < 1;
    this.rightDoorGroup.rotation.y = dmg.rightDoor * 0.35;
    this.rightDoorGroup.rotation.z = -dmg.rightDoor * 0.18;

    this.windshieldCracks.visible = dmg.windshield > 0.15;

    const wheelDmgs = [dmg.wheelFL, dmg.wheelFR, dmg.wheelRL, dmg.wheelRR];
    for (let i = 0; i < 4; i++) {
      this.wheelSteerPivots[i].visible = !this.isExploded && wheelDmgs[i] < 1;
      this.wheelSpinGroups[i].rotation.z = wheelDmgs[i] * 0.28;
    }
  }

  public setExplodedState(exploded: boolean) {
    this.isExploded = exploded;
    this.chassisBody.visible = !exploded;
    this.charredCoreGroup.visible = exploded;
    for (let i = 0; i < 4; i++) this.wheelSteerPivots[i].visible = !exploded;
  }
}

function smartSign(v: number): number {
  return v < 0 ? -1 : 1;
}
