// 2D loading screen: plain SVG and CSS, no WebGL. Only transform/opacity are animated,
// so it can usually keep moving while the city build keeps the main thread busy.
const CSS = `
.ld-car{animation:ld-hover 1.6s ease-in-out infinite}
.ld-wheel{transform-box:fill-box;transform-origin:center;animation:ld-spin .7s linear infinite}
.ld-line{position:absolute;right:0;height:2px;border-radius:2px;background:#38bdf8;opacity:0;animation:ld-wind 1.2s linear infinite}
@keyframes ld-hover{50%{transform:translateY(-6px)}}
@keyframes ld-spin{to{transform:rotate(360deg)}}
@keyframes ld-wind{from{transform:translateX(0);opacity:.7}to{transform:translateX(-340px);opacity:0}}
@media (prefers-reduced-motion:reduce){.ld-car,.ld-wheel,.ld-line{animation:none}}
`;

export function LoadingCar3D({ text, fraction, error }: { text: string; fraction: number; error?: string }) {
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-8 overflow-hidden bg-[#04060a] px-6 select-none">
      <style>{CSS}</style>
      <div className="font-orbitron text-lg font-bold tracking-[0.08em] text-white sm:text-2xl">SUPERCAR LOADING BAY</div>
      <div className="relative w-full max-w-sm">
        {[22, 48, 74].map((top, i) => (
          <span key={top} className="ld-line" style={{ top: `${top}%`, width: 40 + i * 14, animationDelay: `${i * 0.35}s` }} />
        ))}
        <svg viewBox="0 0 240 90" className="ld-car relative w-full" aria-hidden="true">
          <path d="M14 62 L22 46 L72 38 L104 20 Q128 14 154 24 L184 40 L224 50 L230 64 L214 68 L30 68 Z" fill="#38bdf8" />
          <path d="M86 37 L108 24 Q126 19 146 27 L164 39 Z" fill="#04060a" />
          <path d="M18 46 L8 30 L38 43 Z" fill="#fcd34d" />
          {[62, 184].map((x) => (
            <g key={x} className="ld-wheel">
              <circle cx={x} cy="68" r="15" fill="#04060a" stroke="#e0f2fe" strokeWidth="4" />
              <path d={`M${x - 11} 68H${x + 11}M${x} 57V79`} stroke="#e0f2fe" strokeWidth="3" />
            </g>
          ))}
        </svg>
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-2 flex justify-between font-rajdhani text-sm font-bold text-sky-200">
          <span>{text}</span>
          <span>{Math.round(f * 100)}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full origin-left bg-sky-400 transition-transform duration-300" style={{ transform: `scaleX(${f})` }} />
        </div>
        {error && <div className="mt-3 text-center text-xs text-red-300">{error}</div>}
      </div>
    </div>
  );
}
