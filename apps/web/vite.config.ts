import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Opt-in Content-Security-Policy for the web and Android builds:  KIZUNA_CSP=1 npm run android:sync
 * (The Windows app already ships a CSP in tauri.conf.json.) Off by default until you've confirmed a build with your own Firebase/Cloudinary.
 */
const CSP = [
  "default-src 'self'", "script-src 'self' https://*.daily.co", "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
  "img-src 'self' data: blob: https://res.cloudinary.com", "media-src 'self' blob: https://res.cloudinary.com",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebasedatabase.app wss://*.firebasedatabase.app https://api.cloudinary.com https://*.vercel.app https://*.daily.co wss://*.daily.co https://*.wss.daily.co wss://*.wss.daily.co",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-src https://*.daily.co", "worker-src 'self' blob:",
].join("; ");
const cspPlugin = (): Plugin => ({
  name: "kizuna-csp", apply: "build",
  transformIndexHtml: (html) => (process.env.KIZUNA_CSP === "1" ? html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`) : html),
});

export default defineConfig({
  plugins: [react(), cspPlugin()],
  server: { port: 5173, host: true },
  build: { target: "es2022" },
});
