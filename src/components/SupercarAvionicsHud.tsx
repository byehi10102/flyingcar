import React, { useState, useEffect } from 'react';
import { TelemetryData, WingStatus } from '../types/game';
import { MinimapData } from '../world/CityWorld';
import { QualitySetting } from '../quality';
import { SettingsBar } from './SettingsBar';

interface Props {
  telemetry: TelemetryData;
  minimap: MinimapData | null;
  isMobile: boolean;
  onToggleWings: () => void;
  onResetVehicle: () => void;
  onRepairVehicle: () => void;
  quality: QualitySetting;
  onQualityChange: (q: QualitySetting) => void;
}

function formatWingStatusLabel(status: WingStatus): string {
  switch (status) {
    case 'STOWED':
      return 'WINGS STOWED // ROAD CONFIG';
    case 'STAGE_1_BAYS_UNLOCKING':
      return 'STAGE 1/4 // UNLOCKING SIDE BAYS';
    case 'STAGE_2_ROOT_SPARS_EXTENDING':
      return 'STAGE 2/4 // EXTENDING TITANIUM SPARS';
    case 'STAGE_3_MAIN_FOIL_SWEEPING':
      return 'STAGE 3/4 // SWEEPING MAIN AIRFOILS';
    case 'STAGE_4_OUTER_WINGS_LOCKING':
      return 'STAGE 4/4 // UNFOLDING OUTER WINGS';
    case 'DEPLOYED_LOCKED':
      return 'AERO LOCK ENGAGED // 11.4M SPAN';
    case 'JAMMED_DAMAGED':
      return 'ACTUATOR FAULT // WINGS DAMAGED';
    default:
      return 'TRANSITIONING AERO MECHANISM';
  }
}

function getPartStrokeColor(dmgValue: number): string {
  if (dmgValue >= 0.95) return '#EF4444';
  if (dmgValue >= 0.25) return '#F59E0B';
  return '#38BDF8';
}

