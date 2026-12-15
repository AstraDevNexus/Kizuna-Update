/**
 * Moonlight Awakening — master timeline (seconds from mount).
 * Every CSS animation delay and every particle event reads from this one table (CSS gets them as custom
 * properties on the splash root), so the canvas petals and the CSS scenes can never drift out of step.
 */
export const T = {
  ringIn: 0.35, ringDur: 1.1,
  logoIn: 0.2, logoDur: 0.9,
  bloom: 0.5,
  word: 1.0, tag: 1.5, sub: 1.5, loader: 1.1,
  // The intro plays to the end of the reveal before dissolving, even if the app is ready sooner.
  minShow: 2.6,
} as const;

/** Where the emblem sits, as a fraction of the screen height, and the sizes derived from the viewport. */
export const LAYOUT = { centreY: 0.345 };

/** Emblem geometry in the 640px source image's own coordinate space (fitted to the current logo). */
export const RING = { cx: 324.0, cy: 273.7, rx: 308.1, ry: 133.5, rot: -24.2 }; // re-fitted to the current flower-and-ring logo

export const cssVars = () => Object.fromEntries(Object.entries(T).map(([k, v]) => [`--t-${k}`, `${v}s`])) as Record<string, string>;
