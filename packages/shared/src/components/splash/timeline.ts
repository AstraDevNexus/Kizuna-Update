/**
 * Moonlight Awakening — master timeline (seconds from mount).
 * Every CSS animation delay and every particle event reads from this one table (CSS gets them as custom
 * properties on the splash root), so the canvas petals and the CSS scenes can never drift out of step.
 */
export const T = {
  // Scene 1 — Nightfall
  landIn: 0.15, landDur: 1.05,
  branchIn: 0.7, branchDur: 1.5,
  lampsIn: 1.1,
  // Scene 2 — Moonrise
  moonRise: 1.25, moonRiseDur: 2.5,
  moonlightIn: 1.3, moonlightDur: 2.4,
  cloudsIn: 1.2, cloudsDur: 1.8,
  glintsIn: 2.1, glintsDur: 1.5,
  // Scene 3 — Sakura wind
  petalsIn: 2.1, petalsFull: 3.8,
  // Scene 4 — Logo awakening
  gather: 3.5, heroDur: 1.35, heroStagger: 0.045,
  moonOut: 4.3, moonOutDur: 0.9,
  ringIn: 4.5, ringDur: 1.15,
  logoIn: 4.95, logoDur: 0.95,
  bloom: 5.0,
  // Scene 5 — Kizuna reveal
  word: 5.35, tag: 5.9, sub: 6.4, loader: 5.7,
  // The intro always plays to the end of the reveal before dissolving, even if the app is ready sooner.
  minShow: 7.2,
} as const;

/** Where the emblem sits, as a fraction of the screen height, and the sizes derived from the viewport. */
export const LAYOUT = { centreY: 0.345 };

/** Emblem geometry in the 640px source image's own coordinate space (fitted to the supplied logo). */
export const RING = { cx: 388.3 * (640 / 768), cy: 371.5 * (640 / 768), rx: 390.6 * (640 / 768), ry: 122.4 * (640 / 768), rot: -29.07 };

export const cssVars = () => Object.fromEntries(Object.entries(T).map(([k, v]) => [`--t-${k}`, `${v}s`])) as Record<string, string>;
