import logoLarge from "../assets/kizuna-logo.png";
import logoSmall from "../assets/kizuna-logo-sm.png";
import { cx } from "../utils";

const stars = Array.from({ length: 46 }, (_, i) => ({ x: (i * 197) % 1600, y: (i * 83) % 420, r: 0.8 + ((i * 7) % 3) * 0.5, o: 0.3 + ((i * 13) % 6) / 10 }));
const blossoms = [[60,70,120],[190,40,110],[320,110,90],[-10,230,110],[120,300,90],[1500,60,130],[1390,30,100],[1590,210,100],[1450,170,80],[260,20,70]];

/** Decorative moonlit sakura night scene. Original vector art; sits behind everything. */
export function NightScene({ className, dim = 0.0 }: { className?: string; dim?: number }) {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className={cx("absolute inset-0 h-full w-full", className)} aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="rgb(var(--night-950))" /><stop offset=".55" stopColor="rgb(var(--night-800))" /><stop offset="1" stopColor="#5a2f8f" />
        </linearGradient>
        <radialGradient id="moon" cx=".5" cy=".5" r=".5"><stop offset=".55" stopColor="#f6eaff" /><stop offset="1" stopColor="#f6eaff" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sky)" />
      {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />)}
      <circle cx="1080" cy="130" r="90" fill="url(#moon)" opacity=".5" />
      <circle cx="1080" cy="130" r="46" fill="#f6eaff" />
      <path d="M0 640 L180 520 L330 610 L520 480 L720 600 L930 500 L1130 610 L1340 510 L1600 620 L1600 900 L0 900Z" fill="#2a1f66" opacity=".8" />
      <path d="M0 720 L200 640 L420 700 L640 630 L900 710 L1180 640 L1400 700 L1600 650 L1600 900 L0 900Z" fill="#1d1650" />
      <g fill="#150f3a">
        <rect x="1230" y="470" width="14" height="190" /><rect x="1300" y="470" width="14" height="190" />
        {[[1190,640,150],[1215,590,110],[1235,545,82],[1255,505,56]].map(([x,y,w],i) => (
          <path key={i} d={`M${x} ${y} L${x + w / 2 + 40} ${y - 18} L${x + w + 60} ${y}Z`} />
        ))}
        <rect x="1245" y="640" width="130" height="20" /><rect x="1255" y="595" width="104" height="20" /><rect x="1268" y="550" width="80" height="18" />
      </g>
      {[[1262,655],[1290,655],[1325,655],[1285,610],[1310,610]].map(([x,y],i) => <rect key={i} x={x} y={y} width="8" height="12" fill="#ffb066" opacity=".75" />)}
      <rect y="800" width="1600" height="100" fill="#20174f" opacity=".7" />
      {blossoms.map(([x, y, r], i) => (
        <g key={i} opacity=".85">
          <circle cx={x} cy={y} r={r} fill="#8a4fd8" /><circle cx={x + r * .5} cy={y + r * .3} r={r * .7} fill="#b080ee" /><circle cx={x - r * .4} cy={y + r * .5} r={r * .6} fill="#6c3cc0" />
        </g>
      ))}
      <rect width="1600" height="900" fill="#0c0a24" opacity={dim} />
    </svg>
  );
}

export function ToriiArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" className={cx("h-full w-full", className)} role="img" aria-label="Torii gate at sunset (placeholder image)">
      <defs><linearGradient id="tsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5b3aa8" /><stop offset=".6" stopColor="#e8789a" /><stop offset="1" stopColor="#ffb86b" /></linearGradient></defs>
      <rect width="400" height="220" fill="url(#tsky)" />
      <path d="M0 140 L70 110 L140 138 L220 104 L310 140 L400 118 L400 150 L0 150Z" fill="#43297f" />
      <rect y="150" width="400" height="70" fill="#6a3e9c" />
      <rect y="150" width="400" height="70" fill="#ffb86b" opacity=".18" />
      <g fill="#d6403b"><rect x="168" y="82" width="9" height="76" /><rect x="223" y="82" width="9" height="76" /><rect x="152" y="70" width="96" height="9" rx="3" /><rect x="162" y="90" width="76" height="6" /></g>
      <g fill="#d6403b" opacity=".3"><rect x="168" y="160" width="9" height="40" /><rect x="223" y="160" width="9" height="40" /></g>
      {[[40,40,34],[20,80,28],[350,50,38],[380,100,28],[320,30,22]].map(([x,y,r],i) => <circle key={i} cx={x} cy={y} r={r} fill="#b678f0" opacity=".9" />)}
    </svg>
  );
}

export function Petals({ count = 9 }: { count?: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="petal" style={{ left: `${(i * 37 + 8) % 100}%`, animationDuration: `${14 + (i % 5) * 3}s`, animationDelay: `${-i * 2.3}s` }} />
      ))}
    </div>
  );
}

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <img src={size > 96 ? logoLarge : logoSmall} width={size} height={size} alt="" draggable={false} aria-hidden
      className="select-none object-contain drop-shadow-[0_0_8px_rgb(var(--lav-400)/0.35)]" />
  );
}
