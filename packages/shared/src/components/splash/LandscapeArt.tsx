/**
 * Layered vector landscape for the Moonlight splash: far/near mountains, a pagoda on a wooded headland,
 * a far shore of lamps and the lake. All shapes are opaque below the ridge so the moon can rise from behind them.
 * ViewBox is 1000×560 and bottom-anchored; CSS (splash.css) scales/shifts it for landscape vs portrait.
 */
const LAMPS = [418, 452, 480, 519, 548, 583, 612, 640, 668, 702, 735].map((x, i) => ({ x, hue: i % 3 === 0 ? "#ff9ad8" : "#ffb77a", d: (i * 0.37) % 2.4 }));
const RIPPLES = Array.from({ length: 22 }, (_, i) => ({ x: (i * 173) % 1000, y: 470 + ((i * 29) % 84), w: 30 + ((i * 53) % 90), o: 0.05 + ((i * 7) % 5) * 0.012 }));
const GLINTS = Array.from({ length: 22 }, (_, i) => { const k = i / 21; return { y: 459 + k * 90 + ((i * 7) % 3), w: 14 + k * 90 + ((i * 37) % 30), dx: ((i * 53) % 40) - 20, d: (i * 0.31) % 2.4, o: 0.6 - k * 0.3 }; });

const FAR = "M0 430 L60 412 L120 396 L190 410 L250 380 L330 352 L405 392 L470 405 L540 392 L610 372 L690 346 L760 380 L830 398 L910 372 L1000 396 L1000 560 L0 560Z";
const NEAR = "M0 452 L90 436 L170 426 L260 440 L350 424 L440 440 L540 444 L640 430 L720 438 L1000 440 L1000 560 L0 560Z";

export function LandscapeArt() {
  return (
    <svg className="kz-land" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMax meet" aria-hidden focusable="false">
      <defs>
        <linearGradient id="kzs-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#37268e" /><stop offset="1" stopColor="#1f1666" /></linearGradient>
        <linearGradient id="kzs-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#241a6a" /><stop offset="1" stopColor="#150f45" /></linearGradient>
        <linearGradient id="kzs-lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4b2c9f" /><stop offset=".35" stopColor="#2c1c82" /><stop offset="1" stopColor="#120c3a" /></linearGradient>
        <radialGradient id="kzs-rim" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#d9c4ff" stopOpacity=".55" /><stop offset=".5" stopColor="#a98bff" stopOpacity=".2" /><stop offset="1" stopColor="#a98bff" stopOpacity="0" /></radialGradient>
        <radialGradient id="kzs-col" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#e9dcff" stopOpacity=".5" /><stop offset="1" stopColor="#a98bff" stopOpacity="0" /></radialGradient>
        <linearGradient id="kzs-roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b1250" /><stop offset="1" stopColor="#0b0730" /></linearGradient>
        <clipPath id="kzs-clip-far"><path d={FAR} /></clipPath>
      </defs>

      {/* far mountains, with moonlit rim that fades in as the moon rises */}
      <path d={FAR} fill="url(#kzs-far)" />
      <g clipPath="url(#kzs-clip-far)"><g className="kz-shift kz-rim"><ellipse cx="500" cy="395" rx="420" ry="150" fill="url(#kzs-rim)" /></g></g>
      <path d="M0 448 C200 430 380 442 560 432 C760 422 880 438 1000 430 L1000 470 L0 470Z" fill="#3a2a96" opacity=".35" />
      <path d={NEAR} fill="url(#kzs-near)" />

      {/* lake */}
      <rect y="456" width="1000" height="104" fill="url(#kzs-lake)" />
      {RIPPLES.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height="1.2" rx=".6" fill="#b9a2ff" opacity={r.o} />)}

      {/* far shore lamps + reflections */}
      <path d="M380 456 C470 448 560 452 640 449 C700 447 760 451 800 450 L800 458 L380 458Z" fill="#0f0a36" />
      <g className="kz-lamps">
        {LAMPS.map((l, i) => (
          <g key={i} style={{ animationDelay: `calc(var(--t-lampsIn) + ${l.d}s)` }} className="kz-lamp">
            <circle cx={l.x} cy="452" r="1.7" fill={l.hue} />
            <rect x={l.x - 0.8} y="458" width="1.6" height={10 + (i % 4) * 4} rx=".8" fill={l.hue} opacity=".45" />
          </g>
        ))}
      </g>

      {/* moon column on the water */}
      <g className="kz-shift kz-glints">
        <ellipse cx="500" cy="496" rx="90" ry="62" fill="url(#kzs-col)" opacity=".7" />
        {GLINTS.map((g, i) => (
          <rect key={i} className="kz-glint" x={500 - g.w / 2 + g.dx * (0.3 + 0.7 * (g.y - 459) / 90)} y={g.y} width={g.w} height="1.6" rx=".8" fill="#f0e4ff" opacity={g.o} style={{ animationDelay: `${g.d}s` }} />
        ))}
      </g>

      {/* wooded headland + pagoda */}
      <g fill="#070425">
        <path d="M640 458 C690 452 730 440 770 428 C800 420 840 424 880 418 C930 414 970 420 1000 416 L1000 470 L640 470Z" />
        {[[700, 446, 20], [728, 436, 24], [760, 428, 18], [905, 410, 30], [945, 404, 26], [975, 408, 30], [870, 416, 20], [992, 396, 22]].map(([x, y, r], i) => <ellipse key={i} cx={x} cy={y} rx={r} ry={r * 0.8} />)}
      </g>
      <g className="kz-pagoda">
        <g fill="#070425">
          <rect x="826" y="404" width="34" height="30" /><rect x="831" y="360" width="24" height="26" /><rect x="835" y="322" width="16" height="24" /><rect x="839" y="292" width="8" height="22" />
          <rect x="842.6" y="252" width="1.6" height="44" />
          {/* upturned tier roofs */}
          <path d="M796 406 Q820 404 843 391 Q866 404 890 406 Q870 411 843 411 Q816 411 796 406Z" />
          <path d="M806 364 Q826 362 843 350 Q860 362 880 364 Q862 368 843 368 Q824 368 806 364Z" />
          <path d="M815 324 Q830 322 843 312 Q856 322 871 324 Q858 327 843 327 Q828 327 815 324Z" />
          <path d="M824 292 Q834 290 843 282 Q852 290 862 292 Q852 295 843 295 Q834 295 824 292Z" />
          <path d="M840 262 L843 246 L846 262Z" />
          <rect x="816" y="432" width="54" height="26" />
        </g>
        {[[833, 410], [851, 410], [838, 368], [848, 368], [840, 330], [845, 330]].map(([x, y], i) => <rect key={i} x={x} y={y} width="3.6" height="6.4" fill="#ffb27a" className="kz-window" style={{ animationDelay: `calc(var(--t-lampsIn) + ${i * 0.2}s)` }} />)}
        {[[836, 458], [850, 458]].map(([x, y], i) => <rect key={i} x={x} y={y} width="2.4" height="26" fill="#ffb27a" opacity=".22" />)}
      </g>
    </svg>
  );
}
