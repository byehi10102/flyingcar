import React from 'react';
import { CITIES, CityId } from '../cities';
import { QualitySetting } from '../quality';
import { SettingsBar } from './SettingsBar';

interface Props {
  onSelect: (city: CityId) => void;
  quality: QualitySetting;
  onQualityChange: (q: QualitySetting) => void;
}

export const CitySelect: React.FC<Props> = ({ onSelect, quality, onQualityChange }) => {
  const base = import.meta.env.BASE_URL || '/';
  return (
    <div className="relative h-dvh w-screen overflow-x-hidden overflow-y-auto bg-[#06090e] text-white select-none">
      {/* Ambient background: skyline glow + subtle grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-80"
        style={{
          background:
            'radial-gradient(ellipse 80% 55% at 50% 0%, rgba(56,189,248,0.16), transparent 60%), ' +
            'radial-gradient(ellipse 60% 45% at 12% 100%, rgba(245,158,11,0.10), transparent 60%), ' +
            'radial-gradient(ellipse 60% 45% at 88% 100%, rgba(239,68,68,0.10), transparent 60%), ' +
            'linear-gradient(180deg, #06090e 0%, #0a111b 55%, #06090e 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(148,163,184,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.6) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse at center, black 20%, transparent 78%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 20%, transparent 78%)',
        }}
      />

      {/* min-h-full + justify-center: centered on desktop, scrollable from the top on phones */}
      <div className="relative z-10 flex min-h-full w-full flex-col items-center justify-center px-4 py-6">
      <header className="relative z-10 mb-6 flex flex-col items-center text-center sm:mb-6">
        <span className="font-mono-tech mb-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-[10px] tracking-[0.28em] text-sky-300 uppercase">
          AERO-V12 // WORLD SELECT
        </span>
        <h1 className="font-orbitron text-3xl font-black tracking-[0.08em] text-white drop-shadow-[0_0_24px_rgba(56,189,248,0.35)] sm:text-5xl">
          CHOOSE YOUR CITY
        </h1>
        <p className="font-rajdhani mt-2 max-w-xl text-sm font-medium tracking-wide text-slate-300/90 sm:text-base">
          Full-scale 3D city worlds. Drive, transform and fly anywhere.
        </p>
        <SettingsBar tone="light" value={quality} onChange={onQualityChange} className="mt-3 sm:mt-4" />
      </header>

      <div className="relative z-10 grid w-full max-w-6xl grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-5">
        {CITIES.map((city) => {
          const longName = city.name.length > 12;
          return (
          <button
            key={city.id}
            type="button"
            onClick={() => onSelect(city.id)}
            className="group relative aspect-[16/10] w-full cursor-pointer overflow-hidden rounded-2xl border border-white/15 bg-slate-900 text-left shadow-[0_24px_60px_rgba(0,0,0,0.6)] transition-all duration-300 hover:-translate-y-1 hover:border-sky-400/70 hover:shadow-[0_28px_70px_rgba(14,165,233,0.28)] focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400/50"
          >
            <img
              src={`${base}${city.snapshot}`}
              alt={`${city.name} 3D city model`}
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#05080d] via-[#05080d]/35 to-transparent" />
            <div className="absolute inset-x-0 top-0 p-3 sm:p-4">
              <span className="font-mono-tech inline-block max-w-full truncate rounded bg-black/55 px-2 py-0.5 text-[9px] tracking-[0.22em] whitespace-nowrap text-sky-300 uppercase backdrop-blur-sm">
                {city.region}
              </span>
              <span className="font-mono-tech absolute top-3 right-3 rounded border border-white/20 bg-black/45 px-2 py-0.5 text-[9px] tracking-[0.16em] text-slate-200 uppercase opacity-0 backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-100 sm:top-4 sm:right-4">
                Click to play
              </span>
            </div>
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
              <h2
                className={`font-orbitron font-extrabold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] ${
                  longName
                    ? 'text-[17px] tracking-normal sm:text-[22px] xl:text-[17px] 2xl:text-[18px]'
                    : 'text-xl tracking-wide sm:text-2xl'
                }`}
              >
                {city.name}
              </h2>
              <p className="font-rajdhani mt-0.5 text-[12px] font-semibold tracking-wide text-sky-200 sm:text-[13px]">
                {city.tagline}
              </p>
              <p className="font-rajdhani mt-1 max-w-[34ch] text-[11px] leading-snug text-slate-300/85">
                {city.detail}
              </p>
              <span className="font-mono-tech pointer-events-none absolute right-4 bottom-4 hidden rounded-md border border-sky-400/50 bg-sky-500/20 px-2 py-1.5 text-[9px] tracking-[0.16em] text-sky-200 uppercase opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 sm:inline-block">
                Enter
              </span>
            </div>
          </button>
          );
        })}
      </div>

      <footer className="font-mono-tech relative z-10 mt-6 flex flex-col items-center gap-1.5 text-center text-[10px] tracking-[0.2em] text-slate-500 uppercase sm:mt-8">
        <span>Click a snapshot to load that city</span>
        <span className="max-w-2xl px-4 text-[9px] tracking-[0.12em] text-slate-500/80 normal-case">
          Toronto city model:{' '}
          <a
            href="https://github.com/hhaidar/toronto-simulator"
            target="_blank"
            rel="noreferrer"
            className="text-sky-400/80 underline decoration-sky-400/30 underline-offset-2 hover:text-sky-300"
          >
            Based on Toronto by Houssam Haidar
          </a>{' '}
          · Manhattan model: BikeNYC · San Francisco model: RideAroundSF
          <br className="hidden sm:block" />
          Washington, D.C. model:{' '}
          <a
            href="https://github.com/gregmiller00/open-dc"
            target="_blank"
            rel="noreferrer"
            className="text-sky-400/80 underline decoration-sky-400/30 underline-offset-2 hover:text-sky-300"
          >
            Open DC
          </a>{' '}
          · map data © OpenStreetMap contributors, DC OCTO (CC BY 4.0)
        </span>
      </footer>
      </div>
    </div>
  );
};
