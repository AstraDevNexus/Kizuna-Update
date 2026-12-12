/** Procedural sakura branch (deterministic, so it looks identical every launch). Anchored to a screen corner by CSS. */
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type P = [number, number];
const bez = (p0: P, p1: P, p2: P, p3: P, t: number): P => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; };

const LIMBS: { c: [P, P, P, P]; w: number; n: number }[] = [
  { c: [[-30, 30], [140, 20], [260, 100], [420, 118]], w: 7, n: 30 },
  { c: [[150, 38], [190, 110], [200, 170], [250, 240]], w: 4, n: 16 },
  { c: [[300, 100], [340, 60], [400, 40], [470, 52]], w: 3, n: 12 },
  { c: [[40, 28], [60, 90], [40, 140], [70, 200]], w: 3.5, n: 12 },
];
const KINDS = ["a", "b", "c"] as const;
const R = rng(7);
const blossoms = LIMBS.flatMap((l) => Array.from({ length: l.n }, (_, i) => {
  const [x, y] = bez(...l.c, (i + 0.5) / l.n);
  return { x: x + (R() - 0.5) * 46, y: y + (R() - 0.2) * 40, s: 0.5 + R() * 0.9, r: R() * 360, k: KINDS[Math.floor(R() * 3)] };
}));
const buds = Array.from({ length: 16 }, () => { const l = LIMBS[Math.floor(R() * LIMBS.length)]; const [x, y] = bez(...l.c, R()); return { x: x + (R() - 0.5) * 40, y: y + R() * 30, r: 2 + R() * 3 }; });

export function SakuraBranch({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 480 280" aria-hidden focusable="false">
      <defs>
        {(["a", "b", "c"] as const).map((k, i) => (
          <radialGradient key={k} id={`kzs-bl-${k}`} cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor={["#e9c6ff", "#cfa0ff", "#9d6af2"][i]} /><stop offset=".6" stopColor={["#c78cff", "#a870f5", "#7a49d6"][i]} /><stop offset="1" stopColor={["#9559e8", "#7b4ad8", "#5a32b4"][i]} />
          </radialGradient>
        ))}
        {(["a", "b", "c"] as const).map((k) => (
          <g key={k} id={`kzs-flower-${k}`}>
            {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-9" rx="6.4" ry="9.2" fill={`url(#kzs-bl-${k})`} transform={`rotate(${a})`} />)}
            <circle r="2.6" fill="#f8e9ff" opacity=".75" />
          </g>
        ))}
      </defs>
      <g stroke="#150c3d" strokeLinecap="round" fill="none">
        {LIMBS.map((l, i) => <path key={i} d={`M${l.c[0]} C${l.c[1]} ${l.c[2]} ${l.c[3]}`} strokeWidth={l.w} />)}
      </g>
      {buds.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={b.r} fill="#8a52e6" opacity=".85" />)}
      {blossoms.map((b, i) => <use key={i} href={`#kzs-flower-${b.k}`} transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.r.toFixed(0)}) scale(${b.s.toFixed(2)})`} opacity={0.85 + (i % 3) * 0.05} />)}
    </svg>
  );
}
