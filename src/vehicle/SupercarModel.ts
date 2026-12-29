import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ComponentDamage, WingStatus } from '../types/game';
import { CrumpleBody } from '../physics/CrumpleBody';
import { createAureliaCar, AureliaCar } from './aureliaCar';

const WING_STATUS: Record<string, WingStatus> = {
  STOWED: 'STOWED',
  DEPLOYED_LOCKED: 'DEPLOYED_LOCKED',
  STAGE_1_BAYS_UNLOCKING: 'STAGE_1_BAYS_UNLOCKING',
  STAGE_2_ROOT_SPARS_EXTENDING: 'STAGE_2_ROOT_SPARS_EXTENDING',
  STAGE_3_MAIN_WINGS_SWEEPING: 'STAGE_3_MAIN_FOIL_SWEEPING',
  STAGE_4_OUTER_PANELS_UNFURLING: 'STAGE_4_OUTER_WINGS_LOCKING',
};

/**
 * The player's car: the Aurelia V12 Stradale from aurelia-hypercar-3d.html (see aureliaCar.js),
 * wrapped in the hierarchy and controls PhysicsEngine expects.
 */
export class SupercarModel {
  public root: THREE.Group;
  public chassisBody: THREE.Group;
  public charredCoreGroup: THREE.Group;
  public readonly crumple = new CrumpleBody();
  private readonly bodyVertices: {
    mesh: THREE.Mesh;
    original: Float32Array;
    /** Local-space copy: x, y, z per vertex (compact, ~120k vertices across the body shells). */
    local: Float32Array;
    toMesh: THREE.Matrix3;
  }[] = [];
  private readonly crumpleDelta = new THREE.Vector3();
  private readonly lastCrumple = new Float64Array(6);
  private bodyDeformed = false;
  private isExploded = false;

  private readonly aurelia: AureliaCar;
  private readonly leftDoor: THREE.Group;
  private readonly rightDoor: THREE.Group;

  // 4 Wheels (steer pivot -> spin group), ordered FL, FR, RL, RR.
  public wheelSteerPivots: THREE.Group[] = [];
  public wheelSpinGroups: THREE.Group[] = [];

