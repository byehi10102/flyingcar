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

function touchListContainsId(touches: TouchList, id: number): boolean {
  for (let i = 0; i < touches.length; i++) {
    if (touches[i].identifier === id) return true;
  }
  return false;
}

interface DualAxisPadProps {
  labelTop: string;
  labelBottom: string;
  labelLeft: string;
  labelRight: string;
  subtitle: string;
  accentColor: 'cyan' | 'indigo';
  onAxisChange: (active: CardinalActive) => void;
}

/**
 * True Simultaneous Multi-Touch Digital Joycon Stick.
 * Tracks its own hardware `Touch.identifier` via native non-passive TouchEvents on `window`
 * (with desktop MouseEvent fallback) so Left Stick (WASD) + Right Stick (Arrows) + Action
 * buttons all operate 100% independently and simultaneously on iOS Safari & Android Chrome.
 */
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
  const touchIdRef = useRef<number | null>(null);
  const mouseDownRef = useRef<boolean>(false);
  const centerRef = useRef<{ x: number; y: number; maxR: number }>({ x: 0, y: 0, maxR: 25 });
  const prevStateRef = useRef<CardinalActive>(EMPTY_CARDINAL);
  const onAxisChangeRef = useRef(onAxisChange);
  onAxisChangeRef.current = onAxisChange;

  const [active, setActive] = useState<CardinalActive>(EMPTY_CARDINAL);
  const [engaged, setEngaged] = useState(false);

  const applyPuckOffset = useCallback((dx: number, dy: number, isDown: boolean) => {
    const puck = puckRef.current;
    if (!puck) return;
    puck.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${
      isDown ? 1.06 : 1
    })`;
  }, []);

  const commitCardinal = useCallback((next: CardinalActive) => {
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
    onAxisChangeRef.current(next);
  }, []);

  const resetStick = useCallback(() => {
    touchIdRef.current = null;
    mouseDownRef.current = false;
    setEngaged(false);
    applyPuckOffset(0, 0, false);
    commitCardinal(EMPTY_CARDINAL);
  }, [applyPuckOffset, commitCardinal]);

  const updateFromClientXY = useCallback(
    (clientX: number, clientY: number) => {
      const { x: cx, y: cy, maxR } = centerRef.current;
      const rawX = clientX - cx;
      const rawY = clientY - cy;
      // Clamp inside the ring but keep both axes so diagonals (W+D, S+A, ...) work.
      const len = Math.hypot(rawX, rawY);
      const scale = len > maxR ? maxR / len : 1;
      const dx = rawX * scale;
      const dy = rawY * scale;

      applyPuckOffset(dx, dy, true);

      const nx = dx / maxR;
      const ny = dy / maxR;
      const deadzone = 0.18;

      commitCardinal({
        up: ny < -deadzone,
        down: ny > deadzone,
        left: nx < -deadzone,
        right: nx > deadzone,
      });
    },
    [applyPuckOffset, commitCardinal]
  );

  useEffect(() => {
    const el = baseRef.current;
    if (!el) return;

    const measureCenter = () => {
      const rect = el.getBoundingClientRect();
      centerRef.current = {
        x: rect.left + rect.width * 0.5,
        y: rect.top + rect.height * 0.5,
        maxR: Math.max(18, rect.width * 0.33),
      };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (touchIdRef.current !== null) return;
      if (e.changedTouches.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      const t = e.changedTouches[0];
      measureCenter();
      touchIdRef.current = t.identifier;
      setEngaged(true);
      updateFromClientXY(t.clientX, t.clientY);
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      const activeId = touchIdRef.current;
      if (activeId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === activeId) {
          if (e.cancelable) e.preventDefault();
          updateFromClientXY(t.clientX, t.clientY);
          break;
        }
      }
    };

    const onWindowTouchEndOrCancel = (e: TouchEvent) => {
      const activeId = touchIdRef.current;
      if (activeId === null) return;
      let ended = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === activeId) {
          ended = true;
          break;
        }
      }
      if (ended || !touchListContainsId(e.touches, activeId)) {
        resetStick();
      }
    };

    // Mouse fallback for desktop responsive testing
    const onMouseDown = (e: MouseEvent) => {
      if (touchIdRef.current !== null || e.button !== 0) return;
      e.preventDefault();
      measureCenter();
      mouseDownRef.current = true;
      setEngaged(true);
      updateFromClientXY(e.clientX, e.clientY);
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      if (!mouseDownRef.current) return;
      updateFromClientXY(e.clientX, e.clientY);
    };

    const onWindowMouseUp = () => {
      if (!mouseDownRef.current) return;
      resetStick();
    };

    const onBlur = () => resetStick();
    const onVis = () => {
      if (document.hidden) resetStick();
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
    window.addEventListener('touchend', onWindowTouchEndOrCancel, { passive: false });
    window.addEventListener('touchcancel', onWindowTouchEndOrCancel, { passive: false });
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEndOrCancel);
      window.removeEventListener('touchcancel', onWindowTouchEndOrCancel);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      resetStick();
    };
  }, [resetStick, updateFromClientXY]);

  const ringGlow =
    accentColor === 'cyan'
      ? engaged
        ? 'border-sky-400/80 shadow-[0_0_18px_rgba(56,189,248,0.4),inset_0_0_12px_rgba(56,189,248,0.18)]'
        : 'border-white/20 shadow-[0_6px_18px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)]'
      : engaged
      ? 'border-indigo-400/85 shadow-[0_0_18px_rgba(129,140,248,0.42),inset_0_0_12px_rgba(129,140,248,0.18)]'
      : 'border-white/20 shadow-[0_6px_18px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)]';

  const activeText =
    accentColor === 'cyan'
      ? 'text-sky-300 scale-110 drop-shadow-[0_0_5px_#38bdf8]'
      : 'text-indigo-300 scale-110 drop-shadow-[0_0_5px_#818cf8]';

  return (
    <div className="flex flex-col items-center gap-0.5 select-none">
      <div
        ref={baseRef}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          touchAction: 'none',
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none',
          width: 'var(--mc-stick)',
          height: 'var(--mc-stick)',
        }}
        className={`relative flex shrink-0 items-center justify-center rounded-full border bg-slate-950/65 backdrop-blur-md transition-colors duration-150 ${ringGlow}`}
        aria-label={subtitle}
      >
        {/* Subtle inner crosshair & range ring */}
        <div className="pointer-events-none absolute inset-2 rounded-full border border-dashed border-white/10" />
        <div className="pointer-events-none absolute h-px w-9 bg-white/10" />
        <div className="pointer-events-none absolute h-9 w-px bg-white/10" />

        {/* Cardinal Labels */}
        <span
          className={`pointer-events-none absolute top-0.5 font-orbitron text-[8px] font-bold leading-none transition-transform ${
            active.up ? activeText : 'text-slate-400/80'
          }`}
        >
          {labelTop}
        </span>
        <span
          className={`pointer-events-none absolute bottom-0.5 font-orbitron text-[8px] font-bold leading-none transition-transform ${
            active.down ? activeText : 'text-slate-400/80'
          }`}
        >
          {labelBottom}
        </span>
        <span
          className={`pointer-events-none absolute left-1 font-orbitron text-[8px] font-bold leading-none transition-transform ${
            active.left ? activeText : 'text-slate-400/80'
          }`}
        >
          {labelLeft}
        </span>
        <span
          className={`pointer-events-none absolute right-1 font-orbitron text-[8px] font-bold leading-none transition-transform ${
            active.right ? activeText : 'text-slate-400/80'
          }`}
        >
          {labelRight}
        </span>

        {/* Movable Digital Joycon Thumb Cap */}
        <div
          ref={puckRef}
          style={{
            transition: engaged ? 'none' : 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
            width: 'var(--mc-puck)',
            height: 'var(--mc-puck)',
          }}
          className={`pointer-events-none relative flex items-center justify-center rounded-full border ${
            engaged
              ? accentColor === 'cyan'
                ? 'border-sky-300/90 bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 shadow-[0_0_12px_rgba(56,189,248,0.55),inset_0_1px_2px_rgba(255,255,255,0.28)]'
                : 'border-indigo-300/90 bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 shadow-[0_0_12px_rgba(129,140,248,0.55),inset_0_1px_2px_rgba(255,255,255,0.28)]'
              : 'border-white/25 bg-gradient-to-b from-slate-700/95 via-slate-800/95 to-slate-950/95 shadow-[0_4px_10px_rgba(0,0,0,0.65),inset_0_1px_2px_rgba(255,255,255,0.2)]'
          }`}
        >
          <div style={{ width: '42%', height: '42%' }} className="rounded-full border border-white/15 bg-slate-900/80 shadow-inner" />
        </div>
      </div>

      <span className="font-rajdhani text-[8px] font-bold tracking-[0.14em] text-slate-400/85 uppercase leading-none">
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
  const transformBtnRef = useRef<HTMLButtonElement | null>(null);
  const brakeBtnRef = useRef<HTMLButtonElement | null>(null);
  const transformTouchIdRef = useRef<number | null>(null);
  const brakeTouchIdRef = useRef<number | null>(null);
  const brakeMouseRef = useRef<boolean>(false);
  const onToggleWingsRef = useRef(onToggleWings);
  onToggleWingsRef.current = onToggleWings;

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
    brakeTouchIdRef.current = null;
    brakeMouseRef.current = false;
    touchInputRef.current.space = false;
    setBrakePressed(false);
  }, [touchInputRef]);

  const releaseTransform = useCallback(() => {
    transformTouchIdRef.current = null;
    setTransformPressed(false);
  }, []);

  useEffect(() => {
    const tBtn = transformBtnRef.current;
    const bBtn = brakeBtnRef.current;

    const onTransformTouchStart = (e: TouchEvent) => {
      if (transformTouchIdRef.current !== null || e.changedTouches.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      transformTouchIdRef.current = e.changedTouches[0].identifier;
      setTransformPressed(true);
      onToggleWingsRef.current();
    };

    const onBrakeTouchStart = (e: TouchEvent) => {
      if (brakeTouchIdRef.current !== null || e.changedTouches.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      brakeTouchIdRef.current = e.changedTouches[0].identifier;
      touchInputRef.current.space = true;
      setBrakePressed(true);
    };

    const onWindowTouchEnd = (e: TouchEvent) => {
      const tId = transformTouchIdRef.current;
      if (tId !== null) {
        let ended = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === tId) {
            ended = true;
            break;
          }
        }
        if (ended || !touchListContainsId(e.touches, tId)) {
          releaseTransform();
        }
      }

      const bId = brakeTouchIdRef.current;
      if (bId !== null) {
        let ended = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === bId) {
            ended = true;
            break;
          }
        }
        if (ended || !touchListContainsId(e.touches, bId)) {
          releaseBrake();
        }
      }
    };

    const onWindowMouseUp = () => {
      if (brakeMouseRef.current) releaseBrake();
      setTransformPressed(false);
    };

    const onBlur = () => {
      releaseBrake();
      releaseTransform();
    };

    tBtn?.addEventListener('touchstart', onTransformTouchStart, { passive: false });
    bBtn?.addEventListener('touchstart', onBrakeTouchStart, { passive: false });
    window.addEventListener('touchend', onWindowTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onWindowTouchEnd, { passive: false });
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('blur', onBlur);

    return () => {
      tBtn?.removeEventListener('touchstart', onTransformTouchStart);
      bBtn?.removeEventListener('touchstart', onBrakeTouchStart);
      window.removeEventListener('touchend', onWindowTouchEnd);
      window.removeEventListener('touchcancel', onWindowTouchEnd);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.removeEventListener('blur', onBlur);
      releaseBrake();
      releaseTransform();
    };
  }, [releaseBrake, releaseTransform, touchInputRef]);

  return (
    <div
      style={{
        paddingBottom: 'max(14px, calc(env(safe-area-inset-bottom, 0px) + 8px))',
        paddingLeft: 'max(10px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(10px, env(safe-area-inset-right, 0px))',
        ['--mc-stick' as string]: 'clamp(56px, 14vmin, 92px)',
        ['--mc-puck' as string]: 'clamp(22px, 5.6vmin, 38px)',
        ['--mc-btn' as string]: 'clamp(34px, 8.6vmin, 56px)',
      }}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[25] flex items-end justify-between select-none"
    >
      {/* =====================================================================
          LEFT SIDE: COMPACT WASD JOYSTICK + SMALL GREEN TRANSFORM JOYCON
         ===================================================================== */}
      <div className="pointer-events-auto flex items-end gap-1.5">
        <DualAxisJoystick
          labelTop="W"
          labelBottom="S"
          labelLeft="A"
          labelRight="D"
          subtitle="DRIVE"
          accentColor="cyan"
          onAxisChange={handleLeftAxis}
        />

        {/* Smaller Green Joycon to the RIGHT of the Left Big Joycon -> Transform (F) */}
        <div className="mb-1.5 flex flex-col items-center gap-0.5">
          <button
            ref={transformBtnRef}
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onMouseDown={(e) => {
              if (transformTouchIdRef.current !== null || e.button !== 0) return;
              e.preventDefault();
              setTransformPressed(true);
              onToggleWings();
            }}
            style={{
              touchAction: 'none',
              WebkitTouchCallout: 'none',
              width: 'var(--mc-btn)',
              height: 'var(--mc-btn)',
            }}
            aria-label="Transform Wings"
            className={`relative flex shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all duration-100 ${
              transformPressed
                ? 'scale-95 border-emerald-200 bg-emerald-500/45 shadow-[0_0_18px_rgba(16,185,129,0.85)]'
                : wingsDeployedOrDeploying
                ? 'border-emerald-300/90 bg-emerald-950/75 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                : 'border-emerald-400/75 bg-emerald-950/70 shadow-[0_4px_14px_rgba(0,0,0,0.55)]'
            } backdrop-blur-md`}
          >
            <div
              style={{ width: 'calc(var(--mc-btn) - 12px)', height: 'calc(var(--mc-btn) - 12px)' }}
              className={`flex flex-col items-center justify-center rounded-full border transition-transform duration-100 ${
                transformPressed
                  ? 'scale-95 border-emerald-100 bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950'
                  : wingsDeployedOrDeploying
                  ? 'border-emerald-300 bg-gradient-to-b from-emerald-500 to-emerald-700 text-white'
                  : 'border-emerald-400/80 bg-gradient-to-b from-emerald-500/90 to-emerald-800/95 text-emerald-50'
              }`}
            >
              <svg width="12" height="9" viewBox="0 0 24 16" fill="none">
                <path
                  d="M12 2L14.5 7H22L15 11.5L16.5 15L12 12.5L7.5 15L9 11.5L2 7H9.5L12 2Z"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                  fill="currentColor"
                  fillOpacity="0.24"
                />
              </svg>
              <span className="font-orbitron text-[5px] font-extrabold tracking-wider uppercase leading-none">
                {wingsDeployedOrDeploying ? 'STOW' : 'WING'}
              </span>
            </div>
          </button>
          <span className="font-rajdhani text-[7px] font-bold tracking-[0.12em] text-emerald-400/90 uppercase leading-none">
            XFORM
          </span>
        </div>
      </div>

      {/* =====================================================================
          RIGHT SIDE: SMALL BLUE BRAKE JOYCON + COMPACT ARROW-KEYS JOYSTICK
         ===================================================================== */}
      <div className="pointer-events-auto flex items-end gap-1.5">
        {/* Smaller Blue Joycon to the LEFT of the Right Big Joycon -> Brakes (SPACE) */}
        <div className="mb-1.5 flex flex-col items-center gap-0.5">
          <button
            ref={brakeBtnRef}
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onMouseDown={(e) => {
              if (brakeTouchIdRef.current !== null || e.button !== 0) return;
              e.preventDefault();
              brakeMouseRef.current = true;
              touchInputRef.current.space = true;
              setBrakePressed(true);
            }}
            style={{
              touchAction: 'none',
              WebkitTouchCallout: 'none',
              width: 'var(--mc-btn)',
              height: 'var(--mc-btn)',
            }}
            aria-label="Brakes"
            className={`relative flex shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all duration-100 ${
              brakePressed
                ? 'scale-95 border-sky-200 bg-blue-500/50 shadow-[0_0_18px_rgba(59,130,246,0.85)]'
                : 'border-blue-400/80 bg-blue-950/70 shadow-[0_4px_14px_rgba(0,0,0,0.55)]'
            } backdrop-blur-md`}
          >
            <div
              style={{ width: 'calc(var(--mc-btn) - 12px)', height: 'calc(var(--mc-btn) - 12px)' }}
              className={`flex flex-col items-center justify-center rounded-full border transition-transform duration-100 ${
                brakePressed
                  ? 'scale-95 border-sky-100 bg-gradient-to-b from-sky-400 to-blue-600 text-slate-950'
                  : 'border-blue-400/85 bg-gradient-to-b from-blue-500/95 to-blue-800/95 text-sky-50'
              }`}
            >
              <svg width="11" height="9" viewBox="0 0 20 18" fill="none">
                <circle cx="10" cy="9" r="6.5" stroke="currentColor" strokeWidth="2" />
                <circle cx="10" cy="9" r="2.4" fill="currentColor" />
              </svg>
              <span className="font-orbitron text-[5px] font-extrabold tracking-wider uppercase leading-none">
                BRK
              </span>
            </div>
          </button>
          <span className="font-rajdhani text-[7px] font-bold tracking-[0.12em] text-sky-400/90 uppercase leading-none">
            BRAKE
          </span>
        </div>

        <DualAxisJoystick
          labelTop="▲"
          labelBottom="▼"
          labelLeft="◀"
          labelRight="▶"
          subtitle="FLIGHT"
          accentColor="indigo"
          onAxisChange={handleRightAxis}
        />
      </div>
    </div>
  );
};
