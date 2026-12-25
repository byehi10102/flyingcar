// 2D loading screen: plain SVG and CSS, no WebGL. Only transform/opacity are animated,
// so the motion keeps running while the city engine builds on the main thread.
const CSS = `
.ld-stage{box-shadow:0 30px 80px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.06)}
.ld-grid{
  background-image:linear-gradient(rgba(125,211,252,.09) 1px,transparent 1px),linear-gradient(90deg,rgba(125,211,252,.09) 1px,transparent 1px);
  background-size:44px 44px;
  -webkit-mask-image:radial-gradient(ellipse 72% 62% at 50% 46%,#000 20%,transparent 80%);
  mask-image:radial-gradient(ellipse 72% 62% at 50% 46%,#000 20%,transparent 80%);
}
.ld-glow{background:radial-gradient(ellipse 60% 45% at 50% 38%,rgba(56,189,248,.20),transparent 70%),radial-gradient(ellipse 50% 40% at 82% 88%,rgba(245,158,11,.08),transparent 70%),radial-gradient(ellipse 46% 40% at 14% 86%,rgba(16,185,129,.08),transparent 70%)}
.ld-horizon{background:linear-gradient(90deg,transparent,rgba(56,189,248,.65),transparent)}
.ld-car{animation:ld-hover 3.2s ease-in-out infinite}
.ld-shadow{transform-box:fill-box;transform-origin:center;animation:ld-shadow 3.2s ease-in-out infinite}
.ld-wheel{transform-box:fill-box;transform-origin:center;animation:ld-spin .62s linear infinite}
.ld-scan{animation:ld-scan 3.4s cubic-bezier(.45,.05,.55,.95) infinite}
.ld-beam{animation:ld-beam 3.4s cubic-bezier(.45,.05,.55,.95) infinite}
.ld-dash{animation:ld-road 1.1s linear infinite}
.ld-speed{animation:ld-speed 1s linear infinite}
.ld-wing{transform-box:fill-box;transform-origin:100% 100%;animation:ld-wing 3.6s ease-in-out infinite}
.ld-bar{transition:transform .45s cubic-bezier(.22,.8,.3,1)}
.ld-shimmer{background:linear-gradient(100deg,transparent 20%,rgba(255,255,255,.55) 50%,transparent 80%);animation:ld-shimmer 2.2s ease-in-out infinite}
.ld-pulse{animation:ld-pulse 2.4s ease-in-out infinite}
.ld-ring{transform-box:fill-box;transform-origin:center;animation:ld-ring 2.8s ease-out infinite}
.ld-blip{animation:ld-pulse 1.6s ease-in-out infinite}
@keyframes ld-hover{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes ld-shadow{0%,100%{transform:scaleX(1);opacity:.55}50%{transform:scaleX(.92);opacity:.38}}
@keyframes ld-spin{to{transform:rotate(360deg)}}
@keyframes ld-scan{0%{transform:translateX(-40px);opacity:0}12%{opacity:1}88%{opacity:1}100%{transform:translateX(500px);opacity:0}}
@keyframes ld-beam{0%{transform:translateX(-40px);opacity:0}12%{opacity:1}88%{opacity:1}100%{transform:translateX(500px);opacity:0}}
@keyframes ld-road{from{transform:translateX(0)}to{transform:translateX(-96px)}}
@keyframes ld-speed{from{transform:translateX(0);opacity:0}25%{opacity:.55}to{transform:translateX(-150px);opacity:0}}
@keyframes ld-wing{0%,100%{transform:translateY(0) rotate(0deg)}45%,60%{transform:translateY(-6px) rotate(-5deg)}}
@keyframes ld-shimmer{0%{transform:translateX(-100%)}60%,100%{transform:translateX(220%)}}
@keyframes ld-pulse{0%,100%{opacity:.45}50%{opacity:1}}
@keyframes ld-ring{0%{transform:scale(.55);opacity:.7}100%{transform:scale(1.7);opacity:0}}
@media (prefers-reduced-motion:reduce){
  .ld-car,.ld-shadow,.ld-wheel,.ld-scan,.ld-beam,.ld-dash,.ld-speed,.ld-wing,.ld-shimmer,.ld-pulse,.ld-ring,.ld-blip{animation:none}
}
`;