  constructor() {
    this.root = new THREE.Group();
    this.chassisBody = new THREE.Group();
    this.root.add(this.chassisBody);

    // Scorched spaceframe revealed only when the car is blown apart.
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

    this.aurelia = createAureliaCar();
    // Aurelia's nose points +Z; the game drives toward -Z.
    this.aurelia.root.rotation.y = Math.PI;
    this.chassisBody.add(this.aurelia.root);

    // Move the four wheels onto steer pivots under root (same contract as the old model):
    // wheels are ordered FL, FR, RL, RR and don't inherit the body's suspension offset.
    const wheelOrder = [2, 0, 3, 1];
    for (let i = 0; i < 4; i++) {
      const wheel = this.aurelia.wheels[wheelOrder[i]];
      const pos = wheel.position.clone();
      wheel.position.set(0, 0, 0);
      wheel.rotation.y = Math.PI; // follow the flipped body, clear the showroom steer angle
      const pivot = new THREE.Group();
      pivot.position.set(-pos.x, pos.y, -pos.z);
      const spin = new THREE.Group();
      spin.add(wheel);
      pivot.add(spin);
      this.root.add(pivot);
      this.wheelSteerPivots.push(pivot);
      this.wheelSpinGroups.push(spin);
    }

    const left = this.aurelia.doors.find((d) => d.side < 0) ?? this.aurelia.doors[0];
    const right = this.aurelia.doors.find((d) => d.side > 0) ?? this.aurelia.doors[this.aurelia.doors.length - 1];
    this.leftDoor = left.pivot;
    this.rightDoor = right.pivot;

    // Crumple only the main body shells (largest meshes); deforming all 500+ bolts and
    // badges every frame would stall the game loop.
    const big: THREE.Mesh[] = [];
    this.aurelia.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry?.attributes?.position?.count >= 1000) big.push(mesh);
    });
    big.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count);
    const crumpleMeshes = big.slice(0, 40);

    // Draw-call budget: the car has 500+ small static parts. Merge static opaque parts that
    // share a material into one mesh each (wings, doors, wheels and the crumple shells stay
    // separate), which cuts the per-frame draw calls without changing the look.
    this.mergeStaticMeshes(new Set(crumpleMeshes));
    this.updateWingAnimation(0, 0, 0, 0, false);

    this.chassisBody.updateMatrixWorld(true);
    const inverseBody = this.chassisBody.matrixWorld.clone().invert();
    const v = new THREE.Vector3();
    for (const mesh of crumpleMeshes) {
      mesh.geometry = mesh.geometry.clone();
      const attr = mesh.geometry.getAttribute('position');
      const transform = inverseBody.clone().multiply(mesh.matrixWorld);
      // Compact local copy (3 floats per vertex) instead of one Vector3 per vertex: the body
      // shells hold ~120k vertices, so this saves several MB of heap and GC work at startup.
      const local = new Float32Array(attr.count * 3);
      for (let i = 0; i < attr.count; i++) {
        v.fromBufferAttribute(attr, i).applyMatrix4(transform);
        local[i * 3] = v.x;
        local[i * 3 + 1] = v.y;
        local[i * 3 + 2] = v.z;
      }
      this.bodyVertices.push({
        mesh,
        original: new Float32Array(attr.array),
        local,
        toMesh: new THREE.Matrix3().setFromMatrix4(transform).invert(),
      });
    }
  }

  /**
   * Merge static opaque parts of the Aurelia body by material and vertex layout. Animated
   * parts (doors, wings and their lights) are found by comparing transforms at wing progress
   * 0 and 0.5 (the wing update is a pure function of progress), and the crumple shells are
   * passed in `keep`, so every animation and crash deformation works exactly as before.
   */
  private mergeStaticMeshes(keep: Set<THREE.Mesh>): void {
    const root = this.aurelia.root;
    root.updateMatrixWorld(true);
    const animated = new Set<THREE.Object3D>();
    for (const d of this.aurelia.doors) animated.add(d.pivot);
    const before = new Map<THREE.Object3D, number[]>();
    const snap = (o: THREE.Object3D) => [
      o.position.x, o.position.y, o.position.z,
      o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w,
      o.scale.x, o.scale.y, o.scale.z,
      o.visible ? 1 : 0,
    ];
    root.traverse((o) => { before.set(o, snap(o)); });
    this.aurelia.updateWingAnimation(0.5, 0);
    root.traverse((o) => {
      const a = before.get(o);
      if (!a) return;
      const b = snap(o);
      for (let i = 0; i < a.length; i++) {
        if (Math.abs(a[i] - b[i]) > 1e-6) { animated.add(o); break; }
      }
    });
    this.aurelia.updateWingAnimation(0, 0);

    const isAnimated = (o: THREE.Object3D) => {
      for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (animated.has(p)) return true;
      return false;
    };
    type Group = {
      material: THREE.Material;
      meshes: THREE.Mesh[];
      renderOrder: number;
      castShadow: boolean;
      receiveShadow: boolean;
    };
    const groups = new Map<string, Group>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry || Array.isArray(m.material) || keep.has(m)) return;
      if ((m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
      const mat = m.material as THREE.Material;
      if (mat.transparent || mat.depthWrite === false || m.morphTargetInfluences || isAnimated(m)) return;
      const g = m.geometry;
      const layout = Object.keys(g.attributes)
        .sort()
        .map((k) => { const a = g.attributes[k] as THREE.BufferAttribute; return `${k}:${a.itemSize}:${a.normalized ? 1 : 0}`; })
        .join(',');
      const sig = `${mat.uuid}|${g.index ? 'i' : 'n'}|${layout}|${m.renderOrder || 0}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}`;
      let entry = groups.get(sig);
      if (!entry) {
        entry = { material: mat, meshes: [], renderOrder: m.renderOrder || 0, castShadow: m.castShadow, receiveShadow: m.receiveShadow };
        groups.set(sig, entry);
      }
      entry.meshes.push(m);
    });
    const inverseRoot = root.matrixWorld.clone().invert();
    const rel = new THREE.Matrix4();
    for (const entry of groups.values()) {
      if (entry.meshes.length < 2) continue;
      const geos: THREE.BufferGeometry[] = [];
      for (const m of entry.meshes) {
        const g = m.geometry.clone();
        g.applyMatrix4(rel.multiplyMatrices(inverseRoot, m.matrixWorld));
        geos.push(g);
      }
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, entry.material);
      mesh.name = 'aero-merged';
      mesh.renderOrder = entry.renderOrder;
      mesh.castShadow = entry.castShadow;
      mesh.receiveShadow = entry.receiveShadow;
      root.add(mesh);
      for (const m of entry.meshes) m.parent?.remove(m);
    }
  }

  public updateCrumple(dt: number) {
    this.crumple.step(dt);
    const c = this.crumple.offset;
    const any = c[0] !== 0 || c[1] !== 0 || c[2] !== 0 || c[3] !== 0 || c[4] !== 0 || c[5] !== 0;
    let moved = any !== this.bodyDeformed;
    if (!moved) {
      for (let i = 0; i < 6; i++) if (Math.abs(c[i] - this.lastCrumple[i]) > 1e-4) { moved = true; break; }
    }
    if (!moved) return;
    for (let i = 0; i < 6; i++) this.lastCrumple[i] = c[i];
    this.bodyDeformed = any;

    const delta = this.crumpleDelta;
    for (const { mesh, original, local, toMesh } of this.bodyVertices) {
      const attr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const count = local.length / 3;
      for (let i = 0; i < count; i++) {
        const px = local[i * 3];
        const py = local[i * 3 + 1];
        const pz = local[i * 3 + 2];
        const front = Math.max(0, Math.min(1, (-pz - 0.35) / 1.9));
        const rear = Math.max(0, Math.min(1, (pz - 0.35) / 1.9));
        const left = Math.max(0, Math.min(1, (-px - 0.2) / 0.85));
        const right = Math.max(0, Math.min(1, (px - 0.2) / 0.85));
        const top = Math.max(0, Math.min(1, (py - 0.55) / 0.65));
        const bottom = Math.max(0, Math.min(1, (0.55 - py) / 0.4));
        const buckle = Math.sin(pz * 7 + px * 3) * (c[0] * front + c[1] * rear) * 0.12;
        delta.set(c[2] * left - c[3] * right, -c[4] * top + c[5] * bottom + buckle, c[0] * front - c[1] * rear).applyMatrix3(toMesh);
        attr.setXYZ(i, original[i * 3] + delta.x, original[i * 3 + 1] + delta.y, original[i * 3 + 2] + delta.z);
      }
      attr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
    }
  }

  /** Drives the Aurelia's own four-stage wing transformation. */
  public updateWingAnimation(
    progress: number,
    _pitchInput: number,
    _rollInput: number,
    _brakeInput: number,
    isAirborne: boolean,
    damage?: ComponentDamage,
  ): WingStatus {
    this.aurelia.setLights(isAirborne);
    const state = this.aurelia.updateWingAnimation(progress, performance.now() / 1000);
    if (damage && (damage.leftWing >= 0.85 || damage.rightWing >= 0.85)) return 'JAMMED_DAMAGED';
    return WING_STATUS[state.status] ?? 'STOWED';
  }

  public applyDamageVisuals(dmg: ComponentDamage) {
    this.leftDoor.visible = dmg.leftDoor < 1;
    this.leftDoor.rotation.set(0, -dmg.leftDoor * 0.35, dmg.leftDoor * 0.18);
    this.rightDoor.visible = dmg.rightDoor < 1;
    this.rightDoor.rotation.set(0, dmg.rightDoor * 0.35, -dmg.rightDoor * 0.18);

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
