import * as THREE from 'three';
import {
  ComponentDamage,
  DetachedDebris,
  ParticleItem,
  TelemetryData,
  VehicleMode,
  WingStatus,
} from '../types/game';
import { PropCollider } from '../manhattan/world/props';
import { SupercarModel } from '../vehicle/SupercarModel';
import { CityWorld } from '../world/CityWorld';

export interface InputState {
  w: boolean;
  s: boolean;
  a: boolean;
  d: boolean;
  space: boolean;
  arrowUp: boolean;
  arrowDown: boolean;
  arrowLeft: boolean;
  arrowRight: boolean;
}

const MPS_TO_MPH = 2.23694;
const MPS_TO_KTS = 1.94384;
const METERS_TO_FEET = 3.28084;

export class PhysicsEngine {
  private car: SupercarModel;
  private world: CityWorld;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  // Spatial & kinematic state
  public position = new THREE.Vector3();
  public velocity = new THREE.Vector3();
  public heading = 0; // radians, 0 = -Z, +PI/2 = -X (Three.js Y rotation)
  public pitch = 0; // radians, positive = nose up
  public roll = 0; // radians, positive = left bank (+X side up)

  // Angular velocities
  private yawRate = 0;
  private pitchRate = 0;
  private rollRate = 0;

  // Dev inspection: freeze chase camera so a debug camera can be placed freely
  public debugCamera = false;

  // Driving & terrain-alignment state
  private forwardSpeed = 0; // m/s along vehicle forward axis
  private steerAngle = 0;
  private wheelRotation = 0;
  private suspensionOffset = 0;
  private dynPitchOffset = 0;
  private dynRollOffset = 0;
  private takeoffRotation = 0;
  private isGrounded = true;
  private currentSurfaceHeight = 0;
  private currentSurfaceType: TelemetryData['surfaceType'] = 'ROAD';

  // Wing transformation state (5.2 seconds full cycle)
  public wingProgress = 0; // 0.0 = stowed, 1.0 = deployed
  public wingTarget = 0; // 0 or 1
  private readonly wingSpeed = 1 / 5.2; // 5.2 seconds duration
  private wingCameraHighlightTimer = 0;

  // Mode, Explosion & Ocean Sinking state
  public mode: VehicleMode = 'DRIVING';
  public wingStatus: WingStatus = 'STOWED';
  public health = 100;
  public damage: ComponentDamage = this.createCleanDamage();

  private isSinking = false;
  private sinkTimer = 0;
  private sinkBubbleTimer = 0;
  private underwater = false;
  private sinkFloor: THREE.Mesh | null = null;
  private readonly skyBackground: THREE.Scene['background'];
  private readonly skyFog: THREE.Scene['fog'];

  private explosionTimer = 0;
  private explosionCoreAngVel = new THREE.Vector3();
  // Public so the renderer can pre-link the extra-light shader variant while loading.
  public readonly explosionLight: THREE.PointLight;

  // Cooldowns & scratch arrays for obstacle collisions
  private barrierHitCooldown = 0;
  private propHitCooldown = 0;
  private readonly tmpProps: PropCollider[] = [];
  private readonly tmpBarriers: Array<{ arr: number[]; idx: number }> = [];

  // Shared particle geometries (zero per-impact geometry churn)
  private readonly sparkGeo = new THREE.BoxGeometry(0.1, 0.1, 0.34);
  private readonly fireSphereGeo = new THREE.DodecahedronGeometry(0.62, 1);
  private readonly smokeSphereGeo = new THREE.DodecahedronGeometry(0.75, 0);
  private readonly splashGeo = new THREE.SphereGeometry(0.18, 6, 5);
  private readonly shockwaveGeo = new THREE.RingGeometry(0.65, 1.25, 28);

  // Particles & Detached 3D Debris
  private particles: ParticleItem[] = [];
  private debrisList: DetachedDebris[] = [];
  private smokeTimer = 0;

  // Camera state
  private camPosition = new THREE.Vector3(0, 3.2, 247.5);
  private camLookTarget = new THREE.Vector3(0, 1.2, 230);
  // Per-frame camera scratch vectors: no Vector3 allocations inside the game loop.
  private readonly camDesiredPos = new THREE.Vector3();
  private readonly camDesiredLook = new THREE.Vector3();
  private camRoll = 0;
  private cameraShake = 0;

  // Status banner notification
  private statusBanner: string | null = null;
  private statusBannerSeverity: TelemetryData['statusBannerSeverity'] = 'info';
  private statusBannerTimer = 0;

  // FPS tracking
  private frameCount = 0;
  private fpsAccum = 0;
  private currentFps = 60;

  constructor(
    car: SupercarModel,
    world: CityWorld,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera
  ) {
    this.car = car;
    this.world = world;
    this.scene = scene;
    this.camera = camera;
    this.skyBackground = scene.background;
    this.skyFog = scene.fog;
    // The explosion flash is a PointLight, but a light that is always in the scene
    // costs ~2fps on every fragment. Keep it detached and let App.tsx link the
    // extra-light shader variant during loading so the first blast doesn't relink
    // the whole city (~1.7s freeze).
    this.explosionLight = new THREE.PointLight(0xff6a00, 0, 72, 1.6);
    this.resetToSpawn();
  }

  private createCleanDamage(): ComponentDamage {
    return {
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
    };
  }

  public triggerBanner(
    text: string,
    severity: TelemetryData['statusBannerSeverity'] = 'info',
    duration = 3.0
  ) {
    this.statusBanner = text;
    this.statusBannerSeverity = severity;
    this.statusBannerTimer = duration;
  }

  /**
   * Toggle Wing Deployment / Retraction ('F' key)
   */
  public toggleWings() {
    if (this.mode === 'EXPLODED' || this.isSinking) return;

    if (this.damage.leftWing >= 0.85 || this.damage.rightWing >= 0.85) {
      this.triggerBanner('WING ACTUATORS JAMMED — PRESS [Q] TO REPAIR', 'danger', 3.2);
      return;
    }

    if (this.wingTarget === 0) {
      this.wingTarget = 1;
      this.wingCameraHighlightTimer = 4.8;
      this.triggerBanner('DEPLOYING AERO-V12 FLIGHT WINGS', 'info', 3.5);
    } else {
      this.wingTarget = 0;
      this.wingCameraHighlightTimer = 3.2;
      this.triggerBanner('RETRACTING WINGS TO ROAD CONFIGURATION', 'info', 3.0);
    }
  }

  /**
   * Instant Reset ('R' key or automatic post-explosion / post-ocean-sink respawn)
   */
  public resetToSpawn(customBanner?: string, keepPosition = false) {
    const sp = keepPosition
      ? { x: this.position.x, y: this.position.y, z: this.position.z, heading: this.heading }
      : this.world.spawn;
    if (!keepPosition) this.world.resetBrokenProps();

    if (this.sinkFloor) {
      this.scene.remove(this.sinkFloor);
      this.sinkFloor.geometry.dispose();
      (this.sinkFloor.material as THREE.Material).dispose();
      this.sinkFloor = null;
    }
    if (this.underwater) {
      this.scene.background = this.skyBackground;
      this.scene.fog = this.skyFog;
      this.underwater = false;
    }

    this.isSinking = false;
    this.sinkTimer = 0;
    this.sinkBubbleTimer = 0;
    this.explosionTimer = 0;
    this.explosionCoreAngVel.set(0, 0, 0);
    this.barrierHitCooldown = 0;
    this.propHitCooldown = 0;

    this.scene.remove(this.explosionLight);
    this.explosionLight.intensity = 0;

    this.position.set(sp.x, sp.y, sp.z);
    this.velocity.set(0, 0, 0);
    this.heading = sp.heading;
    this.pitch = 0;
    this.roll = 0;
    this.yawRate = 0;
    this.pitchRate = 0;
    this.rollRate = 0;

    this.forwardSpeed = 0;
    this.steerAngle = 0;
    this.wheelRotation = 0;
    this.suspensionOffset = 0;
    this.dynPitchOffset = 0;
    this.dynRollOffset = 0;
    this.takeoffRotation = 0;
    this.isGrounded = true;

    this.wingProgress = 0;
    this.wingTarget = 0;
    this.wingCameraHighlightTimer = 0;

    this.mode = 'DRIVING';
    this.wingStatus = 'STOWED';
    this.health = 100;
    this.damage = this.createCleanDamage();
    this.car.setExplodedState(false);
    this.car.applyDamageVisuals(this.damage);
    this.car.crumple.reset();
    this.car.updateCrumple(0);
    this.car.updateWingAnimation(0, 0, 0, 0, false, this.damage);

    // Align cleanly to exact 4-wheel slope at spawn
    const plane = this.sampleChassisGroundPlane(this.position.x, this.position.y + 1.0, this.position.z, this.heading);
    this.currentSurfaceHeight = plane.centerHeight;
    this.currentSurfaceType = plane.centerType;
    this.pitch = plane.slopePitch;
    this.roll = plane.slopeRoll;
    this.position.y = plane.minSafeY;

    // Clear all detached debris & particles
    for (const d of this.debrisList) {
      this.scene.remove(d.mesh);
    }
    this.debrisList = [];

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];

    this.cameraShake = 0;
    this.camRoll = 0;
    const sinH = Math.sin(sp.heading);
    const cosH = Math.cos(sp.heading);
    this.camPosition.set(sp.x + sinH * 7.2, this.position.y + 2.6, sp.z + cosH * 7.2);
    this.camLookTarget.set(sp.x - sinH * 12, this.position.y + 1.0, sp.z - cosH * 12);
    this.syncCarTransform();
    this.updateCamera(0.016, true);

