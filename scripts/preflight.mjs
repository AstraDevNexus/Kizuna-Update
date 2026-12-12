#!/usr/bin/env node
// Run before building a release:  npm run preflight        (add --skip-build to skip typecheck)
import { existsSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { versionReport } from "./set-version.mjs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url))); // always run from the repo root, wherever it is launched

const rows = []; const add = (level, name, detail = "") => rows.push({ level, name, detail });
const read = (f) => readFileSync(f, "utf8");
const run = (c) => { try { return { ok: true, out: execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) }; } catch (e) { return { ok: false, out: String(e.stdout ?? "") + String(e.stderr ?? "") }; } };

// 1. versions
const v = versionReport();
v.inSync ? add("ok", "Versions in sync", v.version) : add("fail", "Versions differ", JSON.stringify(v.versions)  + "  → run: npm run version -- X.Y.Z");

// 2. web config (baked into both the EXE and the APK at build time)
const required = ["VITE_FIREBASE_API_KEY", "VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_PROJECT_ID", "VITE_FIREBASE_APP_ID", "VITE_FIREBASE_DATABASE_URL", "VITE_CLOUDINARY_CLOUD_NAME", "VITE_CLOUDINARY_UPLOAD_PRESET"];
const envFile = "apps/web/.env.local";
if (!existsSync(envFile)) add("fail", "apps/web/.env.local missing", "Without it the app ships in demo mode. Copy apps/web/.env.example and fill it in.");
else {
  const env = Object.fromEntries(read(envFile).split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.split("=")[0], l.slice(l.indexOf("=") + 1).trim()]));
  const missing = required.filter((k) => !env[k]);
  missing.length ? add("fail", "Config values missing", missing.join(", ")) : add("ok", "Firebase + Cloudinary config present");
  if (env.VITE_USE_EMULATORS === "true") add("fail", "VITE_USE_EMULATORS=true", "A release must not point at the local emulators.");
  if (/SECRET/i.test(Object.keys(env).join(","))) add("fail", "A *_SECRET value is in .env.local", "Secrets must never be placed in front-end config.");
}

// 3. secrets in tracked files
const tracked = run("git ls-files").out.split("\n").filter(Boolean);
const bad = [];
for (const f of tracked) {
  if (/\.(jks|keystore)$|keystore\.properties$|service-account.*\.json$|(^|\/)\.env(\.local)?$/.test(f)) bad.push(`${f} (should not be tracked)`);
  else if (!/\.(png|ico|icns|jar|zip|woff2?)$/.test(f) && existsSync(f)) {
    const t = read(f);
    if (/-----BEGIN (RSA |EC )?PRIVATE KEY-----|"private_key"\s*:|CLOUDINARY_API_SECRET\s*=\s*\S|api_secret["']?\s*[:=]\s*["'][A-Za-z0-9_-]{10,}/.test(t) && !/preflight\.mjs$|SECURITY\.md$/.test(f)) bad.push(`${f} (looks like a secret)`);
  }
}
bad.length ? add("fail", "Possible secrets in git", bad.join("; ")) : add("ok", "No secrets or keystores tracked by git");

// 4. security rules sanity
try {
  const s = read("firebase/firestore.rules").replace(/'(?:\\.|[^'\\\n])*'/g, "''").replace(/\/\/[^\n]*/g, "");
  const st = []; const pair = { ")": "(", "]": "[", "}": "{" }; let ok = true;
  for (const c of s) { if ("([{".includes(c)) st.push(c); else if (")]}".includes(c)) { if (st.pop() !== pair[c]) { ok = false; break; } } }
  ok && !st.length ? add("ok", "firestore.rules brackets balanced", "(syntax is only fully checked by: npm run test:rules)") : add("fail", "firestore.rules has unbalanced brackets");
  JSON.parse(read("firebase/database.rules.json")); add("ok", "database.rules.json is valid JSON");
} catch (e) { add("fail", "Rules files unreadable", String(e.message)); }

// 5. desktop + android artefacts
try { JSON.parse(read("apps/desktop/src-tauri/tauri.conf.json")); add("ok", "tauri.conf.json valid"); } catch { add("fail", "tauri.conf.json invalid"); }
["apps/desktop/src-tauri/icons/icon.ico", "apps/android/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png"].forEach((f) => existsSync(f) ? add("ok", `Icon present: ${f.split("/").pop()}`) : add("fail", `Missing icon: ${f}`));
existsSync("apps/android/android/keystore.properties") ? add("ok", "Android keystore.properties found", "release APK will be signed") : add("warn", "No android/keystore.properties", "npm run android:release will produce an UNSIGNED apk (see RELEASE.md)");

// 6. typecheck
if (!process.argv.includes("--skip-build")) { const r = run("npm run typecheck"); r.ok ? add("ok", "TypeScript typecheck passes") : add("fail", "TypeScript errors", r.out.split("\n").filter((l) => /error/.test(l)).slice(0, 3).join(" | ")); }

const icon = { ok: "✓", warn: "!", fail: "✗" };
for (const r of rows) console.log(`${icon[r.level]} ${r.name}${r.detail ? `  — ${r.detail}` : ""}`);
const fails = rows.filter((r) => r.level === "fail").length, warns = rows.filter((r) => r.level === "warn").length;
console.log(`\n${fails ? `NOT READY: ${fails} problem(s)` : "READY"}${warns ? `, ${warns} warning(s)` : ""}`);
process.exit(fails ? 1 : 0);
