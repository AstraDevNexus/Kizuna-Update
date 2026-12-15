import { useEffect, useMemo, useRef, useState } from "react";
import emblem from "../../assets/kizuna-emblem.webp";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "./splash.css";
import { cssVars, RING, T } from "./timeline";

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
 * Startup intro. Plays once per launch. While `ready` is false it runs the sequence and then rests on the
 * final moonlit scene with ambient motion; once `ready` is true it dissolves, but never before T.minShow so the whole intro is seen.
 */
export function MoonlightSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const reduced = usePrefersReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const mountedAt = useRef(performance.now());
  const vars = useMemo(cssVars, []);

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
      <div className="kz-sheen" />
      <svg className="kz-wisps" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path d="M-5 78 C 20 55, 45 95, 70 70 S 105 60, 110 66" /><path d="M-5 86 C 25 66, 50 100, 78 78 S 104 74, 110 78" /><path d="M-5 20 C 15 35, 30 5, 55 22 S 90 10, 110 24" />
      </svg>

      <div className="kz-emblem-wrap">
        <div className="kz-emblem">
          <div className="kz-halo" />
          <div className="kz-bloom" />
          <svg className="kz-ring" viewBox="0 0 640 640" aria-hidden>
            <defs><linearGradient id="kzs-ringg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#8d92a0" /><stop offset=".5" stopColor="#f4f5f8" /><stop offset="1" stopColor="#b9bdc9" /></linearGradient></defs>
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
        </div>
      </div>

      <div className="kz-loader" aria-hidden><i className="kz-bar"><b /></i><span className="kz-conn">Connecting with your friends…</span></div>
    </div>
  );
}
