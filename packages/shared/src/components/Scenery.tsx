import logoLarge from "../assets/kizuna-logo.png";
import logoSmall from "../assets/kizuna-logo-sm.png";
import { cx } from "../utils";


/** Decorative moonlit sakura night scene. Original vector art; sits behind everything. */
/** Plain obsidian backdrop with a faint silver sheen (the old scenery was retired in the black-and-silver redesign). */
export function NightScene({ className }: { className?: string; dim?: number }) {
  return <div className={cx("absolute inset-0", className)} style={{ background: "radial-gradient(ellipse at 30% 0%, rgb(34 34 40) 0%, rgb(12 12 15) 55%, rgb(6 6 8) 100%)" }} aria-hidden />;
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

export function Petals(_: { count?: number }) { return null; }

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <img src={size > 96 ? logoLarge : logoSmall} width={size} height={size} alt="" draggable={false} aria-hidden
      className="select-none object-contain drop-shadow-[0_0_8px_rgb(var(--lav-400)/0.35)]" />
  );
}
