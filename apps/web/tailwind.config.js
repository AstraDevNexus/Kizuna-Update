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
      borderRadius: { card: "1.25rem" },
    },
  },
  plugins: [],
};