export function LoadingCar3D({
  text,
  fraction,
  error,
  onBack,
  onRetry,
  cityName,
}: {
  text: string;
  fraction: number;
  error?: string;
  onBack?: () => void;
  onRetry?: () => void;
  cityName?: string;
}) {
  const f = Math.max(0, Math.min(1, fraction));
  const pct = Math.round(f * 100);
  const title = cityName ? `Entering ${cityName}` : 'Supercar loading bay';

  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center overflow-hidden overflow-y-auto bg-[#04070c] px-4 py-5 text-white select-none sm:px-6">
      <style>{CSS}</style>
      <div className="ld-glow pointer-events-none absolute inset-0" />
      <div className="ld-grid pointer-events-none absolute inset-0" />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-70"
        style={{ background: 'linear-gradient(90deg, transparent, rgba(125,211,252,.5), transparent)' }}
      />

      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center gap-4 sm:gap-6">
        {/* Header */}
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="font-mono-tech inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-500/10 px-3 py-1 text-[9px] tracking-[0.3em] text-sky-300 uppercase">
            <span className="ld-blip inline-block h-1.5 w-1.5 rounded-full bg-sky-300" />
            AERO-V12 // LOADING BAY
          </span>
          <h1 className="font-orbitron text-lg font-black tracking-[0.12em] text-white drop-shadow-[0_0_22px_rgba(56,189,248,0.35)] sm:text-2xl">
            {title.toUpperCase()}
          </h1>
        </div>

        {/* Animated stage */}
        <div className="ld-stage relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#060b13]/85">
          {/* stage header */}
          <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2 sm:px-4">
            <span className="font-mono-tech text-[9px] tracking-[0.22em] text-slate-500 uppercase">
              {cityName ? `${cityName} — City model` : 'City model'}
            </span>
            <span className="font-mono-tech flex items-center gap-1.5 text-[9px] tracking-[0.2em] text-sky-300/80 uppercase">
              <span className={`inline-block h-1.5 w-1.5 rounded-full ${error ? 'bg-red-400' : 'ld-pulse bg-emerald-400'}`} />
              {error ? 'Fault' : f >= 1 ? 'Ready' : 'Streaming'}
            </span>
          </div>

          <svg viewBox="0 0 480 170" className="relative block h-auto w-full" aria-hidden="true">
            <defs>
              <linearGradient id="ldBody" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7dd3fc" />
                <stop offset="48%" stopColor="#0ea5e9" />
                <stop offset="100%" stopColor="#075985" />
              </linearGradient>
              <linearGradient id="ldGlass" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#0f172a" />
                <stop offset="55%" stopColor="#0b2536" />
                <stop offset="100%" stopColor="#0369a1" />
              </linearGradient>
              <linearGradient id="ldScan" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="rgba(125,211,252,0)" />
                <stop offset="80%" stopColor="rgba(125,211,252,.22)" />
                <stop offset="100%" stopColor="rgba(224,242,254,.75)" />
              </linearGradient>
              <linearGradient id="ldBeam" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="rgba(253,230,138,.42)" />
                <stop offset="100%" stopColor="rgba(253,230,138,0)" />
              </linearGradient>
              <radialGradient id="ldUnder" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(56,189,248,.55)" />
                <stop offset="100%" stopColor="rgba(56,189,248,0)" />
              </radialGradient>
              <clipPath id="ldStageClip">
                <rect x="0" y="0" width="480" height="170" />
              </clipPath>
            </defs>

            {/* backdrop: faint skyline, radar rings, ground plane */}
            <g clipPath="url(#ldStageClip)">
              <g opacity="0.5">
                <circle cx="118" cy="52" r="26" fill="none" stroke="rgba(56,189,248,.22)" strokeWidth="1" />
                <circle className="ld-ring" cx="118" cy="52" r="26" fill="none" stroke="rgba(56,189,248,.35)" strokeWidth="1" />
                <circle cx="118" cy="52" r="3" fill="rgba(125,211,252,.75)" />
              </g>
              <g fill="rgba(148,163,184,.12)">
                <rect x="8" y="70" width="22" height="42" />
                <rect x="34" y="56" width="16" height="56" />
                <rect x="54" y="78" width="26" height="34" />
                <rect x="398" y="64" width="18" height="48" />
                <rect x="420" y="46" width="24" height="66" />
                <rect x="448" y="74" width="20" height="38" />
              </g>
              <line x1="0" y1="112" x2="480" y2="112" stroke="rgba(148,163,184,.16)" strokeWidth="1" />
              <line x1="0" y1="140" x2="480" y2="140" stroke="rgba(125,211,252,.1)" strokeWidth="1" />
              <path d="M0 140 L200 112 M480 140 L280 112" stroke="rgba(125,211,252,.08)" strokeWidth="1" />
              {/* moving road dashes */}
              <g className="ld-dash" stroke="rgba(125,211,252,.45)" strokeWidth="3" strokeLinecap="round">
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <line key={i} x1={12 + i * 96} y1="154" x2={54 + i * 96} y2="154" />
                ))}
              </g>

              {/* speed streaks behind the car */}
              <g stroke="rgba(125,211,252,.6)" strokeWidth="1.6" strokeLinecap="round">
                <line className="ld-speed" x1="30" y1="84" x2="50" y2="84" />
                <line className="ld-speed" style={{ animationDelay: '.33s' }} x1="18" y1="98" x2="34" y2="98" />
                <line className="ld-speed" style={{ animationDelay: '.62s' }} x1="36" y1="118" x2="58" y2="118" />
              </g>

              {/* car */}
              <g className="ld-car">
                {/* underglow + ground shadow */}
                <ellipse cx="240" cy="139" rx="150" ry="9" fill="url(#ldUnder)" opacity="0.5" />
                <ellipse className="ld-shadow" cx="240" cy="139" rx="142" ry="6" fill="#000" />
                {/* rear wing (left) */}
                <g className="ld-wing">
                  <path d="M52 70 L98 62 L102 68 L60 78 Z" fill="#0ea5e9" stroke="#bae6fd" strokeWidth="1.2" />
                  <path d="M74 76 L82 76 L84 92 L76 92 Z" fill="#0369a1" />
                  <path d="M94 73 L102 72 L105 90 L98 91 Z" fill="#0369a1" />
                </g>
                {/* body */}
                <path
                  d="M44 116 C48 102 64 95 86 92 L132 84 C154 62 186 49 232 47 C270 45 304 54 332 69 L380 78 C404 82 426 91 438 104 L444 113 C444 117 440 119 433 119 L52 119 C45 119 42 118 44 116 Z"
                  fill="url(#ldBody)"
                  stroke="#e0f2fe"
                  strokeWidth="1.4"
                  strokeOpacity=".85"
                />
                {/* body highlight line */}
                <path d="M92 96 L326 74" stroke="rgba(255,255,255,.35)" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M78 108 L416 108" stroke="rgba(3,105,161,.55)" strokeWidth="2" strokeLinecap="round" />
                {/* canopy */}
                <path d="M164 83 C184 64 210 55 242 54 C270 53 296 60 318 74 L328 81 Z" fill="url(#ldGlass)" stroke="#bae6fd" strokeWidth="1" />
                <path d="M188 76 C204 65 222 60 242 59" fill="none" stroke="rgba(186,230,253,.55)" strokeWidth="1.5" strokeLinecap="round" />
                {/* door vent / crease */}
                <path d="M244 90 L304 86 L296 102 L252 104 Z" fill="rgba(3,105,161,.6)" stroke="rgba(186,230,253,.25)" strokeWidth="1" />
                {/* headlight */}
                <path d="M402 92 L432 100 L438 107 L412 104 Z" fill="#fef3c7" stroke="#fde68a" strokeWidth="1" />
                {/* headlight beam */}
                <path className="ld-beam" d="M440 100 L480 86 L480 116 Z" fill="url(#ldBeam)" opacity="0.8" />
                {/* tail light */}
                <rect x="45" y="98" width="6" height="9" rx="2" fill="#f87171" />
                {/* wheel arches */}
                <path d="M114 119 A27 27 0 0 1 166 119 Z" fill="#04070c" />
                <path d="M332 119 A27 27 0 0 1 384 119 Z" fill="#04070c" />
                {/* wheels */}
                {[140, 358].map((cx) => (
                  <g key={cx}>
                    <circle cx={cx} cy="119" r="23" fill="#05080d" stroke="#7dd3fc" strokeWidth="3.2" />
                    <circle cx={cx} cy="119" r="15" fill="none" stroke="rgba(186,230,253,.28)" strokeWidth="1.2" />
                    <g className="ld-wheel">
                      {[0, 60, 120].map((rot) => (
                        <line
                          key={rot}
                          x1={cx - 13}
                          y1="119"
                          x2={cx + 13}
                          y2="119"
                          stroke="#e0f2fe"
                          strokeWidth="3"
                          strokeLinecap="round"
                          transform={`rotate(${rot} ${cx} 119)`}
                        />
                      ))}
                      <circle cx={cx} cy="119" r="4" fill="#e0f2fe" />
                    </g>
                  </g>
                ))}
              </g>

              {/* scanning light sweep */}
              <g className="ld-scan">
                <rect x="-36" y="20" width="36" height="140" fill="url(#ldScan)" />
              </g>
            </g>

            {/* corner brackets */}
            <g stroke="rgba(125,211,252,.4)" strokeWidth="1.4" fill="none">
              <path d="M10 24 V10 H24" />
              <path d="M456 10 H470 V24" />
              <path d="M10 146 V160 H24" />
              <path d="M456 160 H470 V146" />
            </g>
          </svg>

          {/* scan line */}
          <div className="ld-horizon pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-60" />
        </div>

        {/* Progress */}
        <div className="w-full">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono-tech text-[9px] tracking-[0.24em] text-slate-500 uppercase">Status</div>
              <div className="font-rajdhani truncate text-sm font-semibold tracking-wide text-sky-100 sm:text-base">
                {error ? 'Unable to load the city' : text}
              </div>
            </div>
            <div className="font-orbitron shrink-0 text-xl font-bold tabular-nums text-white sm:text-2xl">
              {pct}
              <span className="ml-0.5 text-xs font-semibold text-sky-400">%</span>
            </div>
          </div>
          <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-white/[0.06] ring-1 ring-white/10 ring-inset">
            <div
              className={`ld-bar absolute inset-y-0 left-0 w-full rounded-full ${
                error
                  ? 'bg-gradient-to-r from-red-500 to-rose-400'
                  : 'bg-gradient-to-r from-sky-500 via-cyan-300 to-sky-400'
              }`}
              style={{ transform: `translateX(${f * 100 - 100}%)` }}
            />
            {!error && (
              <div className="ld-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 opacity-60" />
            )}
          </div>
          <div className="font-mono-tech mt-2 flex justify-between gap-3 text-[9px] tracking-[0.18em] text-slate-500 uppercase">
            <span>{error ? 'Engine fault' : f >= 1 ? 'Handing over to chase camera' : 'Building geometry · textures · lighting'}</span>
            <span className="hidden sm:inline">AERO-V12</span>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-400/25 bg-red-500/[0.08] p-3 text-center sm:p-4">
              <div className="mx-auto max-w-lg text-xs leading-relaxed text-red-200 sm:text-[13px]">{error}</div>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="font-rajdhani cursor-pointer rounded-lg border border-sky-400/70 bg-sky-500/20 px-4 py-2 text-xs font-bold tracking-wider text-sky-100 uppercase transition hover:bg-sky-500/30 active:scale-95"
                  >
                    Try again
                  </button>
                )}
                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="font-rajdhani cursor-pointer rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold tracking-wider text-slate-100 uppercase transition hover:bg-white/15 active:scale-95"
                  >
                    Choose another city
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