    this.triggerBanner(
      customBanner ?? 'VEHICLE & SYSTEMS RESTORED — READY FOR FREE ROAM',
      'ready',
      2.8
    );
  }

  public repairInPlace() {
    if (this.isSinking || this.world.groundAt(this.position.x, this.position.z, this.position.y + 3).type === 'WATER') {
      this.triggerBanner('CANNOT REPAIR IN WATER — PRESS [R] TO RESET', 'warning', 3.2);
      return;
    }
    this.resetToSpawn('VEHICLE REPAIRED IN PLACE', true);
  }

  /**
   * Evaluates the ground/elevated/rooftop surface height beneath (x, y, z)
   */
  private evaluateSurfaceBeneath(x: number, y: number, z: number): {
    height: number;
    type: TelemetryData['surfaceType'];
    ceilingY: number | null;
  } {
    const ground = this.world.groundAt(x, z, y);
    let bestHeight = ground.height;
    let bestType = ground.type;
    const ceilingY: number | null = null;

    // Building rooftops are landable from the real footprint collision data.
    const roof = this.world.roofAt(x, z, y + 2.2);
    if (roof > -1e8 && y >= roof - 2.2 && roof > bestHeight) {
      bestHeight = roof;
      bestType = 'ROOFTOP';
    }

    return { height: bestHeight, type: bestType, ceilingY };
  }

  /**
   * Multi-point 4-wheel + underbody terrain sampler.
   * Computes true longitudinal hill pitch, cross-slope roll, and the exact minimum chassis Y
   * so none of the 4 tires, front splitter, rear diffuser, or belly ever phase into sloped terrain.
   */
  private sampleChassisGroundPlane(x: number, y: number, z: number, heading: number): {
    centerHeight: number;
    centerType: TelemetryData['surfaceType'];
    ceilingY: number | null;
    slopePitch: number;
    slopeRoll: number;
    minSafeY: number;
  } {
    const c = this.evaluateSurfaceBeneath(x, y + 0.6, z);
    const hC = c.height;
    if (c.type === 'WATER') {
      return {
        centerHeight: hC,
        centerType: 'WATER',
        ceilingY: c.ceilingY,
        slopePitch: 0,
        slopeRoll: 0,
        minSafeY: hC,
      };
    }

    const fx = -Math.sin(heading);
    const fz = -Math.cos(heading);
    const rx = Math.cos(heading);
    const rz = -Math.sin(heading);

    const clampCorner = (s: { height: number; type: TelemetryData['surfaceType'] }) => {
      if (s.type === 'WATER' || Math.abs(s.height - hC) > 1.85) return hC;
      return s.height;
    };

    const WB_F = 1.56;
    const WB_R = 1.52;
    const TRK = 0.97;

    // Wheels follow the center deck, not a nearby overhead ramp reached by the query allowance.
    const hFL = clampCorner(this.evaluateSurfaceBeneath(x + fx * WB_F - rx * TRK, hC, z + fz * WB_F - rz * TRK));
    const hFR = clampCorner(this.evaluateSurfaceBeneath(x + fx * WB_F + rx * TRK, hC, z + fz * WB_F + rz * TRK));
    const hRL = clampCorner(this.evaluateSurfaceBeneath(x - fx * WB_R - rx * TRK, hC, z - fz * WB_R - rz * TRK));
    const hRR = clampCorner(this.evaluateSurfaceBeneath(x - fx * WB_R + rx * TRK, hC, z - fz * WB_R + rz * TRK));
    const hNose = clampCorner(this.evaluateSurfaceBeneath(x + fx * 2.25, hC, z + fz * 2.25));
    const hTail = clampCorner(this.evaluateSurfaceBeneath(x - fx * 2.18, hC, z - fz * 2.18));

    const hFront = 0.5 * (hFL + hFR);
    const hRear = 0.5 * (hRL + hRR);
    const hLeft = 0.5 * (hFL + hRL);
    const hRight = 0.5 * (hFR + hRR);

    const slopePitch = THREE.MathUtils.clamp(Math.atan2(hFront - hRear, WB_F + WB_R), -0.55, 0.55);
    const slopeRoll = THREE.MathUtils.clamp(Math.atan2(hRight - hLeft, TRK * 2), -0.45, 0.45);

    const sinP = Math.sin(slopePitch);
    const sinR = Math.sin(slopeRoll);
    const CLEAR = 0.032;

    // World Y of local point (lx, ly, lz): posY + ly - lz * sinP + lx * sinR >= groundH + CLEAR
    const reqFL = hFL + CLEAR + (-WB_F) * sinP - (-TRK) * sinR;
    const reqFR = hFR + CLEAR + (-WB_F) * sinP - TRK * sinR;
    const reqRL = hRL + CLEAR + WB_R * sinP - (-TRK) * sinR;
    const reqRR = hRR + CLEAR + WB_R * sinP - TRK * sinR;
    // Nose splitter bottom sits at local ly = 0.24, lz = -2.25; rear diffuser bottom at ly = 0.22, lz = +2.18
    const reqNose = hNose + CLEAR - 0.21 + (-2.25) * sinP;
    const reqTail = hTail + CLEAR - 0.20 + 2.18 * sinP;

    const minSafeY = Math.max(hC + CLEAR, reqFL, reqFR, reqRL, reqRR, reqNose, reqTail);

    return {
      centerHeight: hC,
      centerType: c.type,
      ceilingY: c.ceilingY,
      slopePitch,
      slopeRoll,
      minSafeY,
    };
  }

  /**
   * Main Delta-Time Physics Step
   */
  public update(rawDt: number, input: InputState): TelemetryData {
    const dt = Math.min(rawDt, 0.05);

    // FPS counter
    this.frameCount++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.frameCount / this.fpsAccum);
      this.frameCount = 0;
      this.fpsAccum = 0;
    }

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) {
        this.statusBanner = null;
      }
    }

    if (this.wingCameraHighlightTimer > 0) {
      this.wingCameraHighlightTimer = Math.max(0, this.wingCameraHighlightTimer - dt);
    }

    if (this.barrierHitCooldown > 0) this.barrierHitCooldown = Math.max(0, this.barrierHitCooldown - dt);
    if (this.propHitCooldown > 0) this.propHitCooldown = Math.max(0, this.propHitCooldown - dt);

    // 1. Update Mechanical Wing Transformation
    if (this.mode !== 'EXPLODED' && !this.isSinking) {
      const canMoveWings = this.damage.leftWing < 0.85 && this.damage.rightWing < 0.85;
      if (canMoveWings) {
        if (this.wingProgress < this.wingTarget) {
          this.wingProgress = Math.min(1, this.wingProgress + this.wingSpeed * dt);
          if (this.wingProgress >= 1) {
            this.triggerBanner('WINGS LOCKED — ACCELERATE & HOLD [DOWN ARROW] FOR TAKEOFF', 'ready', 3.5);
          }
        } else if (this.wingProgress > this.wingTarget) {
          this.wingProgress = Math.max(0, this.wingProgress - this.wingSpeed * dt);
        }
      }
    }

    const pitchControl = (input.arrowDown ? 1 : 0) - (input.arrowUp ? 1 : 0);
    const rollControl = (input.arrowLeft ? 1 : 0) - (input.arrowRight ? 1 : 0);

    if (this.mode !== 'EXPLODED') {
      this.wingStatus = this.car.updateWingAnimation(
        this.wingProgress,
        pitchControl,
        rollControl,
        input.space ? 1 : 0,
        !this.isGrounded,
        this.damage
      );
    }

    // 2. Branch between Sinking, Exploded, Ground Driving, and Airborne Physics
    if (this.isSinking) {
      this.updateSinkingState(dt);
      if (!this.isSinking) {
        // Just respawned!
        return this.buildTelemetry(input);
      }
    } else if (this.mode === 'EXPLODED') {
      this.updateExplodedState(dt);
      if (this.mode !== 'EXPLODED') {
        return this.buildTelemetry(input);
      }
    } else if (this.isGrounded) {
      this.updateGroundDrivingPhysics(dt, input, pitchControl);
    } else {
      const surf = this.evaluateSurfaceBeneath(this.position.x, this.position.y, this.position.z);
      this.currentSurfaceHeight = surf.height;
      this.currentSurfaceType = 'AIR';
      this.updateAirborneFlightPhysics(dt, input, pitchControl, rollControl, surf.ceilingY);
    }

    // 3. Check 3D Building, Barrier, Streetlight, Tree, Sign & Shelter Collisions
    if (this.mode !== 'EXPLODED' && !this.isSinking) {
      this.resolveBuildingCollisions();
      if ((this.mode as VehicleMode) !== 'EXPLODED') {
        this.resolvePropAndBarrierCollisions();
      }
      // Re-clamp against ground plane if horizontal collision resolution nudged (x, z) uphill
      if (this.isGrounded && (this.mode as VehicleMode) !== 'EXPLODED' && !this.isSinking) {
        const postPlane = this.sampleChassisGroundPlane(
          this.position.x,
          this.position.y,
          this.position.z,
          this.heading
        );
        if (postPlane.centerType === 'WATER' && this.position.y <= this.world.waterY + 0.65) {
          this.startOceanSinking();
        } else if (this.position.y < postPlane.minSafeY) {
          this.position.y = postPlane.minSafeY;
        }
      }
    }

    // 4. Continuous Smoke if Damaged
    if (this.health < 65 && this.mode !== 'EXPLODED' && !this.isSinking) {
      this.smokeTimer += dt;
      const interval = this.health < 30 ? 0.04 : 0.09;
      if (this.smokeTimer >= interval) {
        this.smokeTimer = 0;
        this.spawnSmokeAndFire(this.health < 25);
      }
    }

    // 5. Update Detached 3D Debris & Particles
    this.updateDebrisAndParticles(dt);

    // 6. Sync 3D Supercar Transform & Chase Camera
    this.car.updateCrumple(dt);
    this.syncCarTransform();
    this.updateCamera(dt, false);

    return this.buildTelemetry(input);
  }

  /**
   * Ground Driving, 4-Wheel Hill Tracking & Takeoff Transition Physics
   */
  private updateGroundDrivingPhysics(dt: number, input: InputState, pitchControl: number) {
    const preSurf = this.evaluateSurfaceBeneath(this.position.x, this.position.y, this.position.z);
    this.currentSurfaceHeight = preSurf.height;
    this.currentSurfaceType = preSurf.type;

    // Immediate ocean submersion if on water at water level
    if (preSurf.type === 'WATER' && this.position.y <= this.world.waterY + 0.75) {
      this.startOceanSinking();
      return;
    }

    // Check if we drove off the edge of a rooftop, bridge, pier, or elevated highway
    if (this.position.y - preSurf.height > 1.55) {
      this.isGrounded = false;
      this.mode = 'AIRBORNE';
      return;
    }

    // Performance penalties from damage
    const engineHealthFactor = Math.max(0.35, 1.0 - this.damage.engine * 0.6);
    const wheelDmgPull =
      (this.damage.wheelFR + this.damage.wheelRR - (this.damage.wheelFL + this.damage.wheelRL)) * 0.22;

    const maxSpeedMps = (this.wingProgress > 0.8 ? 98 : 92) * engineHealthFactor;
    const maxReverseMps = 22;

    const drifting = input.space && (input.a || input.d) && Math.abs(this.forwardSpeed) > 6;

    // Subtle gravity assist/drag on steep hills
    const hillGradeAccel = -Math.sin(this.pitch) * 5.2;

    if (input.space) {
      const brakeDecel = drifting ? 7 : 38;
      if (Math.abs(this.forwardSpeed) < brakeDecel * dt) {
        this.forwardSpeed = 0;
      } else {
        this.forwardSpeed -= Math.sign(this.forwardSpeed) * brakeDecel * dt;
      }
      this.dynPitchOffset = THREE.MathUtils.lerp(
        this.dynPitchOffset,
        -0.025 * Math.sign(this.forwardSpeed),
        10 * dt
      );
    } else if (input.w) {
      if (this.forwardSpeed < 0) {
        this.forwardSpeed += 34 * dt;
      } else {
        const speedRatio = Math.min(1, this.forwardSpeed / maxSpeedMps);
        const accel =
          (26.5 * (1 - speedRatio * 0.62) + (this.wingProgress > 0.9 ? 6.0 : 0)) * engineHealthFactor +
          hillGradeAccel;
        this.forwardSpeed = Math.min(maxSpeedMps, this.forwardSpeed + Math.max(4.0, accel) * dt);
      }
      this.dynPitchOffset = THREE.MathUtils.lerp(this.dynPitchOffset, 0.015, 6 * dt);
    } else if (input.s) {
      if (this.forwardSpeed > 1.5) {
        this.forwardSpeed = Math.max(0, this.forwardSpeed - 28 * dt);
      } else {
        this.forwardSpeed = Math.max(-maxReverseMps, this.forwardSpeed - 14 * dt);
      }
      this.dynPitchOffset = THREE.MathUtils.lerp(this.dynPitchOffset, -0.015, 6 * dt);
    } else {
      const drag = 0.25 + 0.0045 * this.forwardSpeed * Math.abs(this.forwardSpeed);
      this.forwardSpeed += hillGradeAccel * 0.55 * dt;
      if (Math.abs(this.forwardSpeed) < 0.35 && Math.abs(hillGradeAccel) < 0.8) {
        this.forwardSpeed = 0;
      } else {
        this.forwardSpeed -= Math.sign(this.forwardSpeed) * drag * dt;
      }
      this.dynPitchOffset = THREE.MathUtils.lerp(this.dynPitchOffset, 0, 6 * dt);
    }

    // Steering with speed-sensitive response (A / D keys)
    const steerInput = (input.a ? 1 : 0) - (input.d ? 1 : 0);
    const speedAbs = Math.abs(this.forwardSpeed);
    const highSpeedAtten = 1 / (1 + speedAbs * (drifting ? 0.012 : 0.032));
    const targetSteer = steerInput * (drifting ? 0.62 : 0.48) * highSpeedAtten - wheelDmgPull * 0.15;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, 11 * dt);

    // Turning yaw rate
    const turnFactor = Math.min(1, speedAbs / 3.5);
    const moveDir = this.forwardSpeed >= 0 ? 1 : -1;
    this.yawRate = this.steerAngle * 2.55 * turnFactor * moveDir * (drifting ? 1.7 : 1);
    this.heading += this.yawRate * dt;

    // Cornering body roll offset
    const lateralG = this.yawRate * this.forwardSpeed;
    const targetBodyRoll = THREE.MathUtils.clamp(lateralG * 0.0035, -0.08, 0.08);
    this.dynRollOffset = THREE.MathUtils.lerp(this.dynRollOffset, targetBodyRoll, 9 * dt);

    // Advance horizontal position first
    const forwardX = -Math.sin(this.heading);
    const forwardZ = -Math.cos(this.heading);
    const grip = drifting ? 1.6 : 10;
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, forwardX * this.forwardSpeed, grip * dt);
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, forwardZ * this.forwardSpeed, grip * dt);

    const prevY = this.position.y;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    // Evaluate 4-wheel terrain plane at the NEW (x, z) so the car never lags into hills!
    const plane = this.sampleChassisGroundPlane(this.position.x, prevY, this.position.z, this.heading);
    this.currentSurfaceHeight = plane.centerHeight;
    this.currentSurfaceType = plane.centerType;

    // Check if we drove off a shoreline / bulkhead into the river or off a bridge/cliff
    if (plane.centerType === 'WATER') {
      if (prevY <= this.world.waterY + 0.75) {
        this.startOceanSinking();
      } else {
        this.isGrounded = false;
        this.mode = 'AIRBORNE';
        this.velocity.y = Math.max(-2.0, this.forwardSpeed * Math.sin(this.pitch));
      }
      return;
    }

    if (prevY - plane.minSafeY > 1.55) {
      this.isGrounded = false;
      this.mode = 'AIRBORNE';
      this.velocity.y = this.forwardSpeed * Math.sin(this.pitch);
      return;
    }

    // Smoothly align pitch & roll to terrain hill normal + dynamic suspension + takeoff rotation
    const speedMph = this.forwardSpeed * MPS_TO_MPH;
    const wingEfficiency =
      Math.pow(this.wingProgress, 1.5) *
      (1 - 0.45 * (this.damage.leftWing + this.damage.rightWing));
    const liftRatio = wingEfficiency * Math.pow(Math.max(0, speedMph) / 80, 2);

    const wantsTakeoff =
      this.wingProgress >= 0.88 && pitchControl > 0.1 && speedMph >= 74 && liftRatio >= 0.88;
    if (wantsTakeoff) {
      this.takeoffRotation = Math.min(0.26, this.takeoffRotation + 0.46 * dt);
    } else {
      this.takeoffRotation = Math.max(0, this.takeoffRotation - 0.85 * dt);
    }

    const targetPitch = plane.slopePitch + this.dynPitchOffset + this.takeoffRotation;
    const targetRoll = plane.slopeRoll + this.dynRollOffset;
    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, 20 * dt));
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, 18 * dt));

    // Follow hill height and HARD-CLAMP above minSafeY so zero ground penetration ever occurs!
    const yDiff = plane.minSafeY - prevY;
    if (yDiff >= 0) {
      // Climbing uphill or hopping curb: snap cleanly onto surface without launching off curb steps
      this.position.y = plane.minSafeY;
      const rawVy = yDiff / Math.max(dt, 0.008);
      this.velocity.y = yDiff > 0.08 ? Math.min(2.6, rawVy * 0.25) : rawVy;
      this.suspensionOffset = THREE.MathUtils.clamp(-yDiff * 0.25, -0.05, 0.04);
    } else {
      // Cresting a hill or going downhill: if airborne trajectory arcs well above fast-dropping slope, catch air!
      const ballisticY = prevY + this.velocity.y * dt - 0.5 * 18.0 * dt * dt;
      if (speedAbs > 30 && ballisticY > plane.minSafeY + 0.22 && this.velocity.y > 1.2) {
        this.position.y = ballisticY;
        this.velocity.y -= 18.0 * dt;
        this.isGrounded = false;
        this.mode = 'AIRBORNE';
        return;
      }
      const nextY = prevY + yDiff * Math.min(1, 24 * dt);
      this.position.y = Math.max(plane.minSafeY, nextY);
      this.velocity.y = (this.position.y - prevY) / Math.max(dt, 0.004);
      this.suspensionOffset = THREE.MathUtils.clamp(-yDiff * 0.2, -0.04, 0.05);
    }

    // Update mode indicator on ground
    if (this.wingProgress > 0.02 && this.wingProgress < 0.98) {
      this.mode = 'TRANSFORMING_TO_FLIGHT';
    } else if (this.wingProgress >= 0.98 && liftRatio >= 0.95) {
      this.mode = 'READY_FOR_TAKEOFF';
    } else {
      this.mode = 'DRIVING';
    }

    // TAKEOFF MECHANIC: liftoff once aerodynamic nose rotation reaches 0.085 rad (~5 deg) above road grade!
    if (wantsTakeoff && this.takeoffRotation >= 0.085) {
      this.takeoffRotation = 0;
      this.isGrounded = false;
      this.mode = 'AIRBORNE';
      const climbRate = Math.max(5.2, this.forwardSpeed * Math.sin(Math.max(0.14, this.pitch)) * 1.15);
      this.velocity.y = climbRate;
      this.position.y += 0.38;
      this.triggerBanner('AIRBORNE — ARROW KEYS CONTROL PITCH & BANKED FLIGHT', 'ready', 3.5);
    }
  }

  /**
   * Semi-Realistic Airborne & Aircraft Flight Physics
   */
  private updateAirborneFlightPhysics(
    dt: number,
    input: InputState,
    pitchControl: number,
    rollControl: number,
    ceilingY: number | null
  ) {
    this.mode = 'AIRBORNE';

    const wingDamagePenalty = 1 - 0.45 * (this.damage.leftWing + this.damage.rightWing);
    const wingAreaFactor = Math.pow(this.wingProgress, 1.6) * Math.max(0.15, wingDamagePenalty);
    const wingAsymmetryRoll = (this.damage.rightWing - this.damage.leftWing) * 0.45;

    const maxAirspeedMps = 118;
    if (input.space) {
      this.forwardSpeed = Math.max(18, this.forwardSpeed - 24 * dt);
    } else if (input.w) {
      const thrust = (22 + 12 * wingAreaFactor) * (1 - 0.4 * this.damage.engine);
      this.forwardSpeed = Math.min(maxAirspeedMps, this.forwardSpeed + thrust * dt);
    } else if (input.s) {
      this.forwardSpeed = Math.max(20, this.forwardSpeed - 15 * dt);
    } else {
      const pitchGravityEffect = -Math.sin(this.pitch) * 9.81 * 0.55;
      const aeroDrag = 0.0022 * this.forwardSpeed * this.forwardSpeed;
      this.forwardSpeed = THREE.MathUtils.clamp(
        this.forwardSpeed + (pitchGravityEffect - aeroDrag) * dt,
        15,
        maxAirspeedMps
      );
    }

    const controlAuthority = THREE.MathUtils.clamp(this.forwardSpeed / 32, 0.35, 1.25);

    const targetPitchRate = pitchControl * 1.35 * controlAuthority;
    this.pitchRate = THREE.MathUtils.lerp(this.pitchRate, targetPitchRate, 7.5 * dt);
    this.pitch += this.pitchRate * dt;

    const speedMph = this.forwardSpeed * MPS_TO_MPH;
    const stallThresholdMph = 58;
    const isStalling = speedMph < stallThresholdMph || this.wingProgress < 0.55;

    if (isStalling && this.pitch > -0.35) {
      this.pitch -= (0.45 * (1 - wingAreaFactor * 0.6)) * dt;
    } else if (pitchControl === 0) {
      this.pitch = THREE.MathUtils.lerp(this.pitch, 0.015, 1.35 * dt);
    }
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.05, 0.95);

    const targetRollRate = rollControl * 2.15 * controlAuthority + wingAsymmetryRoll;
    this.rollRate = THREE.MathUtils.lerp(this.rollRate, targetRollRate, 8.0 * dt);
    this.roll += this.rollRate * dt;

    if (rollControl === 0) {
      this.roll = THREE.MathUtils.lerp(this.roll, 0, 2.1 * dt);
    }
    this.roll = THREE.MathUtils.clamp(this.roll, -1.28, 1.28);

    const yawControl = (input.a ? 1 : 0) - (input.d ? 1 : 0);
    const bankTurnRate =
      Math.sin(this.roll) * 1.18 * (0.4 + 0.6 * wingAreaFactor) +
      yawControl * 1.25 * controlAuthority;
    this.yawRate = THREE.MathUtils.lerp(this.yawRate, bankTurnRate, 6 * dt);
    this.heading += this.yawRate * dt;

    const speedNormalized = Math.min(1.35, Math.max(0, this.forwardSpeed / 35.5));
    const liftAccel =
      9.81 *
      wingAreaFactor *
      (speedNormalized * speedNormalized) *
      Math.cos(this.roll * 0.75) *
      (1 + Math.sin(this.pitch) * 0.45);

    const targetVerticalSpeed =
      this.forwardSpeed * Math.sin(this.pitch) * (0.25 + 0.75 * wingAreaFactor) +
      (liftAccel - 9.81) * 1.65;

    this.velocity.y = THREE.MathUtils.lerp(this.velocity.y, targetVerticalSpeed, 3.8 * dt);

    const horizontalSpeed = this.forwardSpeed * Math.cos(this.pitch);
    const forwardX = -Math.sin(this.heading);
    const forwardZ = -Math.cos(this.heading);

    this.velocity.x = forwardX * horizontalSpeed;
    this.velocity.z = forwardZ * horizontalSpeed;

    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;

    if (ceilingY !== null && this.position.y + 1.2 > ceilingY) {
      this.position.y = ceilingY - 1.2;
      this.velocity.y = -Math.abs(this.velocity.y) * 0.4;
      this.applyCrashDamage(25, 'TOP', 'ROOF / TUNNEL CEILING IMPACT');
    }

    // Re-evaluate exact surface height at the NEW airborne position so steep hillsides never clip for 1 frame!
    const postPlane = this.sampleChassisGroundPlane(
      this.position.x,
      Math.max(this.position.y, this.currentSurfaceHeight + 0.5),
      this.position.z,
      this.heading
    );
    this.currentSurfaceHeight = postPlane.centerHeight;

    if (postPlane.centerType === 'WATER' && this.position.y <= this.world.waterY + 0.48) {
      this.currentSurfaceType = 'WATER';
      this.startOceanSinking();
      return;
    }

    if (this.position.y <= postPlane.minSafeY + 0.06) {
      this.currentSurfaceType = postPlane.centerType;
      this.handleTouchdown(postPlane);
    }
  }

  /**
   * Evaluates landing safety vs crash severity on touchdown
   */
  private handleTouchdown(plane: {
    centerHeight: number;
    centerType: TelemetryData['surfaceType'];
    slopePitch: number;
    slopeRoll: number;
    minSafeY: number;
  }) {
    if (plane.centerType === 'WATER') {
      this.startOceanSinking();
      return;
    }

    this.position.y = plane.minSafeY;
    const descentSpeed = -this.velocity.y;
    const relPitchDeg = THREE.MathUtils.radToDeg(this.pitch - plane.slopePitch);
    const relRollDeg = Math.abs(THREE.MathUtils.radToDeg(this.roll - plane.slopeRoll));
    const speedMph = this.forwardSpeed * MPS_TO_MPH;

    const isSteepNoseDive = relPitchDeg < -25;
    const isSevereBank = relRollDeg > 34;
    const isExcessiveDescent = descentSpeed > 14.0;
    const isOverspeedLanding = speedMph > 190 && descentSpeed > 8.0;

    if (isSteepNoseDive || isSevereBank || isExcessiveDescent || isOverspeedLanding) {
      const impactSeverity =
        Math.max(0, descentSpeed - 7) * 4.2 +
        (isSteepNoseDive ? 35 : 0) +
        (isSevereBank ? 28 : 0) +
        (isOverspeedLanding ? 25 : 0);

      this.applyCrashDamage(
        impactSeverity,
        isSteepNoseDive ? 'FRONT' : 'BOTTOM',
        'HARD LANDING IMPACT — STRUCTURAL DAMAGE'
      );
      if (this.mode === 'EXPLODED') return;
    } else {
      if (plane.centerType === 'ROOFTOP') {
        this.triggerBanner('ROOFTOP TOUCHDOWN — HOLD [SPACE] TO BRAKE!', 'ready', 3.5);
      } else if (plane.centerType === 'RUNWAY') {
        this.triggerBanner('RUNWAY TOUCHDOWN — PRESS [F] TO STOW WINGS', 'ready', 3.2);
      } else {
        this.triggerBanner('TOUCHDOWN — TRANSITIONING TO GROUND DRIVE', 'ready', 2.5);
      }
      this.cameraShake = Math.min(0.45, Math.max(0.1, descentSpeed * 0.04));
    }

    this.isGrounded = true;
    this.mode = 'DRIVING';
    this.velocity.y = 0;
    this.suspensionOffset = -0.07;
    this.pitch = plane.slopePitch + THREE.MathUtils.clamp((this.pitch - plane.slopePitch) * 0.25, -0.05, 0.05);
    this.roll = plane.slopeRoll + THREE.MathUtils.clamp((this.roll - plane.slopeRoll) * 0.25, -0.05, 0.05);
  }

  /**
   * Begins the Ocean Crash -> Water Splash -> Submersion Sinking -> Auto-Respawn sequence
   */
  private startOceanSinking() {
    if (this.isSinking || this.mode === 'EXPLODED') return;

    this.isSinking = true;
    this.sinkTimer = 0;
    this.sinkBubbleTimer = 0;
    this.isGrounded = false;
    this.mode = 'CRASHED';
    this.currentSurfaceType = 'WATER';
    const waterY = this.world.waterY;
    this.position.y = Math.min(this.position.y, waterY + 0.06);
    this.cameraShake = 0.85;

    this.spawnWaterSplash(this.position, 48, 1.0);
    this.spawnShockwaveRing(
      new THREE.Vector3(this.position.x, waterY + 0.02, this.position.z),
      0xdbeafe,
      6.5,
      1.25
    );
    this.triggerBanner('CRASHED INTO OCEAN — SINKING... AUTO-RESPAWNING', 'danger', 3.5);
  }

  private updateSinkingState(dt: number) {
    this.sinkTimer += dt;
    const waterY = this.world.waterY;
    const sinkFloorY = waterY - 22;
    this.currentSurfaceType = 'WATER';
    this.currentSurfaceHeight = waterY - 0.4;

    // Hydrodynamic water drag slows forward momentum while car pitches nose-down and sinks
    const drag = Math.exp(-3.4 * dt);
    this.forwardSpeed *= drag;
    this.velocity.x *= drag;
    this.velocity.z *= drag;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    const sinkSpeed = 1.65 + this.sinkTimer * 0.72;
    this.velocity.y = this.position.y > sinkFloorY ? -sinkSpeed : 0;
    this.position.y = Math.max(sinkFloorY, this.position.y - sinkSpeed * dt);

    this.pitch = THREE.MathUtils.lerp(this.pitch, -0.44, 2.1 * dt);
    this.roll = THREE.MathUtils.lerp(this.roll, 0.24, 1.7 * dt);

    // Emit rising bubbles & surface foam ripples while sinking
    this.sinkBubbleTimer += dt;
    if (this.sinkBubbleTimer >= 0.065) {
      this.sinkBubbleTimer = 0;
      for (let i = 0; i < 3; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i === 0 ? 0xf0f9ff : 0x7dd3fc,
          transparent: true,
          opacity: 0.78,
        });
        const m = new THREE.Mesh(this.splashGeo, mat);
         m.position.set(
           this.position.x + (Math.random() - 0.5) * 2.1,
           this.position.y + 0.5 + Math.random() * 0.7,
           this.position.z + (Math.random() - 0.5) * 2.4
         );
        this.scene.add(m);
        this.particles.push({
          mesh: m,
          velocity: new THREE.Vector3(
            (Math.random() - 0.5) * 1.4,
            1.6 + Math.random() * 1.8,
            (Math.random() - 0.5) * 1.4
          ),
          life: 0,
          maxLife: 0.55 + Math.random() * 0.35,
          scaleRate: 1.5,
          type: 'smoke',
        });
      }
    }

    if (!this.underwater && this.position.y < waterY - 2.5) {
      this.scene.background = new THREE.Color(0x062d43);
      this.scene.fog = new THREE.FogExp2(0x0b4156, 0.035);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(32, 32),
        new THREE.MeshStandardMaterial({ color: 0x183d45, roughness: 1, metalness: 0 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(this.position.x, sinkFloorY, this.position.z);
      this.scene.add(floor);
      this.sinkFloor = floor;
      this.underwater = true;
    }

    if (this.sinkTimer >= 6.6) {
      this.resetToSpawn('VEHICLE RECOVERED FROM OCEAN — SYSTEMS RESTORED');
    }
  }

  /**
   * Resolves 3D collisions against buildings and bridge piers
   */
  private resolveBuildingCollisions() {
    const bodyRadius = 1.15;
    const wingSpanRadius = this.wingProgress > 0.35 ? 1.15 + this.wingProgress * 3.6 : bodyRadius;

    const carYBottom = this.position.y + 0.15;
    const carYTop = this.position.y + 1.15;

    const p = { x: this.position.x, z: this.position.z };
    const out = { nx: 0, nz: 0 };
    if (!this.world.resolveVehicle(p, wingSpanRadius, carYBottom, carYTop, out)) return;

    this.position.x = p.x;
    this.position.z = p.z;
    const nx = out.nx;
    const nz = out.nz;

    if (this.wingProgress > 0.45 && Math.abs(this.forwardSpeed) * MPS_TO_MPH > 18) {
      const speedMph = Math.abs(this.forwardSpeed) * MPS_TO_MPH;
      this.applyCrashDamage(
        Math.min(55, speedMph * 0.45),
        nx > 0 ? 'LEFT_WING' : 'RIGHT_WING',
        'WINGTIP BUILDING STRIKE — AERO SURFACE DAMAGED'
      );
      if (this.mode === 'EXPLODED') return;
      this.forwardSpeed *= 0.65;
      this.yawRate += (nx > 0 ? -1 : 1) * 2.5;
    }

    const vn = this.velocity.x * nx + this.velocity.z * nz;
    const impactMph =
      Math.abs(vn) * MPS_TO_MPH +
      (this.isGrounded ? 0 : Math.abs(this.forwardSpeed) * MPS_TO_MPH * 0.5);

    if (impactMph > 12) {
      const impactZone = Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 'LEFT' : 'RIGHT') : 'FRONT';
      this.applyCrashDamage(impactMph * 0.65, impactZone, 'BUILDING COLLISION IMPACT');
      if (this.mode === 'EXPLODED') return;
    }

    this.forwardSpeed *= -0.25;
    this.velocity.x = nx * Math.min(4.5, 1.2 + impactMph * 0.055);
    this.velocity.z = nz * Math.min(4.5, 1.2 + impactMph * 0.055);
    this.yawRate += (nx * Math.cos(this.heading) - nz * Math.sin(this.heading)) * Math.min(1.3, impactMph * 0.014);

    if (!this.isGrounded) {
      this.forwardSpeed = Math.max(10, Math.abs(this.forwardSpeed));
      this.velocity.y = Math.min(this.velocity.y, -4.0);
      this.pitch = -0.25;
    }
  }

  /**
   * Resolves 3D collisions against roadside/bridge concrete barriers, streetlights,
   * traffic signals, trees, bus stop shelters, signs, hydrants, bollards, benches, racks, etc.
   */
  private resolvePropAndBarrierCollisions() {
    this.world.queryObstaclesNear(this.position.x, this.position.z, this.tmpProps, this.tmpBarriers);

    const carR = 1.06;
    const carY0 = this.position.y + 0.05;
    const carY1 = this.position.y + 1.18;
    const fwdX = -Math.sin(this.heading);
    const fwdZ = -Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    // 1. Highway & Bridge Concrete Barriers
    for (let i = 0; i < this.tmpBarriers.length; i++) {
      const { arr, idx } = this.tmpBarriers[i];
      const ax = arr[idx], az = arr[idx + 1], ay = arr[idx + 2], ayt = arr[idx + 3];
      const bx = arr[idx + 4], bz = arr[idx + 5], by = arr[idx + 6], byt = arr[idx + 7];
      const nxw = arr[idx + 8], nzw = arr[idx + 9];

      const sx = bx - ax, sz = bz - az;
      const segLenSq = sx * sx + sz * sz;
      if (segLenSq < 1e-4) continue;
      let t = ((this.position.x - ax) * sx + (this.position.z - az) * sz) / segLenSq;
      t = Math.max(0, Math.min(1, t));

      const barDeckY = ay + (by - ay) * t;
      const barTopY = ayt + (byt - ayt) * t;
      if (carY1 < barDeckY - 0.35 || carY0 > barTopY + 0.06) continue;

      const qx = ax + sx * t;
      const qz = az + sz * t;
      const dx = this.position.x - qx;
      const dz = this.position.z - qz;
      const dist = Math.hypot(dx, dz);
      if (dist >= carR) continue;

      // Push car toward road side of barrier
      let cnx = dist > 0.02 ? dx / dist : nxw;
      let cnz = dist > 0.02 ? dz / dist : nzw;
      if (cnx * nxw + cnz * nzw < -0.15) {
        cnx = nxw;
        cnz = nzw;
      }

      const pen = carR - dist + 0.02;
      this.position.x += cnx * pen;
      this.position.z += cnz * pen;

      const vn = -(this.velocity.x * cnx + this.velocity.z * cnz);
      const normalMph = Math.max(0, vn) * MPS_TO_MPH;

      if (vn > 0) {
        this.velocity.x += cnx * vn * 1.12;
        this.velocity.z += cnz * vn * 1.12;
      }
      this.velocity.x *= 0.88;
      this.velocity.z *= 0.88;
      this.forwardSpeed = this.velocity.x * fwdX + this.velocity.z * fwdZ;

      this.spawnImpactSparksAt(new THREE.Vector3(qx, barDeckY + 0.55, qz), 5);
      this.cameraShake = Math.max(this.cameraShake, Math.min(0.45, 0.08 + normalMph * 0.01));

      if (normalMph > 12 && this.barrierHitCooldown <= 0) {
        this.barrierHitCooldown = 0.28;
        const sideDot = cnx * rightX + cnz * rightZ;
        const zone = Math.abs(sideDot) > 0.55 ? (sideDot > 0 ? 'LEFT' : 'RIGHT') : 'FRONT';
        this.applyCrashDamage(normalMph * 0.48, zone, 'CONCRETE BARRIER IMPACT');
        if (this.mode === 'EXPLODED') return;
      }
    }

    // 2. Streetlights, Traffic Signals, Trees, Bus Stop Shelters, Signs, Hydrants, Bollards, Benches, Racks, Meters, Baskets
    for (let i = 0; i < this.tmpProps.length; i++) {
      const p = this.tmpProps[i];
      if (p.broken) continue;
      if (carY1 < p.y - 0.25 || carY0 > p.y + p.height) continue;

      let qx = p.x;
      let qz = p.z;
      let hitRadius = carR + p.radius;

      // Oriented box collision for Bus Stop Shelters, Benches, and Bike Racks
      if (p.hx !== undefined && p.hz !== undefined) {
        const c = Math.cos(p.rot);
        const s = Math.sin(p.rot);
        const relX = this.position.x - p.x;
        const relZ = this.position.z - p.z;
        const lx = relX * c - relZ * s;
        const lz = relX * s + relZ * c;
        const clx = Math.max(-p.hx, Math.min(p.hx, lx));
        const clz = Math.max(-p.hz, Math.min(p.hz, lz));
        qx = p.x + clx * c + clz * s;
        qz = p.z - clx * s + clz * c;
        hitRadius = carR;
      }

      const dx = this.position.x - qx;
      const dz = this.position.z - qz;
      const dist = Math.hypot(dx, dz);
      if (dist >= hitRadius) continue;

      const cnx = dist > 0.001 ? dx / dist : -fwdX;
      const cnz = dist > 0.001 ? dz / dist : -fwdZ;
      const speedMph = Math.abs(this.forwardSpeed) * MPS_TO_MPH;

      const isImmovable = p.kind === 'tree' || p.kind === 'bollard' || p.kind === 'signal';
      const breakThresholdMph =
        p.kind === 'busstop' ? 17 :
        p.kind === 'lamp' ? 15 :
        p.kind === 'hydrant' || p.kind === 'bench' || p.kind === 'rack' ? 11 : 7;

      if (isImmovable || speedMph < breakThresholdMph) {
        // Solid stop / deflection against tree, bollard, signal pole, or low-speed bump
        const pen = hitRadius - dist + 0.03;
        this.position.x += cnx * pen;
        this.position.z += cnz * pen;

        const vn = -(this.velocity.x * cnx + this.velocity.z * cnz);
        const impactMph = Math.max(vn * MPS_TO_MPH, speedMph * 0.7);

        this.forwardSpeed *= -0.22;
        this.velocity.x = cnx * 3.6;
        this.velocity.z = cnz * 3.6;
        this.spawnImpactSparksAt(new THREE.Vector3(qx, p.y + 0.65, qz), 10);
        this.cameraShake = Math.max(this.cameraShake, Math.min(0.75, 0.16 + impactMph * 0.012));

        if (impactMph > 10 && this.propHitCooldown <= 0) {
          this.propHitCooldown = 0.25;
          const label =
            p.kind === 'tree' ? 'TREE TRUNK COLLISION' :
            p.kind === 'signal' ? 'TRAFFIC SIGNAL POLE IMPACT' :
            p.kind === 'bollard' ? 'STEEL BOLLARD IMPACT' :
            p.kind === 'busstop' ? 'BUS STOP SHELTER IMPACT' :
            p.kind === 'lamp' ? 'STREETLIGHT POLE IMPACT' : 'STREET OBSTACLE IMPACT';
          this.applyCrashDamage(impactMph * 0.58, 'FRONT', label);
          if (this.mode === 'EXPLODED') return;
        }
      } else {
        // Smash through breakable streetlight, bus shelter, sign, hydrant, bench, rack, meter, basket!
        this.world.breakProp(p);
        this.spawnKnockedPropDebris(p, fwdX, fwdZ);
        this.spawnImpactSparksAt(new THREE.Vector3(p.x, p.y + 0.7, p.z), p.kind === 'busstop' ? 22 : 12);

        const speedRetention =
          p.kind === 'busstop' ? 0.66 :
          p.kind === 'lamp' ? 0.78 :
          p.kind === 'hydrant' || p.kind === 'bench' || p.kind === 'rack' ? 0.87 : 0.94;
        this.forwardSpeed *= speedRetention;
        this.velocity.multiplyScalar(speedRetention);

        const sev =
          p.kind === 'busstop' ? 18 + speedMph * 0.22 :
          p.kind === 'lamp' ? 12 + speedMph * 0.16 :
          p.kind === 'hydrant' ? 9 + speedMph * 0.12 :
          p.kind === 'bench' || p.kind === 'rack' ? 7 + speedMph * 0.1 :
          4 + speedMph * 0.06;

        const label =
          p.kind === 'lamp' ? 'STREETLIGHT KNOCKED DOWN' :
          p.kind === 'busstop' ? 'BUS STOP SHELTER SMASHED' :
          p.kind === 'sign' ? 'STREET SIGN SHEARED' :
          p.kind === 'hydrant' ? 'FIRE HYDRANT SHEARED' :
          p.kind === 'bench' ? 'SIDEWALK BENCH SMASHED' :
          p.kind === 'rack' ? 'BIKE RACK SMASHED' :
          p.kind === 'meter' ? 'PARKING METER SHEARED' : 'STREET FIXTURE SMASHED';

        this.applyCrashDamage(sev, 'FRONT', label);
        if (this.mode === 'EXPLODED') return;
      }
    }
  }

  /**
   * Spawns authentic 3D flying prop wreckage (and pressurized hydrant geyser!) when a prop is smashed
   */
  private spawnKnockedPropDebris(p: PropCollider, fwdX: number, fwdZ: number) {
    const launchSpeed = Math.max(9, Math.abs(this.forwardSpeed) * 0.85);
    const launchPart = (
      mesh: THREE.Object3D,
      ox: number,
      oy: number,
      oz: number,
      spread = 5.5,
      upBoost = 5.5
    ) => {
      mesh.position.set(p.x + ox, p.y + oy, p.z + oz);
      this.scene.add(mesh);
      this.debrisList.push({
        mesh,
        velocity: new THREE.Vector3(
          fwdX * launchSpeed + (Math.random() - 0.5) * spread,
          upBoost + Math.random() * 4.5,
          fwdZ * launchSpeed + (Math.random() - 0.5) * spread
        ),
        angularVelocity: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9
        ),
        life: 8.5,
      });
    };

    if (p.kind === 'lamp') {
      const grp = new THREE.Group();
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e2422, metalness: 0.7, roughness: 0.4 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 7.6, 7), poleMat);
      pole.position.y = 3.8;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.22), poleMat);
      arm.position.set(0.62, 7.5, 0);
      grp.add(pole, arm);
      grp.rotation.y = p.rot;
      launchPart(grp, 0, 0.2, 0, 4.0, 4.8);
    } else if (p.kind === 'busstop') {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2e35, metalness: 0.7, roughness: 0.35 });
      const glassMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.65 });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 1.65), frameMat);
      launchPart(roof, 0, 2.3, 0, 7.0, 6.2);
      for (let k = 0; k < 5; k++) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.05), glassMat);
        launchPart(pane, (Math.random() - 0.5) * 1.8, 1.1, (Math.random() - 0.5) * 1.2, 10.0, 6.8);
      }
    } else if (p.kind === 'sign') {
      const grp = new THREE.Group();
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 2.9, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.75 })
      );
      post.position.y = 1.45;
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.24, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 })
      );
      plate.position.y = 2.65;
      grp.add(post, plate);
      launchPart(grp, 0, 0.15, 0, 6.0, 6.5);
    } else if (p.kind === 'hydrant') {
      const hyd = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 0.72, 8),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.4 })
      );
      launchPart(hyd, 0, 0.35, 0, 6.5, 7.0);
      // Pressurized NYC fire-hydrant water geyser!
      this.spawnWaterSplash(new THREE.Vector3(p.x, p.y + 0.15, p.z), 36, 1.35);
    } else {
      const col =
        p.kind === 'bench' ? 0x6b4226 :
        p.kind === 'basket' ? 0x1f472a : 0x525866;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(p.hx ? p.hx * 1.5 : 0.45, 0.55, p.hz ? p.hz * 1.5 : 0.45),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 })
      );
      launchPart(box, 0, 0.35, 0, 7.0, 5.8);
    }
  }

  /**
   * Severity-based Crash, Deformation, Detached Parts, Sparks & Catastrophic Explosion System
   */
  private applyCrashDamage(
    severity: number,
    location: 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT' | 'LEFT_WING' | 'RIGHT_WING' | 'BOTTOM' | 'TOP',
    bannerText: string
  ) {
    if (this.mode === 'EXPLODED' || this.isSinking) return;

    this.car.crumple.impact(location, severity);

    const dmgPoints = Math.min(100, Math.max(3, severity * 0.85));
    this.health = Math.max(0, this.health - dmgPoints);
    this.cameraShake = Math.min(1.2, Math.max(this.cameraShake, 0.22 + severity * 0.015));

    this.spawnImpactSparks(Math.min(35, Math.floor(8 + severity * 0.35)));

    const normSev = Math.min(1.2, severity / 65);

    if (location === 'FRONT' || location === 'BOTTOM') {
      const prev = this.damage.frontBumper;
      this.damage.frontBumper = Math.min(1.2, this.damage.frontBumper + normSev * 0.85);
      if (prev < 1 && this.damage.frontBumper >= 1) {
        this.spawnDetachedPart(new THREE.Vector3(2.0, 0.24, 0.5), 0x111418);
      }
      this.damage.windshield = Math.min(1, this.damage.windshield + normSev * 0.6);
      this.damage.wheelFL = Math.min(0.95, this.damage.wheelFL + normSev * 0.45);
      this.damage.wheelFR = Math.min(0.95, this.damage.wheelFR + normSev * 0.45);
      this.damage.engine = Math.min(0.9, this.damage.engine + normSev * 0.35);
    } else if (location === 'LEFT' || location === 'LEFT_WING') {
      const prevDoor = this.damage.leftDoor;
      this.damage.leftDoor = Math.min(1.2, this.damage.leftDoor + normSev * 0.9);
      if (prevDoor < 1 && this.damage.leftDoor >= 1) {
        this.spawnDetachedPart(new THREE.Vector3(0.18, 0.45, 1.35), 0x0c0e12);
      }
      if (this.wingProgress > 0.2 || location === 'LEFT_WING') {
        const prevWing = this.damage.leftWing;
        this.damage.leftWing = Math.min(1.2, this.damage.leftWing + normSev * 0.95);
        if (prevWing < 1 && this.damage.leftWing >= 1) {
          this.spawnDetachedPart(new THREE.Vector3(2.2, 0.08, 1.1), 0x181c22);
        }
      }
      this.damage.wheelFL = Math.min(1.1, this.damage.wheelFL + normSev * 0.5);
    } else if (location === 'RIGHT' || location === 'RIGHT_WING') {
      const prevDoor = this.damage.rightDoor;
      this.damage.rightDoor = Math.min(1.2, this.damage.rightDoor + normSev * 0.9);
      if (prevDoor < 1 && this.damage.rightDoor >= 1) {
        this.spawnDetachedPart(new THREE.Vector3(0.18, 0.45, 1.35), 0x0c0e12);
      }
      if (this.wingProgress > 0.2 || location === 'RIGHT_WING') {
        const prevWing = this.damage.rightWing;
        this.damage.rightWing = Math.min(1.2, this.damage.rightWing + normSev * 0.95);
        if (prevWing < 1 && this.damage.rightWing >= 1) {
          this.spawnDetachedPart(new THREE.Vector3(2.2, 0.08, 1.1), 0x181c22);
        }
      }
      this.damage.wheelFR = Math.min(1.1, this.damage.wheelFR + normSev * 0.5);
    } else {
      this.damage.rearDiffuser = Math.min(1.2, this.damage.rearDiffuser + normSev * 0.8);
      this.damage.windshield = Math.min(1, this.damage.windshield + normSev * 0.7);
    }

    this.car.applyDamageVisuals(this.damage);

    // Catastrophic damage -> Complete Vehicle Disassembly Explosion & Fire!
    if (this.health <= 0 || severity >= 90) {
      this.health = 0;
      this.triggerExplosion();
    } else {
      this.triggerBanner(
        severity > 40 ? `${bannerText} — PRESS [Q] TO REPAIR` : bannerText,
        severity > 40 ? 'danger' : 'warning',
        3.2
      );
    }
  }

  /**
   * Catastrophic Vehicle Explosion:
   * Blows EVERY assembly off the car (all 4 wheels, both doors, hood, roof, glass shards,
   * front bumper, rear diffuser, spoiler, fenders, V12 cover, both flight wings & stabilizers),
   * ignites a multi-stage fireball + shockwave + dynamic fire light, and auto-respawns!
   */
  public triggerExplosion() {
    if (this.mode === 'EXPLODED') return;

    this.mode = 'EXPLODED';
    this.explosionTimer = 0;
    this.isGrounded = false;
    this.forwardSpeed = 0;
    this.velocity.set((Math.random() - 0.5) * 4.5, 8.8, (Math.random() - 0.5) * 4.5);
    this.explosionCoreAngVel.set(
      (Math.random() - 0.5) * 3.4,
      (Math.random() - 0.5) * 2.8,
      (Math.random() - 0.5) * 4.2
    );
    this.cameraShake = 2.2;

    // Max out all component damage & swap live car to bare scorched skeletal core
    this.damage = {
      frontBumper: 1.2,
      rearDiffuser: 1.2,
      leftDoor: 1.2,
      rightDoor: 1.2,
      windshield: 1.0,
      leftWing: 1.2,
      rightWing: 1.2,
      wheelFL: 1.2,
      wheelFR: 1.2,
      wheelRL: 1.2,
      wheelRR: 1.2,
      engine: 1.0,
    };
    this.car.applyDamageVisuals(this.damage);
    this.car.setExplodedState(true);

    // Launch all 20 distinct vehicle assemblies radially outward in world space!
    const fwdX = -Math.sin(this.heading);
    const fwdZ = -Math.cos(this.heading);
    const rgtX = Math.cos(this.heading);
    const rgtZ = -Math.sin(this.heading);

    const obsidianMat = new THREE.MeshStandardMaterial({ color: 0x0d1016, roughness: 0.25, metalness: 0.82 });
    const carbonMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.4, metalness: 0.6 });
    const alloyMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.28, metalness: 0.88 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.88, metalness: 0.1 });
    const glassShardMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.78 });

    const blastLocalPart = (
      mesh: THREE.Object3D,
      lx: number,
      ly: number,
      lz: number,
      outSpeed: number,
      upSpeed: number,
      trailingFire = false
    ) => {
      const wx = this.position.x + rgtX * lx - fwdX * lz;
      const wy = this.position.y + ly;
      const wz = this.position.z + rgtZ * lx - fwdZ * lz;
      mesh.position.set(wx, wy, wz);
      mesh.rotation.set(this.pitch, this.heading, this.roll, 'YXZ');
      mesh.castShadow = true;
      this.scene.add(mesh);

      let dirX = rgtX * lx - fwdX * lz + (Math.random() - 0.5) * 0.65;
      let dirZ = rgtZ * lx - fwdZ * lz + (Math.random() - 0.5) * 0.65;
      const dLen = Math.hypot(dirX, dirZ) || 1;
      dirX /= dLen;
      dirZ /= dLen;

      this.debrisList.push({
        mesh,
        velocity: new THREE.Vector3(
          dirX * outSpeed + (Math.random() - 0.5) * 5,
          upSpeed + Math.random() * 6.5,
          dirZ * outSpeed + (Math.random() - 0.5) * 5
        ),
        angularVelocity: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        life: 10.0,
        trailingFire,
      });
    };

    // 1) All 4 Spinning Wheels + Alloy Rims flying off!
    const wheelOffsets: Array<[number, number, number, number]> = [
      [-0.96, 0.38, -1.42, 0.35],
      [0.96, 0.38, -1.42, 0.35],
      [-0.99, 0.40, 1.36, 0.38],
      [0.99, 0.40, 1.36, 0.38],
    ];
    for (const [wx, wy, wz, rad] of wheelOffsets) {
      const wGrp = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.32, 16), tireMat);
      tire.rotation.z = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.66, rad * 0.66, 0.34, 10), alloyMat);
      rim.rotation.z = Math.PI / 2;
      wGrp.add(tire, rim);
      blastLocalPart(wGrp, wx, wy, wz, 16 + Math.random() * 7, 8.5, Math.random() < 0.5);
    }

    // 2) Front Hood, Sculpted Front Bumper, Rear Diffuser & Active Carbon Spoiler
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 1.42), obsidianMat), 0, 0.72, -1.35, 14, 13.5, true);
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.28, 0.58), carbonMat), 0, 0.45, -2.15, 18, 9.5, false);
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.30, 0.52), carbonMat), 0, 0.42, 2.15, 17, 9.0, true);
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.38), carbonMat), 0, 0.96, 2.02, 13, 15.0, false);

    // 3) Left & Right Scissor Doors
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 1.42), obsidianMat), -1.02, 0.62, -0.15, 17, 10.5, true);
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 1.42), obsidianMat), 1.02, 0.62, -0.15, 17, 10.5, false);

    // 4) Roof Canopy, Louvered V12 Engine Deck & 4 Quarter Fenders
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.10, 1.15), obsidianMat), 0, 1.14, 0.18, 9, 16.5, false);
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.14, 1.38), carbonMat), 0, 0.88, 1.32, 12, 14.5, true);
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 1.48), obsidianMat), -0.92, 0.65, -1.3, 14, 10.0, false);
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 1.48), obsidianMat), 0.92, 0.65, -1.3, 14, 10.0, false);
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 1.65), obsidianMat), -0.95, 0.70, 1.18, 15, 11.0, true);
    blastLocalPart(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 1.65), obsidianMat), 0.95, 0.70, 1.18, 15, 11.0, false);

    // 5) Left & Right Swept Aero Flight Wings + Titanium Spars + Tail Stabilizers
    for (const side of [-1, 1]) {
      const wingGrp = new THREE.Group();
      const mainFoil = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.08, 1.05), carbonMat);
      const spar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.10, 0.18), alloyMat);
      spar.position.x = -side * 0.8;
      wingGrp.add(mainFoil, spar);
      blastLocalPart(wingGrp, side * 1.65, 0.68, 0.25, 19, 12.5, true);

      const tailStab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 0.44), carbonMat);
      blastLocalPart(tailStab, side * 0.85, 0.78, 1.95, 16, 11.5, false);
    }

    // 6) Shattered Canopy Windshield Shards
    for (let s = 0; s < 6; s++) {
      const shard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.42), glassShardMat);
      blastLocalPart(shard, (Math.random() - 0.5) * 1.1, 1.02, -0.45 + (Math.random() - 0.5) * 0.5, 15, 14.0, false);
    }

    // Dynamic fiery orange PointLight illuminating nearby Manhattan buildings & street!
    if (!this.explosionLight.parent) this.scene.add(this.explosionLight);
    this.explosionLight.position.set(this.position.x, this.position.y + 2.4, this.position.z);

    // Massive Multi-Stage Fireball + Dual Expanding Shockwaves + Golden Ember Shower!
    this.spawnExplosionFireball();
    this.spawnShockwaveRing(
      new THREE.Vector3(this.position.x, this.position.y + 0.15, this.position.z),
      0xffb703,
      14.5,
      0.65
    );
    this.spawnShockwaveRing(
      new THREE.Vector3(this.position.x, this.position.y + 0.22, this.position.z),
      0xff4500,
      21.0,
      0.95
    );
    this.spawnImpactSparks(65);

    this.triggerBanner(
      'CATASTROPHIC VEHICLE EXPLOSION — AUTO-RESPAWNING (OR PRESS [R])',
      'danger',
      5.5
    );
  }

  private updateExplodedState(dt: number) {
    this.explosionTimer += dt;

    const surf = this.evaluateSurfaceBeneath(this.position.x, this.position.y + 1.0, this.position.z);
    this.currentSurfaceHeight = surf.height;
    this.currentSurfaceType = surf.type;

    // Charred skeletal frame arcs upward, tumbles, and bounces to a burning stop on the street
    this.velocity.y -= 18.5 * dt;
    this.position.addScaledVector(this.velocity, dt);
    this.pitch += this.explosionCoreAngVel.x * dt;
    this.heading += this.explosionCoreAngVel.y * dt;
    this.roll += this.explosionCoreAngVel.z * dt;

    const floorY = surf.height + 0.05;
    if (this.position.y <= floorY) {
      this.position.y = floorY;
      if (Math.abs(this.velocity.y) > 2.2) {
        this.velocity.y = Math.abs(this.velocity.y) * 0.34;
        this.velocity.x *= 0.65;
        this.velocity.z *= 0.65;
        this.explosionCoreAngVel.multiplyScalar(0.55);
        this.spawnImpactSparks(14);
      } else {
        this.velocity.set(0, 0, 0);
        this.explosionCoreAngVel.multiplyScalar(Math.exp(-6 * dt));
        this.pitch = THREE.MathUtils.lerp(this.pitch, 0, 4 * dt);
        this.roll = THREE.MathUtils.lerp(this.roll, 0.08, 4 * dt);
      }
    }

    // Flicker dynamic fire light
    if (this.explosionLight) {
      this.explosionLight.position.set(this.position.x, this.position.y + 2.2, this.position.z);
      const decay = Math.max(0.28, 1 - this.explosionTimer * 0.16);
      this.explosionLight.intensity = (16 + Math.sin(this.explosionTimer * 37) * 5 + Math.random() * 6) * decay;
    }

    // Intense continuous roaring flames & black smoke rising from the skeletal wreckage
    this.smokeTimer += dt;
    if (this.smokeTimer >= 0.028) {
      this.smokeTimer = 0;
      this.spawnWreckRoaringFire();
    }

    // Automatically respawn after 5.2 seconds of cinematic explosion & fire
    if (this.explosionTimer >= 5.2) {
      this.resetToSpawn('VEHICLE REBUILT & RESTORED AT SPAWN');
    }
  }

  private spawnDetachedPart(size: THREE.Vector3, colorHex: number) {
    const geo = new THREE.BoxGeometry(size.x, size.y, size.z);
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.7 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(this.position).add(new THREE.Vector3(0, 0.8, 0));
    mesh.castShadow = true;
    this.scene.add(mesh);

    this.debrisList.push({
      mesh,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 18,
        6 + Math.random() * 10,
        (Math.random() - 0.5) * 18
      ),
      angularVelocity: new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10
      ),
      life: 12.0,
    });
  }

  private spawnImpactSparks(count: number) {
    this.spawnImpactSparksAt(
      new THREE.Vector3(this.position.x, this.position.y + 0.6, this.position.z),
      count
    );
  }

  private spawnImpactSparksAt(origin: THREE.Vector3, count: number) {
    for (let i = 0; i < count; i++) {
      const sparkMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfff3b0 : 0xff9e00,
        transparent: true,
        opacity: 1.0,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, sparkMat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 1.4,
        origin.y + (Math.random() - 0.5) * 0.5,
        origin.z + (Math.random() - 0.5) * 1.4
      );
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 24,
          3.5 + Math.random() * 12,
          (Math.random() - 0.5) * 24
        ),
        life: 0,
        maxLife: 0.35 + Math.random() * 0.4,
        scaleRate: -1.1,
        type: 'spark',
      });
    }
  }

  private spawnWaterSplash(origin: THREE.Vector3, count: number, heightScale: number) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const outSpd = (2.2 + Math.random() * 6.5) * (heightScale > 1.1 ? 0.55 : 1.0);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf8fafc : 0xbae6fd,
        transparent: true,
        opacity: 0.88,
      });
      const mesh = new THREE.Mesh(this.splashGeo, mat);
      mesh.position.set(
        origin.x + Math.cos(ang) * 0.6,
        origin.y + 0.15,
        origin.z + Math.sin(ang) * 0.6
      );
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(ang) * outSpd,
          (5.2 + Math.random() * 7.2) * heightScale,
          Math.sin(ang) * outSpd
        ),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        scaleRate: 1.8,
        type: 'splash',
      });
    }
  }

  private spawnShockwaveRing(origin: THREE.Vector3, colorHex: number, expandRate: number, maxLife: number) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.position.copy(origin);
    mesh.rotation.x = -Math.PI / 2;
    this.scene.add(mesh);

    this.particles.push({
      mesh,
      velocity: new THREE.Vector3(0, 0, 0),
      life: 0,
      maxLife,
      scaleRate: expandRate,
      type: 'shockwave',
    });
  }

  private spawnSmokeAndFire(withFire: boolean) {
    const isFire = withFire && Math.random() > 0.4;
    const mat = new THREE.MeshBasicMaterial({
      color: isFire ? (Math.random() > 0.5 ? 0xff5500 : 0xffb703) : 0x26292e,
      transparent: true,
      opacity: isFire ? 0.88 : 0.55,
    });
    const mesh = new THREE.Mesh(isFire ? this.fireSphereGeo : this.smokeSphereGeo, mat);
    mesh.scale.setScalar(isFire ? 0.55 : 0.65);
    mesh.position.copy(this.position).add(
      new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.85, 0.6 + (Math.random() - 0.5) * 0.9)
    );
    this.scene.add(mesh);

    this.particles.push({
      mesh,
      velocity: new THREE.Vector3((Math.random() - 0.5) * 2.5, 3.2 + Math.random() * 2.8, (Math.random() - 0.5) * 2.5),
      life: 0,
      maxLife: isFire ? 0.48 : 1.15,
      scaleRate: isFire ? 2.0 : 2.6,
      type: isFire ? 'fire' : 'smoke',
    });
  }

  private spawnWreckRoaringFire() {
    // Spawn 2 roaring flame tongues + 1 billowing smoke plume from the exploded chassis
    for (let k = 0; k < 3; k++) {
      const isFire = k < 2;
      const palette = [0xfff3b0, 0xff7b00, 0xea580c, 0xdc2626];
      const fireColor = palette[Math.floor(Math.random() * palette.length)];
      const mat = new THREE.MeshBasicMaterial({
        color: isFire ? fireColor : 0x1c1917,
        transparent: true,
        opacity: isFire ? 0.92 : 0.62,
      });
      const mesh = new THREE.Mesh(isFire ? this.fireSphereGeo : this.smokeSphereGeo, mat);
      mesh.position.set(
        this.position.x + (Math.random() - 0.5) * 1.9,
        this.position.y + 0.45 + Math.random() * 0.6,
        this.position.z + (Math.random() - 0.5) * 2.5
      );
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 3.4,
          (isFire ? 4.8 : 6.2) + Math.random() * 3.8,
          (Math.random() - 0.5) * 3.4
        ),
        life: 0,
        maxLife: isFire ? 0.55 + Math.random() * 0.35 : 1.35 + Math.random() * 0.5,
        scaleRate: isFire ? 2.4 : 3.2,
        type: isFire ? 'fire' : 'smoke',
      });
    }
  }

  private spawnExplosionFireball() {
    const firePalette = [0xfffbeb, 0xfde047, 0xff8800, 0xff4500, 0xdc2626];
    for (let i = 0; i < 72; i++) {
      const isFire = i < 48;
      const col = isFire
        ? firePalette[Math.min(firePalette.length - 1, Math.floor((i / 48) * firePalette.length))]
        : 0x1c1917;
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: isFire ? 0.95 : 0.72,
      });
      const mesh = new THREE.Mesh(isFire ? this.fireSphereGeo : this.smokeSphereGeo, mat);
      mesh.position.set(
        this.position.x + (Math.random() - 0.5) * 1.6,
        this.position.y + 0.7 + Math.random() * 0.9,
        this.position.z + (Math.random() - 0.5) * 2.0
      );
      this.scene.add(mesh);

      const ang = Math.random() * Math.PI * 2;
      const radSpd = (isFire ? 4 : 6) + Math.random() * 17;
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(ang) * radSpd,
          3.0 + Math.random() * 17,
          Math.sin(ang) * radSpd
        ),
        life: 0,
        maxLife: isFire ? 0.75 + Math.random() * 0.75 : 1.3 + Math.random() * 1.0,
        scaleRate: isFire ? 3.8 : 4.4,
        type: isFire ? 'fire' : 'smoke',
      });
    }
  }

  private updateDebrisAndParticles(dt: number) {
    // Update 3D detached car & prop parts with per-piece terrain bounce + trailing fire
    for (let i = this.debrisList.length - 1; i >= 0; i--) {
      const d = this.debrisList[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.debrisList.splice(i, 1);
        continue;
      }

      d.velocity.y -= 18.5 * dt;
      d.mesh.position.addScaledVector(d.velocity, dt);
      d.mesh.rotation.x += d.angularVelocity.x * dt;
      d.mesh.rotation.y += d.angularVelocity.y * dt;
      d.mesh.rotation.z += d.angularVelocity.z * dt;

      // Trailing flame puffs on burning exploded panels/wings/tires
      if (d.trailingFire && Math.random() < 0.35) {
        const fMat = new THREE.MeshBasicMaterial({
          color: Math.random() > 0.4 ? 0xff6a00 : 0xfacc15,
          transparent: true,
          opacity: 0.85,
        });
        const fMesh = new THREE.Mesh(this.fireSphereGeo, fMat);
        fMesh.position.copy(d.mesh.position);
        fMesh.scale.setScalar(0.38);
        this.scene.add(fMesh);
        this.particles.push({
          mesh: fMesh,
          velocity: new THREE.Vector3((Math.random() - 0.5) * 1.8, 2.5, (Math.random() - 0.5) * 1.8),
          life: 0,
          maxLife: 0.36,
          scaleRate: 1.6,
          type: 'fire',
        });
      }

      const groundY = this.world.groundAt(
        d.mesh.position.x,
        d.mesh.position.z,
        d.mesh.position.y + 1.5
      ).height;
      if (d.mesh.position.y < groundY + 0.22) {
        d.mesh.position.y = groundY + 0.22;
        d.velocity.y = Math.abs(d.velocity.y) * 0.42;
        d.velocity.x *= 0.78;
        d.velocity.z *= 0.78;
        d.angularVelocity.multiplyScalar(0.75);
      }
    }

    // Update sparks, water splashes, shockwaves, smoke, and explosion fireball particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }

      if (p.type === 'spark') {
        p.velocity.y -= 22 * dt;
      } else if (p.type === 'splash') {
        p.velocity.y -= 17.5 * dt;
      } else if (p.type === 'fire' || p.type === 'smoke') {
        p.velocity.x *= Math.exp(-1.5 * dt);
        p.velocity.z *= Math.exp(-1.5 * dt);
      }

      p.mesh.position.addScaledVector(p.velocity, dt);
      const s = Math.max(0.05, 1 + p.scaleRate * p.life);
      if (p.type === 'shockwave') {
        p.mesh.scale.set(s, s, 1);
      } else {
        p.mesh.scale.set(s, s, s);
      }
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - p.life / p.maxLife) * (p.type === 'smoke' ? 0.65 : 0.95));
    }
  }

  /**
   * Synchronizes the 3D Supercar hierarchy, wheels, and suspension with physics state
   */
  private syncCarTransform() {
    this.car.root.position.copy(this.position);

    this.car.root.rotation.order = 'YXZ';
    this.car.root.rotation.y = this.heading;
    this.car.root.rotation.x = this.pitch;
    this.car.root.rotation.z = this.roll;

    this.car.chassisBody.position.y = this.suspensionOffset;

    const wheelSpeed = this.isGrounded ? this.forwardSpeed : this.forwardSpeed * 0.15;
    this.wheelRotation -= (wheelSpeed / 0.36) * 0.016;

    for (let i = 0; i < 4; i++) {
      if (i < 2) {
        this.car.wheelSteerPivots[i].rotation.y = this.steerAngle;
      }
      this.car.wheelSpinGroups[i].rotation.x = this.wheelRotation;
    }
  }

  /**
   * Smooth Third-Person Chase Camera with slope tracking, explosion framing,
   * above-water ocean-sinking framing, collision avoidance, and shake
   */
  private updateCamera(dt: number, instantSnap: boolean) {
    if (this.debugCamera) return;
    const speedMph = Math.abs(this.forwardSpeed) * MPS_TO_MPH;
    const speedRatio = Math.min(1, speedMph / 180);

    const transformPullback = this.wingCameraHighlightTimer > 0 ? 1.85 : 0;
    const wingDeployedOffset = this.wingProgress * 1.15;
    const explosionPullback = this.mode === 'EXPLODED' ? 4.2 : this.isSinking ? 2.2 : 0;

    const followDist = 6.8 + speedRatio * 1.9 + wingDeployedOffset + transformPullback + explosionPullback;
    const followHeight =
      (this.isGrounded ? 2.25 : 2.55) +
      speedRatio * 0.35 +
      transformPullback * 0.32 +
      (this.mode === 'EXPLODED' ? 2.1 : 0);

    const camAngle = this.mode === 'EXPLODED' ? this.heading + this.explosionTimer * 0.35 : this.heading;
    const sinH = Math.sin(camAngle);
    const cosH = Math.cos(camAngle);
    const pitchLift = this.mode === 'EXPLODED' || this.isSinking ? 0 : Math.sin(this.pitch) * followDist * 0.42;

    const desiredCamPos = this.camDesiredPos.set(
      this.position.x + sinH * followDist,
      this.position.y + followHeight - pitchLift,
      this.position.z + cosH * followDist
    );

    if (this.isSinking) {
      // Follow the car below the surface so the underwater sink and seabed remain visible.
      desiredCamPos.y = this.position.y + 2.55;
    } else {
      const camSurf = this.evaluateSurfaceBeneath(desiredCamPos.x, desiredCamPos.y + 1.5, desiredCamPos.z);
      if (desiredCamPos.y < camSurf.height + 1.25) {
        desiredCamPos.y = camSurf.height + 1.25;
      }
    }

    if (this.world.inside(desiredCamPos.x, desiredCamPos.z, desiredCamPos.y)) {
      const roof = this.world.roofAt(desiredCamPos.x, desiredCamPos.z, 1e5);
      if (roof > -1e8) desiredCamPos.y = roof + 3;
    }

    const lookAheadDist = this.mode === 'EXPLODED' || this.isSinking ? 0.0 : 12.0;
    const desiredLookTarget = this.camDesiredLook.set(
      this.position.x - sinH * lookAheadDist,
      this.position.y +
        (this.isSinking ? 0.4 : 1.05) +
        (this.mode === 'EXPLODED' || this.isSinking ? 0 : Math.sin(this.pitch) * lookAheadDist * 0.55),
      this.position.z - cosH * lookAheadDist
    );

    if (instantSnap) {
      this.camPosition.copy(desiredCamPos);
      this.camLookTarget.copy(desiredLookTarget);
      this.camRoll = 0;
    } else {
      const posSmooth = 1 - Math.exp(-11.5 * dt);
      const lookSmooth = 1 - Math.exp(-15.0 * dt);
      this.camPosition.lerp(desiredCamPos, posSmooth);
      this.camLookTarget.lerp(desiredLookTarget, lookSmooth);
    }

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - 2.4 * dt);
    }
    const highSpeedVibration = speedMph > 140 ? (speedMph - 140) * 0.00025 : 0;
    const totalShake = this.cameraShake + highSpeedVibration;

    this.camera.position.copy(this.camPosition);
    if (totalShake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * totalShake;
      this.camera.position.y += (Math.random() - 0.5) * totalShake;
    }

    this.camera.lookAt(this.camLookTarget);

    const targetCamRoll =
      this.mode === 'EXPLODED' || this.isSinking
        ? 0
        : this.isGrounded
          ? -this.roll * 0.18
          : -this.roll * 0.38;
    this.camRoll = THREE.MathUtils.lerp(this.camRoll, targetCamRoll, 7 * dt);
    this.camera.rotation.z += this.camRoll;

    const portraitBoost = this.camera.aspect < 0.85 ? 10 : 0;
    const targetFov = 62 + portraitBoost + speedRatio * 12 + (this.mode === 'EXPLODED' ? 6 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, instantSnap ? 1 : 6 * dt);
      this.camera.updateProjectionMatrix();
    }
  }

  /**
   * Builds the telemetry snapshot for the Hybrid Supercar & Avionics HUD
   */
  private buildTelemetry(input: InputState): TelemetryData {
    const speedMph = Math.round(Math.abs(this.forwardSpeed) * MPS_TO_MPH);
    const speedKts = Math.round(Math.abs(this.forwardSpeed) * MPS_TO_KTS);

    let gear = '1';
    let rpm = 1200;
    if (this.mode === 'EXPLODED' || this.isSinking) {
      gear = 'X';
      rpm = 0;
    } else if (!this.isGrounded) {
      gear = 'AERO';
      rpm = Math.min(8500, Math.round(3200 + (speedMph / 250) * 5200));
    } else if (this.forwardSpeed < -0.5) {
      gear = 'R';
      rpm = Math.min(7000, Math.round(1500 + Math.abs(speedMph) * 110));
    } else if (speedMph < 2 && !input.w) {
      gear = 'N';
      rpm = 1100;
    } else {
      const gearIndex = Math.min(7, Math.max(1, Math.floor(speedMph / 28) + 1));
      gear = String(gearIndex);
      const gearMinSpeed = (gearIndex - 1) * 28;
      const inGearRatio = (speedMph - gearMinSpeed) / 28;
      rpm = Math.min(8500, Math.max(1600, Math.round(2800 + inGearRatio * 5400)));
    }

    const wingEfficiency =
      Math.pow(this.wingProgress, 1.5) *
      Math.max(0.1, 1 - 0.45 * (this.damage.leftWing + this.damage.rightWing));
    const liftRatio = Math.min(1.5, wingEfficiency * Math.pow(speedMph / 78, 2));
    const takeoffReady = this.wingProgress >= 0.92 && liftRatio >= 0.95;

    const rawDeg = ((-THREE.MathUtils.radToDeg(this.heading) % 360) + 360) % 360;
    const headingDeg = Math.round(rawDeg) % 360;

    const pitchDeg = Math.round(THREE.MathUtils.radToDeg(this.pitch));
    const rollDeg = Math.round(THREE.MathUtils.radToDeg(this.roll));
    const altitudeFeet = Math.round(this.position.y * METERS_TO_FEET);
    const altitudeAglFeet = Math.max(
      0,
      Math.round((this.position.y - this.currentSurfaceHeight) * METERS_TO_FEET)
    );
    const verticalSpeedFpm = Math.round(this.velocity.y * METERS_TO_FEET * 60);

    const stallWarning =
      !this.isGrounded && !this.isSinking && this.mode !== 'EXPLODED' && (speedMph < 58 || this.wingProgress < 0.55);
    const landingAligned =
      !this.isGrounded &&
      !this.isSinking &&
      Math.abs(rollDeg) < 22 &&
      pitchDeg > -16 &&
      pitchDeg < 20 &&
      this.velocity.y > -12.0;

    return {
      mode: this.mode,
      wingStatus: this.wingStatus,
      wingProgress: this.wingProgress,
      wingTarget: this.wingTarget,
      speedMph,
      speedKts,
      rpm,
      gear,
      throttle: input.w ? 1 : 0,
      brake: input.space || input.s ? 1 : 0,
      altitudeFeet,
      altitudeAglFeet,
      verticalSpeedFpm,
      headingDeg,
      pitchDeg,
      rollDeg,
      positionX: this.position.x,
      positionZ: this.position.z,
      liftRatio,
      takeoffReady,
      stallWarning,
      landingAligned,
      surfaceType: this.currentSurfaceType,
      districtName: this.world.getDistrictName(this.position.x, this.position.z),
      health: Math.round(this.health),
      damage: { ...this.damage },
      statusBanner: this.statusBanner,
      statusBannerSeverity: this.statusBannerSeverity,
      fps: this.currentFps,
    };
  }
}
