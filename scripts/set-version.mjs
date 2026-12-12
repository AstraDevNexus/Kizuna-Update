#!/usr/bin/env node
// Usage:  node scripts/set-version.mjs 1.0.0      (set everywhere)
//         node scripts/set-version.mjs --check    (report whether everything agrees)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url))); // always run from the repo root, wherever it is launched

const files = {
  pkgs: ["package.json", "apps/web/package.json", "apps/desktop/package.json", "apps/android/package.json", "packages/shared/package.json"],
  tauri: "apps/desktop/src-tauri/tauri.conf.json", cargo: "apps/desktop/src-tauri/Cargo.toml",
  gradle: "apps/android/android/app/build.gradle", ts: "packages/shared/src/version.ts",
};
const read = (f) => readFileSync(f, "utf8");
const found = () => {
  const v = {};
  for (const f of files.pkgs) v[f] = JSON.parse(read(f)).version;
  v[files.tauri] = JSON.parse(read(files.tauri)).version;
  v[files.cargo] = /^version\s*=\s*"([^"]+)"/m.exec(read(files.cargo))?.[1];
  v[files.ts] = /APP_VERSION\s*=\s*"([^"]+)"/.exec(read(files.ts))?.[1];
  if (existsSync(files.gradle)) v[files.gradle] = /versionName\s+"([^"]+)"/.exec(read(files.gradle))?.[1];
  return v;
};

export function versionReport() {
  const v = found(); const set = new Set(Object.values(v));
  return { versions: v, inSync: set.size === 1, version: [...set][0] };
}

const arg = process.argv[2];
if (process.argv[1].endsWith("set-version.mjs")) {
  if (arg === "--check") {
    const r = versionReport(); console.log(r.versions); console.log(r.inSync ? `All in sync: ${r.version}` : "VERSIONS DIFFER"); process.exit(r.inSync ? 0 : 1);
  }
  if (!/^\d+\.\d+\.\d+$/.test(arg ?? "")) { console.error("Give a version like 1.2.3"); process.exit(2); }
  const [maj, min, pat] = arg.split(".").map(Number);
  const code = maj * 10000 + min * 100 + pat; // Android versionCode must only ever go up
  for (const f of files.pkgs) { const j = JSON.parse(read(f)); j.version = arg; writeFileSync(f, JSON.stringify(j, null, 2) + "\n"); }
  const t = JSON.parse(read(files.tauri)); t.version = arg; writeFileSync(files.tauri, JSON.stringify(t, null, 2) + "\n");
  writeFileSync(files.cargo, read(files.cargo).replace(/^version\s*=\s*"[^"]+"/m, `version = "${arg}"`));
  writeFileSync(files.ts, `export const APP_VERSION = "${arg}";\n`);
  if (existsSync(files.gradle)) writeFileSync(files.gradle, read(files.gradle).replace(/versionCode\s+\d+/, `versionCode ${code}`).replace(/versionName\s+"[^"]*"/, `versionName "${arg}"`));
  console.log(`Version set to ${arg} (Android versionCode ${code}).`); 
}
