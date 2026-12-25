import React from 'react';
import { QUALITY_OPTIONS, QualitySetting } from '../quality';

interface Props {
  value: QualitySetting;
  onChange: (q: QualitySetting) => void;
  /** `bar` = slim in-game bar; `light` = compact variant for the city picker. */
  tone?: 'bar' | 'light';
  className?: string;
}

/** Slim settings bar: graphics quality (default Auto). */
export const SettingsBar: React.FC<Props> = ({ value, onChange, tone = 'bar', className = '' }) => {
  const light = tone === 'light';
  return (
    <div
      className={`${
        light ? 'border border-white/12 bg-black/35 backdrop-blur-sm' : 'hud-glass'
      } pointer-events-auto inline-flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1.5 select-none ${className}`}
      role="group"
      aria-label="Graphics quality"
    >
      <span className="font-mono-tech hidden items-center gap-1 pl-0.5 text-[9px] tracking-[0.2em] text-sky-300/90 uppercase sm:inline-flex">
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M1 8.5h10M2.5 5.5h7M4 2.5h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        Quality
      </span>
      <span className="font-mono-tech text-[9px] tracking-[0.18em] text-sky-300/90 uppercase sm:hidden">GFX</span>
      <div className="flex items-center gap-0.5 rounded-md bg-black/35 p-0.5">
        {QUALITY_OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              title={opt.hint}
              aria-pressed={active}
              onClick={() => onChange(opt.id)}
              className={`font-rajdhani cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase transition-all duration-150 active:scale-95 sm:px-2 sm:text-[11px] ${
                active
                  ? 'bg-sky-400/25 text-sky-50 shadow-[inset_0_0_0_1px_rgba(125,211,252,0.55)]'
                  : 'text-slate-400 hover:bg-white/10 hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