function getCardinalDirection(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function Minimap({
  x,
  z,
  heading,
  data,
  compact = false,
}: {
  x: number;
  z: number;
  heading: number;
  data: MinimapData | null;
  compact?: boolean;
}) {
  if (!data) return null;
  const w = compact ? 86 : 152;
  const maxH = compact ? 118 : 999;
  const rawH = Math.round((w * (data.z1 - data.z0)) / (data.x1 - data.x0));
  const h = Math.min(maxH, rawH);
  const px = ((x - data.x0) / (data.x1 - data.x0)) * w;
  const py = ((z - data.z0) / (data.z1 - data.z0)) * h;
  return (
    <div className={`hud-glass hud-chamfer ${compact ? 'p-1 w-[96px]' : 'p-2 w-[172px]'}`}>
      <div className="mb-0.5 flex items-center justify-between border-b border-white/10 pb-0.5">
        <span className={`font-rajdhani font-bold tracking-[0.15em] text-sky-400 uppercase ${compact ? 'text-[8px]' : 'text-[10px]'}`}>
          MAP
        </span>
        {!compact && (
          <span className="font-mono-tech text-[10px] text-slate-400">
            {Math.round(x)}, {Math.round(z)}
          </span>
        )}
      </div>
      <svg width={w} height={h} className="block rounded bg-slate-950/70">
        <image href={data.image} x={0} y={0} width={w} height={h} preserveAspectRatio="none" />
        <g transform={`translate(${px},${py}) rotate(${heading})`}>
          <polygon
            points={compact ? '0,-5 3.5,4 0,2 -3.5,4' : '0,-7 5,6 0,3 -5,6'}
            fill="#38bdf8"
            stroke="#e0f2fe"
            strokeWidth="1"
          />
        </g>
        <circle cx={px} cy={py} r={compact ? '6' : '9'} fill="none" stroke="#38bdf8" strokeOpacity="0.25" />
      </svg>
    </div>
  );
}

export const SupercarAvionicsHud: React.FC<Props> = ({
  telemetry,
  minimap,
  isMobile,
  onToggleWings,
  onResetVehicle,
  onRepairVehicle,
  quality,
  onQualityChange,
}) => {
  const [showControls, setShowControls] = useState(() => !isMobile);
  const [showMobileMap, setShowMobileMap] = useState(false);
  const [isWideMobile, setIsWideMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 520 : false
  );

  useEffect(() => {
    setShowControls(!isMobile);
  }, [isMobile]);

  useEffect(() => {
    const onResize = () => {
      setIsWideMobile(window.innerWidth >= 520);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setShowControls((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isAeroActive = telemetry.wingProgress > 0.04 || telemetry.mode === 'AIRBORNE';
  const isAirborne = telemetry.mode === 'AIRBORNE';
  const rpmPercent = Math.min(100, Math.max(0, (telemetry.rpm / 8500) * 100));
  const liftPercent = Math.min(100, Math.round(telemetry.liftRatio * 100));

  // ===========================================================================
  // ULTRA-COMPACT SCALED-DOWN MOBILE HUD (BOTH PORTRAIT & LANDSCAPE PHONES)
  // ===========================================================================
  if (isMobile) {
    return (
      <div
        style={{
          paddingTop: 'max(6px, env(safe-area-inset-top, 0px))',
          paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(8px, env(safe-area-inset-right, 0px))',
        }}
        className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between select-none"
      >
        {/* Top Micro-Row: Reset (Left), Slim Heading/Mode Pill (Center), Map Toggle (Right) */}
        <div className="relative flex items-start justify-between gap-1.5">
          <button
            type="button"
            onClick={onResetVehicle}
            className="pointer-events-auto hud-glass rounded px-2 py-1 font-rajdhani text-[9px] font-bold tracking-wider text-amber-300 uppercase active:scale-95"
          >
            RESET
          </button>

          <div className="flex flex-1 flex-col items-center gap-1 min-w-0">
            <div className="hud-glass rounded-full flex items-center gap-2 px-2.5 py-0.5 max-w-full">
              <span className="font-mono-tech text-[9px] font-bold text-sky-300">
                {String(telemetry.headingDeg).padStart(3, '0')}° {getCardinalDirection(telemetry.headingDeg)}
              </span>
              <span className="h-2.5 w-px bg-white/15" />
              <span
                className={`font-rajdhani text-[9px] font-bold tracking-wider uppercase ${
                  telemetry.mode === 'EXPLODED' || telemetry.mode === 'CRASHED'
                    ? 'text-red-300'
                    : isAirborne
                    ? 'text-sky-300'
                    : telemetry.takeoffReady
                    ? 'text-emerald-300'
                    : 'text-slate-200'
                }`}
              >
                {telemetry.mode === 'TRANSFORMING_TO_FLIGHT'
                  ? 'TRANSFORM'
                  : telemetry.mode === 'READY_FOR_TAKEOFF'
                  ? 'TAKEOFF RDY'
                  : telemetry.mode}
              </span>
              <span className="h-2.5 w-px bg-white/15" />
              <span className="font-mono-tech text-[8px] text-slate-400">{telemetry.fps}FPS</span>
            </div>

            {/* Compact single-line takeoff prompt or status alert */}
            {!isAirborne && telemetry.wingProgress >= 0.95 && telemetry.mode !== 'EXPLODED' ? (
              <div
                className={`rounded-full px-2.5 py-0.5 font-rajdhani text-[8.5px] font-bold tracking-wider uppercase border backdrop-blur-sm ${
                  telemetry.takeoffReady
                    ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-300 animate-pulse'
                    : 'bg-slate-950/70 border-white/15 text-slate-300'
                }`}
              >
                {telemetry.takeoffReady
                  ? 'HOLD [W] + PULL RIGHT STICK [▼] TO TAKE OFF'
                  : `SPEED FOR TAKEOFF: ${telemetry.speedMph}/78 MPH`}
              </div>
            ) : (
              telemetry.statusBanner && (
                <div
                  className={`hud-glass rounded px-2 py-0.5 font-rajdhani text-[8.5px] font-bold tracking-wider text-center uppercase max-w-[250px] truncate ${
                    telemetry.statusBannerSeverity === 'danger'
                      ? 'border-red-500/60 text-red-200'
                      : telemetry.statusBannerSeverity === 'warning'
                      ? 'border-amber-400/60 text-amber-200'
                      : 'border-emerald-400/50 text-emerald-200'
                  }`}
                >
                  {telemetry.statusBanner}
                </div>
              )
            )}
          </div>

          <div className="pointer-events-auto flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={() => setShowMobileMap((prev) => !prev)}
              className="hud-glass rounded px-2 py-1 font-rajdhani text-[9px] font-bold tracking-wider text-sky-300 uppercase active:scale-95"
            >
              {showMobileMap ? '✕ MAP' : 'MAP'}
            </button>
            {showMobileMap && (
              <Minimap
                x={telemetry.positionX}
                z={telemetry.positionZ}
                heading={telemetry.headingDeg}
                data={minimap}
                compact
              />
            )}
          </div>
        </div>

        {/* Center Minimal Flight Reticle (ONLY while airborne, scaled down 55%) */}
        {isAirborne && (
          <div className="mx-auto my-auto flex flex-col items-center justify-center">
            <svg width="108" height="72" viewBox="-140 -95 280 190" className="overflow-visible opacity-45">
              <path
                d="M -42 0 L -14 0 L -8 6 M 42 0 L 14 0 L 8 6 M -3 0 L 3 0"
                stroke="#38BDF8"
                strokeWidth="2.4"
                fill="none"
              />
              <g
                transform={`rotate(${-telemetry.rollDeg}) translate(0, ${Math.max(
                  -50,
                  Math.min(50, telemetry.pitchDeg * 2.0)
                )})`}
              >
                <line x1="-80" y1="0" x2="-24" y2="0" stroke="#10B981" strokeWidth="2" />
                <line x1="24" y1="0" x2="80" y2="0" stroke="#10B981" strokeWidth="2" />
              </g>
            </svg>
            {telemetry.stallWarning && (
              <div className="rounded bg-red-600/80 px-2 py-0.5 font-rajdhani text-[8px] font-bold tracking-wider text-white uppercase animate-pulse">
                STALL // ADD THRUST
              </div>
            )}
          </div>
        )}

        {/* Bottom-Center Micro Telemetry Pill:
            In Landscape (>=520px wide), sits flush at bottom BETWEEN the two joycon clusters.
            In Portrait (<520px wide), sits cleanly just above the 76px joycons. */}
        <div
          style={{
            marginBottom: isWideMobile
              ? 'max(14px, calc(env(safe-area-inset-bottom, 0px) + 8px))'
              : 'calc(max(14px, calc(env(safe-area-inset-bottom, 0px) + 8px)) + clamp(56px, 14vmin, 92px) + 22px)',
          }}
          className="mx-auto flex items-center justify-center"
        >
          <div className="hud-glass rounded-lg flex flex-col px-2.5 py-1 min-w-[146px]">
            <div className="flex items-center justify-between gap-2.5">
              {/* Compact Speed + Gear */}
              <div className="flex items-baseline gap-1">
                <span className="font-orbitron text-lg font-extrabold leading-none text-white">
                  {String(telemetry.speedMph).padStart(3, '0')}
                </span>
                <span className="font-rajdhani text-[8px] font-bold text-slate-400 uppercase">MPH</span>
                <span className="ml-0.5 rounded bg-white/10 px-1 py-px font-orbitron text-[8px] font-bold text-sky-300 border border-white/15">
                  {telemetry.gear}
                </span>
              </div>

              {/* Hull + Alt/Wing% */}
              <div className="flex flex-col items-end font-mono-tech text-[8px] leading-tight">
                <span
                  className={
                    telemetry.health > 65
                      ? 'text-emerald-400'
                      : telemetry.health > 30
                      ? 'text-amber-400'
                      : 'text-red-400'
                  }
                >
                  HULL {telemetry.health}%
                </span>
                <span className="text-sky-300">
                  {isAirborne
                    ? `ALT ${telemetry.altitudeAglFeet}FT`
                    : `WING ${Math.round(telemetry.wingProgress * 100)}%`}
                </span>
              </div>
            </div>

            {/* Thin dual progress bar (RPM or Wing deployment) */}
            <div className="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full transition-all duration-75 ${
                  telemetry.wingProgress > 0.02 && telemetry.wingProgress < 0.99
                    ? 'bg-emerald-400'
                    : rpmPercent > 86
                    ? 'bg-gradient-to-r from-sky-400 via-amber-400 to-red-500'
                    : 'bg-gradient-to-r from-sky-500 to-cyan-300'
                }`}
                style={{
                  width: `${
                    telemetry.wingProgress > 0.02 && telemetry.wingProgress < 0.99
                      ? Math.round(telemetry.wingProgress * 100)
                      : rpmPercent
                  }%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // DESKTOP / KEYBOARD FULL COCKPIT HUD
  // ===========================================================================
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-5">
      {/* TOP ROW: QUICK ACTIONS (LEFT), COMPASS & STATUS (CENTER), NAV MAP (RIGHT) */}
      <div className="relative flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-col items-start gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onResetVehicle}
              className="hud-glass rounded px-2.5 py-1.5 font-rajdhani text-[11px] font-bold tracking-wider text-amber-300 uppercase hover:bg-white/15 active:scale-95 transition"
            >
              [R] RESET TO SPAWN
            </button>
            <button
              type="button"
              onClick={onRepairVehicle}
              className="hud-glass rounded px-2.5 py-1.5 font-rajdhani text-[11px] font-bold tracking-wider text-emerald-300 uppercase hover:bg-white/15 active:scale-95 transition"
            >
              [Q] REPAIR
            </button>
            <button
              type="button"
              onClick={() => setShowControls((prev) => !prev)}
              className="hud-glass rounded px-2.5 py-1.5 font-rajdhani text-[11px] font-bold tracking-wider text-slate-300 uppercase hover:text-white active:scale-95 transition"
            >
              {showControls ? '[H] HIDE KEYS' : '[H] KEYS'}
            </button>
          </div>

          <SettingsBar value={quality} onChange={onQualityChange} className="max-w-[calc(100vw-1.25rem)]" />

          {showControls && (
            <div className="hud-glass hud-chamfer w-72 p-3 text-xs">
              <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1">
                <span className="font-rajdhani text-[11px] font-bold tracking-[0.16em] text-sky-400 uppercase">
                  AERO-V12 CONTROLS
                </span>
                <button
                  type="button"
                  onClick={() => setShowControls(false)}
                  className="rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[10px] text-slate-300 hover:bg-white/20"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-rajdhani text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">DRIVE / THRUST</span>
                  <kbd className="font-mono-tech text-white">W / S</kbd>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">STEER / YAW</span>
                  <kbd className="font-mono-tech text-white">A / D</kbd>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">BRAKE / DRIFT</span>
                  <kbd className="font-mono-tech text-sky-300">SPACE</kbd>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">TRANSFORM</span>
                  <kbd className="font-mono-tech text-emerald-300 font-bold">F</kbd>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">TAKEOFF / PITCH</span>
                  <kbd className="font-mono-tech text-indigo-300">↓ / ↑</kbd>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">ROLL / BANK</span>
                  <kbd className="font-mono-tech text-indigo-300">← / →</kbd>
                </div>
              </div>
              <div className="mt-2 flex gap-2 border-t border-white/10 pt-2">
                <button
                  type="button"
                  onClick={onToggleWings}
                  className="flex-1 rounded bg-emerald-500/20 border border-emerald-400/50 py-1 font-rajdhani text-xs font-bold tracking-wider text-emerald-200 uppercase hover:bg-emerald-500/35 transition"
                >
                  [F] {telemetry.wingTarget === 1 ? 'STOW WINGS' : 'UNFOLD WINGS'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Top-Center: Compass Heading Tape, District & Alerts */}
        <div className="flex flex-1 flex-col items-center gap-1.5 min-w-0">
          <div className="hud-glass hud-chamfer flex flex-wrap items-center justify-center gap-2.5 sm:gap-5 px-3 py-1.5 sm:px-5 sm:py-2 max-w-full">
            <div className="hidden md:flex items-center gap-2.5 border-r border-white/15 pr-4">
              <span className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
              <div>
                <div className="font-rajdhani text-[10px] font-semibold tracking-[0.2em] text-slate-400 uppercase">
                  SECTOR // {telemetry.surfaceType}
                </div>
                <div className="font-rajdhani text-xs font-bold tracking-[0.12em] text-slate-100 uppercase truncate max-w-[240px]">
                  {telemetry.districtName}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden sm:block font-mono-tech text-xs text-slate-400">
                {String((telemetry.headingDeg + 345) % 360).padStart(3, '0')}°
              </div>
              <div className="rounded bg-sky-500/15 px-2 py-0.5 border border-sky-400/40 font-mono-tech text-xs sm:text-sm font-bold text-sky-300">
                {String(telemetry.headingDeg).padStart(3, '0')}° {getCardinalDirection(telemetry.headingDeg)}
              </div>
              <div className="hidden sm:block font-mono-tech text-xs text-slate-400">
                {String((telemetry.headingDeg + 15) % 360).padStart(3, '0')}°
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 sm:border-l border-white/15 sm:pl-4">
              <div
                className={`rounded px-2 py-0.5 font-rajdhani text-[11px] sm:text-xs font-bold tracking-wider uppercase ${
                  telemetry.mode === 'EXPLODED'
                    ? 'bg-red-500/25 text-red-300 border border-red-500/50'
                    : isAirborne
                    ? 'bg-sky-500/25 text-sky-300 border border-sky-400/50'
                    : telemetry.takeoffReady
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50'
                    : 'bg-white/10 text-slate-200'
                }`}
              >
                {telemetry.mode.replace(/_/g, ' ')}
              </div>
              <span className="font-mono-tech text-[10px] sm:text-[11px] text-slate-400">{telemetry.fps} FPS</span>
            </div>
          </div>

          {telemetry.statusBanner && (
            <div
              className={`hud-glass rounded px-3 py-1 font-rajdhani text-[11px] sm:text-xs font-bold tracking-[0.14em] text-center uppercase transition-all max-w-xl ${
                telemetry.statusBannerSeverity === 'danger'
                  ? 'border-red-500/60 bg-red-950/75 text-red-200 shadow-[0_0_20px_rgba(239,68,68,0.4)]'
                  : telemetry.statusBannerSeverity === 'warning'
                  ? 'border-amber-400/60 bg-amber-950/75 text-amber-200'
                  : telemetry.statusBannerSeverity === 'ready'
                  ? 'border-emerald-400/60 bg-emerald-950/75 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.3)]'
                  : 'border-sky-400/50 text-sky-200'
              }`}
            >
              {telemetry.statusBanner}
            </div>
          )}

          {!isAirborne && telemetry.wingProgress >= 0.95 && telemetry.mode !== 'EXPLODED' && (
            <div
              className={`rounded-full px-3.5 py-0.5 font-rajdhani text-[11px] sm:text-xs font-bold tracking-[0.12em] text-center uppercase border backdrop-blur-md ${
                telemetry.takeoffReady
                  ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-300 animate-pulse'
                  : 'bg-slate-900/75 border-white/15 text-slate-300'
              }`}
            >
              {telemetry.takeoffReady
                ? 'LIFT VELOCITY ACHIEVED — HOLD [DOWN ARROW] TO PITCH UP & TAKE OFF'
                : `ACCELERATE TO 78+ MPH FOR TAKEOFF (${telemetry.speedMph} / 78 MPH)`}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <Minimap
            x={telemetry.positionX}
            z={telemetry.positionZ}
            heading={telemetry.headingDeg}
            data={minimap}
          />
        </div>
      </div>

      {/* CENTER AVIONICS ARTIFICIAL HORIZON & FLIGHT TAPES */}
      <div
        className={`relative my-auto flex items-center justify-between transition-opacity duration-500 ${
          isAeroActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="hud-glass hud-chamfer ml-1 sm:ml-2 hidden sm:flex flex-col gap-2 p-3 w-34">
          <div className="flex items-center justify-between border-b border-white/10 pb-1">
            <span className="font-rajdhani text-[10px] font-bold tracking-[0.18em] text-sky-400 uppercase">
              IAS // AIRSPEED
            </span>
            <span className="font-mono-tech text-xs text-slate-400">KTS</span>
          </div>
          <div className="font-orbitron text-xl font-bold text-white">
            {telemetry.speedKts}
            <span className="ml-1 font-rajdhani text-xs font-medium text-slate-400">KTS</span>
          </div>

          <div className="mt-0.5">
            <div className="mb-1 flex justify-between font-rajdhani text-[10px] font-semibold tracking-wider uppercase">
              <span className="text-slate-400">AERO LIFT</span>
              <span className={liftPercent >= 95 ? 'text-emerald-400' : 'text-sky-300'}>
                {liftPercent}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full transition-all duration-150 ${
                  liftPercent >= 95 ? 'bg-emerald-400' : 'bg-sky-400'
                }`}
                style={{ width: `${liftPercent}%` }}
              />
            </div>
          </div>

          <div className="mt-0.5 grid grid-cols-2 gap-1 border-t border-white/10 pt-1.5 font-mono-tech text-[11px]">
            <div>
              <span className="text-slate-400">PCH </span>
              <span className="text-white">{telemetry.pitchDeg > 0 ? `+${telemetry.pitchDeg}` : telemetry.pitchDeg}°</span>
            </div>
            <div>
              <span className="text-slate-400">BNK </span>
              <span className="text-white">{telemetry.rollDeg > 0 ? `+${telemetry.rollDeg}` : telemetry.rollDeg}°</span>
            </div>
          </div>
        </div>

        <div className="relative mx-auto flex flex-col items-center justify-center">
          <svg width="240" height="170" viewBox="-140 -95 280 190" className="overflow-visible opacity-65">
            <path
              d="M -42 0 L -14 0 L -8 6 M 42 0 L 14 0 L 8 6 M -3 0 L 3 0"
              stroke="#38BDF8"
              strokeWidth="2"
              fill="none"
            />
            <g
              transform={`rotate(${-telemetry.rollDeg}) translate(0, ${Math.max(
                -55,
                Math.min(55, telemetry.pitchDeg * 2.2)
              )})`}
            >
              <line x1="-85" y1="0" x2="-24" y2="0" stroke="#10B981" strokeWidth="1.5" />
              <line x1="24" y1="0" x2="85" y2="0" stroke="#10B981" strokeWidth="1.5" />
              <path
                d="M -45 -25 L -20 -25 L -20 -20 M 45 -25 L 20 -25 L 20 -20"
                stroke="#38BDF8"
                strokeWidth="1.2"
                fill="none"
              />
              <path
                d="M -45 25 L -20 25 L -20 20 M 45 25 L 20 -25 L 20 20"
                stroke="#F59E0B"
                strokeWidth="1.2"
                strokeDasharray="4 3"
                fill="none"
              />
            </g>
          </svg>

          {telemetry.stallWarning && (
            <div className="mt-1 rounded bg-red-600/80 px-3 py-0.5 font-rajdhani text-xs font-bold tracking-[0.2em] text-white uppercase animate-pulse">
              STALL WARNING // INCREASE AIRSPEED OR LOWER NOSE
            </div>
          )}
          {isAirborne && !telemetry.stallWarning && telemetry.altitudeAglFeet < 180 && (
            <div
              className={`mt-1 rounded px-3 py-0.5 font-rajdhani text-[11px] font-bold tracking-[0.16em] uppercase ${
                telemetry.landingAligned
                  ? 'bg-emerald-500/30 border border-emerald-400/60 text-emerald-200'
                  : 'bg-amber-500/30 border border-amber-400/60 text-amber-200'
              }`}
            >
              {telemetry.landingAligned
                ? 'APPROACH STABLE // READY FOR TOUCHDOWN'
                : 'CAUTION // LEVEL WINGS & SLOW DESCENT'}
            </div>
          )}
        </div>

        <div className="hud-glass hud-chamfer mr-1 sm:mr-2 hidden sm:flex flex-col gap-2 p-3 w-36">
          <div className="flex items-center justify-between border-b border-white/10 pb-1">
            <span className="font-rajdhani text-[10px] font-bold tracking-[0.18em] text-sky-400 uppercase">
              ALTITUDE
            </span>
            <span className="font-mono-tech text-xs text-slate-400">FT</span>
          </div>
          <div className="font-orbitron text-xl font-bold text-white">
            {telemetry.altitudeFeet}
            <span className="ml-1 font-rajdhani text-xs font-medium text-slate-400">ASL</span>
          </div>

          <div className="flex items-center justify-between font-mono-tech text-xs">
            <span className="text-slate-400">RADAR AGL</span>
            <span className="text-emerald-300">{telemetry.altitudeAglFeet} FT</span>
          </div>

          <div className="flex items-center justify-between border-t border-white/10 pt-1.5 font-mono-tech text-xs">
            <span className="text-slate-400">V/S FPM</span>
            <span className={telemetry.verticalSpeedFpm >= 0 ? 'text-sky-300' : 'text-amber-300'}>
              {telemetry.verticalSpeedFpm > 0 ? `+${telemetry.verticalSpeedFpm}` : telemetry.verticalSpeedFpm}
            </span>
          </div>
        </div>
      </div>

      {/* BOTTOM-CENTER SUPERCAR TELEMETRY BINNACLE */}
      <div className="mx-auto flex items-end justify-center">
        <div className="hud-glass hud-chamfer flex items-center gap-3.5 px-3.5 py-2 sm:px-4 sm:py-2.5">
          <div className="hidden sm:flex flex-col items-center border-r border-white/10 pr-3.5">
            <svg width="68" height="60" viewBox="-45 -38 90 76">
              {telemetry.wingProgress > 0.05 && (
                <>
                  <polygon
                    points={`-10,-4 ${-10 - telemetry.wingProgress * 32},2 ${
                      -10 - telemetry.wingProgress * 30
                    },14 -10,10`}
                    fill="rgba(56, 189, 248, 0.18)"
                    stroke={getPartStrokeColor(telemetry.damage.leftWing)}
                    strokeWidth="1.6"
                  />
                  <polygon
                    points={`10,-4 ${10 + telemetry.wingProgress * 32},2 ${
                      10 + telemetry.wingProgress * 30
                    },14 10,10`}
                    fill="rgba(56, 189, 248, 0.18)"
                    stroke={getPartStrokeColor(telemetry.damage.rightWing)}
                    strokeWidth="1.6"
                  />
                </>
              )}
              <path
                d="M -9 -22 L 0 -27 L 9 -22"
                fill="none"
                stroke={getPartStrokeColor(telemetry.damage.frontBumper)}
                strokeWidth="2.2"
              />
              <line
                x1="-10"
                y1="-18"
                x2="-10"
                y2="16"
                stroke={getPartStrokeColor(telemetry.damage.leftDoor)}
                strokeWidth="2.2"
              />
              <line
                x1="10"
                y1="-18"
                x2="10"
                y2="16"
                stroke={getPartStrokeColor(telemetry.damage.rightDoor)}
                strokeWidth="2.2"
              />
              <rect
                x="-6"
                y="-11"
                width="12"
                height="16"
                rx="2"
                fill="none"
                stroke={getPartStrokeColor(telemetry.damage.windshield)}
                strokeWidth="1.5"
              />
              <line
                x1="-9"
                y1="22"
                x2="9"
                y2="22"
                stroke={getPartStrokeColor(telemetry.damage.rearDiffuser)}
                strokeWidth="2.2"
              />
            </svg>
            <div className="mt-0.5 flex items-center gap-1 font-mono-tech text-[10px]">
              <span className="text-slate-400">HULL</span>
              <span
                className={
                  telemetry.health > 65
                    ? 'text-emerald-400'
                    : telemetry.health > 30
                    ? 'text-amber-400'
                    : 'text-red-400'
                }
              >
                {telemetry.health}%
              </span>
            </div>
          </div>

          <div className="flex flex-col min-w-[175px] sm:min-w-[205px]">
            <div className="mb-1 flex items-center justify-between font-mono-tech text-[10px] text-slate-400">
              <span>V12 // {telemetry.rpm} RPM</span>
              <span className="sm:hidden">HULL {telemetry.health}%</span>
              <span className="hidden sm:inline">8,500 MAX</span>
            </div>
            <div className="mb-1.5 h-1.5 w-full overflow-hidden rounded-sm bg-white/10">
              <div
                className={`h-full transition-all duration-75 ${
                  rpmPercent > 86
                    ? 'bg-gradient-to-r from-sky-400 via-amber-400 to-red-500'
                    : 'bg-gradient-to-r from-sky-500 to-cyan-300'
                }`}
                style={{ width: `${rpmPercent}%` }}
              />
            </div>

            <div className="flex items-baseline justify-between">
              <div className="flex items-baseline gap-1.5">
                <span className="font-orbitron text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                  {String(telemetry.speedMph).padStart(3, '0')}
                </span>
                <span className="font-rajdhani text-xs sm:text-sm font-bold tracking-widest text-slate-400 uppercase">
                  MPH
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-rajdhani text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
                  GEAR
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 font-orbitron text-sm sm:text-base font-bold text-sky-300 border border-white/15">
                  {telemetry.gear}
                </span>
              </div>
            </div>

            <div className="mt-1.5 border-t border-white/10 pt-1.5">
              <div className="mb-1 flex items-center justify-between font-rajdhani text-[9px] sm:text-[10px] font-bold tracking-[0.12em] uppercase">
                <span
                  className={
                    telemetry.wingStatus === 'DEPLOYED_LOCKED'
                      ? 'text-emerald-400'
                      : telemetry.wingStatus === 'JAMMED_DAMAGED'
                      ? 'text-red-400'
                      : 'text-sky-300'
                  }
                >
                  {formatWingStatusLabel(telemetry.wingStatus)}
                </span>
                <span className="font-mono-tech text-slate-300">
                  {Math.round(telemetry.wingProgress * 100)}%
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full transition-all duration-100 ${
                    telemetry.wingStatus === 'DEPLOYED_LOCKED'
                      ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]'
                      : 'bg-sky-400'
                  }`}
                  style={{ width: `${Math.round(telemetry.wingProgress * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
