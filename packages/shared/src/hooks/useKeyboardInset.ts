import { useEffect } from "react";

/**
 * Keeps the composer above the on-screen keyboard.
 * If the web view itself shrinks when the keyboard opens (the normal case), nothing is added.
 * If the keyboard instead covers the page (edge-to-edge Android, some keyboards), the covered height is exposed as --kb
 * and the page pads itself by that much, so the message box never ends up hidden or with a gap above the keyboard.
 */
export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport; if (!vv) return;
    const root = document.documentElement; let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const covered = Math.max(0, Math.round(root.clientHeight - vv.height - vv.offsetTop));
        const kb = covered > 80 ? covered : 0; // small differences are browser chrome, not a keyboard
        root.style.setProperty("--kb", `${kb}px`); root.dataset.keyboard = kb > 0 ? "open" : "closed";
        if (kb > 0) (document.activeElement as HTMLElement | null)?.scrollIntoView?.({ block: "nearest" });
      });
    };
    vv.addEventListener("resize", update); vv.addEventListener("scroll", update); update();
    return () => { vv.removeEventListener("resize", update); vv.removeEventListener("scroll", update); cancelAnimationFrame(raf); };
  }, []);
}
