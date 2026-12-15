const c = (n) => `rgb(var(--${n}) / <alpha-value>)`;
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}", "../../packages/shared/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        night: { 950: c("night-950"), 900: c("night-900"), 800: c("night-800"), 700: c("night-700") },
        lav: { 200: c("lav-200"), 300: c("lav-300"), 400: c("lav-400"), 500: c("lav-500"), 600: c("lav-600") },
        ink: { DEFAULT: c("ink"), soft: c("ink-soft"), mute: c("ink-mute") },
        ok: c("ok"), warn: c("warn"), busy: c("busy"),
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "sans-serif"],
        brand: ["Caveat", "Segoe Script", "cursive"],
      },
      // Text sizes follow --font-scale (set when a custom app font has its own size). Only text grows: spacing, icons and layout stay put.
      fontSize: Object.fromEntries(Object.entries({
        xs: [0.75, 1], sm: [0.875, 1.25], base: [1, 1.5], lg: [1.125, 1.75], xl: [1.25, 1.75], "2xl": [1.5, 2], "3xl": [1.875, 2.25],
        "4xl": [2.25, 2.5], "5xl": [3, 1], "6xl": [3.75, 1], "7xl": [4.5, 1], "8xl": [6, 1], "9xl": [8, 1],
        kz10: [0.625, 0.9], kz11: [0.6875, 1], kz15: [0.9375, 1.4], kz32: [2, 1.15],
      }).map(([k, [f, l]]) => [k, [`calc(${f}rem * var(--font-scale, 1))`, `calc(${l}rem * var(--font-scale, 1))`]])),
      borderRadius: { card: "1.25rem" },
    },
  },
  plugins: [],
};
