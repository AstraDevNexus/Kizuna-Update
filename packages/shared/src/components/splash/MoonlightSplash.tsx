import { useEffect, useMemo, useRef, useState } from "react";
import emblem from "../../assets/kizuna-emblem.webp";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "./splash.css";
import { LandscapeArt } from "./LandscapeArt";
import { SakuraBranch } from "./SakuraBranch";
import { startPetalField } from "./petals";
import { cssVars, RING, T } from "./timeline";

const STARS = Array.from({ length: 36 }, (_, i) => ({ x: (i * 211) % 997 / 10, y: (i * 97) % 520 / 10, r: 0.6 + ((i * 7) % 3) * 0.35, d: (i * 0.41) % 4 }));
const CLOUDS = [
  { cls: "a", style: { top: "26%", width: "74%", height: "22%" } },
  { cls: "b", style: { top: "6%", width: "60%", height: "20%" } },
  { cls: "c", style: { top: "50%", width: "90%", height: "16%" } },
];

function usePrefersReducedMotion() {
  const [r, setR] = useState(() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const m = matchMedia("(prefers-reduced-motion: reduce)"), f = () => setR(m.matches);
    m.addEventListener("change", f); return () => m.removeEventListener("change", f);
  }, []);
  return r;
}

/**
 * "Moonlight Awakening" intro. Plays once per launch. While `ready` is false it runs the sequence and then rests on the
 * final moonlit scene with ambient motion; once `ready` is true it dissolves, but never before T.minShow so the whole intro is seen.
 */
