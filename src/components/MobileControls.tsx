import React, { useRef, useState, useEffect, useCallback } from 'react';
import { InputState } from '../physics/PhysicsEngine';

interface MobileControlsProps {
  touchInputRef: React.MutableRefObject<InputState>;
  onToggleWings: () => void;
  wingsDeployedOrDeploying: boolean;
}

interface CardinalActive {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

const EMPTY_CARDINAL: CardinalActive = { up: false, down: false, left: false, right: false };

interface DualAxisPadProps {
  labelTop: string;
  labelBottom: string;
  labelLeft: string;
  labelRight: string;
  subtitle: string;
  accentColor: 'cyan' | 'indigo';
  onAxisChange: (active: CardinalActive) => void;
}

const DualAxisJoystick: React.FC<DualAxisPadProps> = ({
  labelTop,
  labelBottom,
  labelLeft,
  labelRight,
  subtitle,
  accentColor,
  onAxisChange,
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const puckRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number; maxR: number }>({ x: 0, y: 0, maxR: 38 });
  const prevStateRef = useRef<CardinalActive>(EMPTY_CARDINAL);
  const [active, setActive] = useState<CardinalActive>(EMPTY_CARDINAL);
  const [engaged, setEngaged] = useState(false);

  const applyPuckOffset = (dx: number, dy: number, isDown: boolean) => {
    const puck = puckRef.current;
    if (!puck) return;
    puck.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${
      isDown ? 1.05 : 1
    })`;
  };

  const commitCardinal = useCallback(
    (next: CardinalActive) => {
      const prev = prevStateRef.current;
      if (
        prev.up === next.up &&
        prev.down === next.down &&
        prev.left === next.left &&
        prev.right === next.right
      ) {
        return;
      }
      prevStateRef.current = next;
      setActive(next);
      onAxisChange(next);
    },
    [onAxisChange]
  );

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    setEngaged(false);
    applyPuckOffset(0, 0, false);
    commitCardinal(EMPTY_CARDINAL);
  }, [commitCardinal]);

  useEffect(() => {
    const onBlur = () => resetStick();
    const onVis = () => {
      if (document.hidden) resetStick();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [resetStick]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const { x: cx, y: cy, maxR } = centerRef.current;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    const clampedDist = Math.min(dist, maxR);
    const scale = dist > 1e-4 ? clampedDist / dist : 0;
    const dx = rawX * scale;
    const dy = rawY * scale;

    applyPuckOffset(dx, dy, true);

    const nx = dx / maxR;
    const ny = dy / maxR;
    const deadzone = 0.25;

    commitCardinal({
      up: ny < -deadzone,
      down: ny > deadzone,
      left: nx < -deadzone,
      right: nx > deadzone,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    centerRef.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
      maxR: rect.width * 0.32,
    };
    pointerIdRef.current = e.pointerId;
    setEngaged(true);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.preventDefault();
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.preventDefault();
    resetStick();
  };

  const ringGlow =
    accentColor === 'cyan'
      ? engaged
        ? 'border-sky-400/75 shadow-[0_0_26px_rgba(56,189,248,0.38),inset_0_0_18px_rgba(56,189,248,0.18)]'
        : 'border-white/20 shadow-[0_10px_28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)]'
      : engaged
      ? 'border-indigo-400/80 shadow-[0_0_26px_rgba(129,140,248,0.4),inset_0_0_18px_rgba(129,140,248,0.18)]'
      : 'border-white/20 shadow-[0_10px_28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)]';

  const activeText = accentColor === 'cyan' ? 'text-sky-300 scale-110 drop-shadow-[0_0_6px_#38bdf8]' : 'text-indigo-300 scale-110 drop-shadow-[0_0_6px_#818cf8]';

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={baseRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onLostPointerCapture={resetStick}
        style={{ touchAction: 'none' }}
        className={`relative flex h-24 w-24 sm:h-32 sm:w-32 items-center justify-center rounded-full border bg-slate-950/70 backdrop-blur-md transition-colors duration-150 cursor-grab active:cursor-grabbing ${ringGlow}`}
        aria-label={subtitle}
      >
        {/* Subtle inner crosshair & range ring */}
        <div className="pointer-events-none absolute inset-2.5 sm:inset-3 rounded-full border border-dashed border-white/10" />
        <div className="pointer-events-none absolute h-px w-12 sm:w-14 bg-white/10" />
        <div className="pointer-events-none absolute h-12 sm:h-14 w-px bg-white/10" />

        {/* Cardinal Labels */}
        <span
          className={`pointer-events-none absolute top-1 sm:top-1.5 font-orbitron text-[9px] sm:text-[10px] font-bold transition-transform ${
            active.up ? activeText : 'text-slate-400/80'
          }`}
        >
          {labelTop}
        </span>
        <span
          className={`pointer-events-none absolute bottom-1 sm:bottom-1.5 font-orbitron text-[9px] sm:text-[10px] font-bold transition-transform ${
            active.down ? activeText : 'text-slate-400/80'
          }`}
        >
          {labelBottom}
        </span>
        <span
          className={`pointer-events-none absolute left-1.5 sm:left-2 font-orbitron text-[9px] sm:text-[10px] font-bold transition-transform ${
            active.left ? activeText : 'text-slate-400/80'
          }`}
        >
          {labelLeft}
        </span>
        <span
          className={`pointer-events-none absolute right-1.5 sm:right-2 font-orbitron text-[9px] sm:text-[10px] font-bold transition-transform ${
            active.right ? activeText : 'text-slate-400/80'
          }`}
        >
          {labelRight}
        </span>

        {/* Movable Digital Joycon Thumb Cap */}
        <div
          ref={puckRef}
          style={{
            transition: engaged ? 'none' : 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className={`pointer-events-none relative flex h-10 w-10 sm:h-13 sm:w-13 items-center justify-center rounded-full border ${
            engaged
              ? accentColor === 'cyan'
                ? 'border-sky-300/90 bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 shadow-[0_0_16px_rgba(56,189,248,0.55),inset_0_2px_3px_rgba(255,255,255,0.28)]'
                : 'border-indigo-300/90 bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 shadow-[0_0_16px_rgba(129,140,248,0.55),inset_0_2px_3px_rgba(255,255,255,0.28)]'
              : 'border-white/25 bg-gradient-to-b from-slate-700/95 via-slate-800/95 to-slate-950/95 shadow-[0_6px_14px_rgba(0,0,0,0.65),inset_0_2px_2px_rgba(255,255,255,0.2)]'
          }`}
        >
          <div className="h-5 w-5 rounded-full border border-white/15 bg-slate-900/80 shadow-inner" />
        </div>
      </div>

      <span className="font-rajdhani text-[10px] font-bold tracking-[0.18em] text-slate-400/90 uppercase">
        {subtitle}
      </span>
    </div>
  );
};

export const MobileControls: React.FC<MobileControlsProps> = ({
  touchInputRef,
  onToggleWings,
  wingsDeployedOrDeploying,
}) => {
  const brakePointerRef = useRef<number | null>(null);
  const transformPointerRef = useRef<number | null>(null);
  const [brakePressed, setBrakePressed] = useState(false);
  const [transformPressed, setTransformPressed] = useState(false);

  const handleLeftAxis = useCallback(
    (c: CardinalActive) => {
      touchInputRef.current.w = c.up;
      touchInputRef.current.s = c.down;
      touchInputRef.current.a = c.left;
      touchInputRef.current.d = c.right;
    },
    [touchInputRef]
  );

  const handleRightAxis = useCallback(
    (c: CardinalActive) => {
      touchInputRef.current.arrowUp = c.up;
      touchInputRef.current.arrowDown = c.down;
      touchInputRef.current.arrowLeft = c.left;
      touchInputRef.current.arrowRight = c.right;
    },
    [touchInputRef]
  );

  const releaseBrake = useCallback(() => {
    brakePointerRef.current = null;
    touchInputRef.current.space = false;
    setBrakePressed(false);
  }, [touchInputRef]);

  const releaseTransform = useCallback(() => {
    transformPointerRef.current = null;
    setTransformPressed(false);
  }, []);

  useEffect(() => {
    const onBlur = () => {
      releaseBrake();
      releaseTransform();
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [releaseBrake, releaseTransform]);

  return (
    <div
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-25 flex items-end justify-between px-2.5 sm:px-6 sm:pb-5 select-none"
    >
      {/* =====================================================================
          LEFT SIDE: BIG WASD DIGITAL JOYSTICK + SMALLER GREEN TRANSFORM JOYCON
         ===================================================================== */}
      <div className="pointer-events-auto flex items-end gap-2 sm:gap-3.5">
        <DualAxisJoystick
          labelTop="W"
          labelBottom="S"
          labelLeft="A"
          labelRight="D"
          subtitle="WASD // DRIVE"
          accentColor="cyan"
          onAxisChange={handleLeftAxis}
        />

        {/* Smaller Green Joycon to the RIGHT of the Left Big Joycon -> Transform (F) */}
        <div className="mb-2 sm:mb-3 flex flex-col items-center gap-1">
          <button
            type="button"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              if (transformPointerRef.current !== null) return;
              e.preventDefault();
              e.stopPropagation();
              transformPointerRef.current = e.pointerId;
              setTransformPressed(true);
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore
              }
              onToggleWings();
            }}
            onPointerUp={(e) => {
              if (e.pointerId !== transformPointerRef.current) return;
              e.preventDefault();
              releaseTransform();
            }}
            onPointerCancel={(e) => {
              if (e.pointerId !== transformPointerRef.current) return;
              releaseTransform();
            }}
            onLostPointerCapture={releaseTransform}
            aria-label="Transform Wings"
            className={`relative flex h-13 w-13 sm:h-[68px] sm:w-[68px] items-center justify-center rounded-full border-2 transition-all duration-100 ${
              transformPressed
                ? 'scale-95 border-emerald-200 bg-emerald-500/45 shadow-[0_0_28px_rgba(16,185,129,0.85),inset_0_0_14px_rgba(167,243,208,0.55)]'
                : wingsDeployedOrDeploying
                ? 'border-emerald-300/90 bg-emerald-950/80 shadow-[0_0_20px_rgba(16,185,129,0.55),inset_0_1px_2px_rgba(255,255,255,0.25)]'
                : 'border-emerald-400/75 bg-emerald-950/75 shadow-[0_8px_22px_rgba(0,0,0,0.6),0_0_14px_rgba(16,185,129,0.3),inset_0_1px_2px_rgba(255,255,255,0.2)]'
            } backdrop-blur-md`}
          >
            {/* Inner Green Joycon Cap */}
            <div
              className={`flex h-9 w-9 sm:h-12 sm:w-12 flex-col items-center justify-center rounded-full border transition-transform duration-100 ${
                transformPressed
                  ? 'scale-95 border-emerald-100 bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950'
                  : wingsDeployedOrDeploying
                  ? 'border-emerald-300 bg-gradient-to-b from-emerald-500 to-emerald-700 text-white shadow-[0_0_12px_rgba(16,185,129,0.6)]'
                  : 'border-emerald-400/80 bg-gradient-to-b from-emerald-500/90 to-emerald-800/95 text-emerald-50 shadow-[0_4px_10px_rgba(0,0,0,0.5)]'
              }`}
            >
              {/* Swept Wing Transform Icon */}
              <svg width="18" height="12" viewBox="0 0 24 16" fill="none" className="mb-0.5">
                <path
                  d="M12 2L14.5 7H22L15 11.5L16.5 15L12 12.5L7.5 15L9 11.5L2 7H9.5L12 2Z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                  fill="currentColor"
                  fillOpacity="0.22"
                />
              </svg>
              <span className="font-orbitron text-[6px] sm:text-[7px] font-extrabold tracking-wider uppercase leading-none">
                {wingsDeployedOrDeploying ? 'STOW' : 'XFORM'}
              </span>
            </div>
          </button>
          <span className="font-rajdhani text-[9px] sm:text-[10px] font-bold tracking-[0.14em] text-emerald-400 uppercase">
            TRANSFORM
          </span>
        </div>
      </div>

      {/* =====================================================================
          RIGHT SIDE: SMALLER BLUE BRAKE JOYCON + BIG ARROW-KEYS JOYSTICK
         ===================================================================== */}
      <div className="pointer-events-auto flex items-end gap-2 sm:gap-3.5">
        {/* Smaller Blue Joycon to the LEFT of the Right Big Joycon -> Brakes (SPACE) */}
        <div className="mb-2 sm:mb-3 flex flex-col items-center gap-1">
          <button
            type="button"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              if (brakePointerRef.current !== null) return;
              e.preventDefault();
              e.stopPropagation();
              brakePointerRef.current = e.pointerId;
              touchInputRef.current.space = true;
              setBrakePressed(true);
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore
              }
            }}
            onPointerUp={(e) => {
              if (e.pointerId !== brakePointerRef.current) return;
              e.preventDefault();
              releaseBrake();
            }}
            onPointerCancel={(e) => {
              if (e.pointerId !== brakePointerRef.current) return;
              releaseBrake();
            }}
            onLostPointerCapture={releaseBrake}
            aria-label="Brakes"
            className={`relative flex h-13 w-13 sm:h-[68px] sm:w-[68px] items-center justify-center rounded-full border-2 transition-all duration-100 ${
              brakePressed
                ? 'scale-95 border-sky-200 bg-blue-500/50 shadow-[0_0_28px_rgba(59,130,246,0.9),inset_0_0_14px_rgba(191,219,254,0.6)]'
                : 'border-blue-400/80 bg-blue-950/75 shadow-[0_8px_22px_rgba(0,0,0,0.6),0_0_14px_rgba(59,130,246,0.35),inset_0_1px_2px_rgba(255,255,255,0.2)]'
            } backdrop-blur-md`}
          >
            {/* Inner Blue Joycon Cap */}
            <div
              className={`flex h-9 w-9 sm:h-12 sm:w-12 flex-col items-center justify-center rounded-full border transition-transform duration-100 ${
                brakePressed
                  ? 'scale-95 border-sky-100 bg-gradient-to-b from-sky-400 to-blue-600 text-slate-950 shadow-[0_0_14px_rgba(56,189,248,0.8)]'
                  : 'border-blue-400/85 bg-gradient-to-b from-blue-500/95 to-blue-800/95 text-sky-50 shadow-[0_4px_10px_rgba(0,0,0,0.5)]'
              }`}
            >
              {/* Brake Disc / Caliper Icon */}
              <svg width="16" height="13" viewBox="0 0 20 18" fill="none" className="mb-0.5">
                <circle cx="10" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="10" cy="9" r="2.4" fill="currentColor" />
                <path d="M14.5 4.2L17 6.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <span className="font-orbitron text-[6px] sm:text-[7px] font-extrabold tracking-wider uppercase leading-none">
                BRAKE
              </span>
            </div>
          </button>
          <span className="font-rajdhani text-[9px] sm:text-[10px] font-bold tracking-[0.14em] text-sky-400 uppercase">
            BRAKES
          </span>
        </div>

        <DualAxisJoystick
          labelTop="▲"
          labelBottom="▼"
          labelLeft="◀"
          labelRight="▶"
          subtitle="ARROWS // FLIGHT"
          accentColor="indigo"
          onAxisChange={handleRightAxis}
        />
      </div>
    </div>
  );
};