export function MoonlightSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const emblemRef = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  const mountedAt = useRef(performance.now());
  const vars = useMemo(cssVars, []);

  useEffect(() => {
    const cv = canvasRef.current; if (!cv || reduced) return;
    const field = startPetalField(cv, () => {
      const el = emblemRef.current, c = cv.getBoundingClientRect(); if (!el) return null;
      const r = el.getBoundingClientRect(); return { cx: r.left - c.left + r.width / 2, cy: r.top - c.top + r.height / 2, size: r.width };
    });
    return () => field.stop();
  }, [reduced]);

  useEffect(() => {
    if (!ready) return;
    // hold until the reveal has finished (reduced motion shows a still scene, so it needn't wait)
    const wait = reduced ? 0 : Math.max(0, T.minShow * 1000 - (performance.now() - mountedAt.current));
    let done = 0;
    const id = window.setTimeout(() => { setLeaving(true); done = window.setTimeout(onDone, reduced ? 220 : 560); }, wait);
    return () => { window.clearTimeout(id); window.clearTimeout(done); };
  }, [ready, reduced, onDone]);

  return (
    <div className={`kz-splash${reduced ? " kz-reduced" : ""}${leaving ? " kz-leaving" : ""}`} style={vars as React.CSSProperties} role="status" aria-live="polite" aria-label="Loading Kizuna">
      <div className="kz-sky" />
      <svg className="kz-stars" viewBox="0 0 100 52" preserveAspectRatio="xMidYMid slice" aria-hidden>
        {STARS.map((s, i) => <circle key={i} className="kz-star" cx={s.x} cy={s.y} r={s.r * 0.25} fill="#efe6ff" style={{ animationDelay: `${s.d}s` }} />)}
      </svg>
      <div className="kz-moonlight" />

      <div className="kz-moon-rise">
        <div className="kz-moon-glow" />
        <div className="kz-moon-out">
          <svg className="kz-moon" viewBox="0 0 200 200" aria-hidden>
            <defs>
              <radialGradient id="kzs-moon" cx=".42" cy=".38" r=".7"><stop offset="0" stopColor="#fdf7ff" /><stop offset=".55" stopColor="#e7d4ff" /><stop offset="1" stopColor="#b894ff" /></radialGradient>
              <radialGradient id="kzs-limb" cx=".5" cy=".5" r=".5"><stop offset=".72" stopColor="#5a2fb0" stopOpacity="0" /><stop offset="1" stopColor="#4a2599" stopOpacity=".45" /></radialGradient>
              <radialGradient id="kzs-mare" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#8d68d6" stopOpacity=".5" /><stop offset=".6" stopColor="#9a76e0" stopOpacity=".22" /><stop offset="1" stopColor="#a98be8" stopOpacity="0" /></radialGradient>
              <clipPath id="kzs-moon-clip"><circle cx="100" cy="100" r="100" /></clipPath>
            </defs>
            <g clipPath="url(#kzs-moon-clip)">
              <circle cx="100" cy="100" r="100" fill="url(#kzs-moon)" />
              <g fill="url(#kzs-mare)">
                <ellipse cx="66" cy="66" rx="40" ry="30" /><ellipse cx="124" cy="60" rx="28" ry="34" /><ellipse cx="96" cy="116" rx="48" ry="34" /><ellipse cx="150" cy="122" rx="30" ry="40" /><ellipse cx="58" cy="142" rx="32" ry="24" /><ellipse cx="116" cy="160" rx="34" ry="20" />
              </g>
              <g fill="none" stroke="#b896f0" strokeWidth="1" opacity=".28">
                <circle cx="84" cy="48" r="7" /><circle cx="150" cy="86" r="9" /><circle cx="52" cy="104" r="6" /><circle cx="128" cy="140" r="8" /><circle cx="90" cy="86" r="4" /><circle cx="168" cy="132" r="5" />
              </g>
              <circle cx="100" cy="100" r="100" fill="url(#kzs-limb)" />
            </g>
          </svg>
        </div>
      </div>

      {CLOUDS.map((c) => <div key={c.cls} className={`kz-cloud kz-cloud-${c.cls}`} style={c.style}><i /></div>)}
      <LandscapeArt />
      <div className="kz-haze" />
      <SakuraBranch className="kz-branch kz-branch-l" />
      <SakuraBranch className="kz-branch kz-branch-r" />
      <canvas ref={canvasRef} className="kz-petals" aria-hidden />

      <div className="kz-emblem-wrap">
        <div className="kz-emblem" ref={emblemRef}>
          <div className="kz-halo" />
          <div className="kz-bloom" />
          <svg className="kz-ring" viewBox="0 0 640 640" aria-hidden>
            <defs><linearGradient id="kzs-ringg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#a98bff" /><stop offset=".5" stopColor="#f6ecff" /><stop offset="1" stopColor="#c9a8ff" /></linearGradient></defs>
            <g transform={`translate(${RING.cx} ${RING.cy}) rotate(${RING.rot})`}>
              <path className="kz-ring-glow" pathLength={1} d={`M${-RING.rx} 0 A${RING.rx} ${RING.ry} 0 1 0 ${RING.rx} 0 A${RING.rx} ${RING.ry} 0 1 0 ${-RING.rx} 0`} />
              <path className="kz-ring-line" pathLength={1} d={`M${-RING.rx} 0 A${RING.rx} ${RING.ry} 0 1 0 ${RING.rx} 0 A${RING.rx} ${RING.ry} 0 1 0 ${-RING.rx} 0`} />
            </g>
          </svg>
          <img className="kz-logo" src={emblem} alt="" draggable={false} decoding="async" />
        </div>
        <div className="kz-text">
          <h1 className="kz-word" aria-label="Kizuna">{"Kizuna".split("").map((ch, i) => <span key={i} aria-hidden style={{ animationDelay: `calc(var(--t-word) + ${i * 0.07}s)` }}>{ch}</span>)}</h1>
          <p className="kz-tag">Together, always.</p>
          <p className="kz-sub">A little world of our own.</p>
        </div>
      </div>

      <div className="kz-loader" aria-hidden><i className="kz-line l" /><i className="kz-dot" /><i className="kz-dot" /><i className="kz-dot" /><i className="kz-line r" /></div>
    </div>
  );
}
