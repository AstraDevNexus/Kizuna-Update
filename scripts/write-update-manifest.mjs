#!/usr/bin/env node
// Run AFTER you have published the GitHub release and attached its files:
//   npm run update:manifest -- 1.0.1 "Short note shown in the app"
// It writes update.json at the repo root. Commit and push that file; the app reads it (no GitHub API limits).
// Expected file names on the release:  Kizuna-<version>.apk   and   Kizuna_<version>_x64-setup.exe
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

const version = process.argv[2]; const notes = process.argv[3] ?? "";
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) { console.error('Usage: npm run update:manifest -- 1.0.1 "optional note"'); process.exit(2); }
let repo = process.env.VITE_UPDATE_REPO ?? "";
if (!repo && existsSync("apps/web/.env.local")) repo = /^VITE_UPDATE_REPO=(.+)$/m.exec(readFileSync("apps/web/.env.local", "utf8"))?.[1]?.trim() ?? "";
if (!repo) { try { repo = execSync("git config --get remote.origin.url", { encoding: "utf8" }).trim(); } catch { /* none */ } }
repo = repo.replace(/\.git$/, "").replace(/^https:\/\/github\.com\//, "").replace(/^git@github\.com:/, "");
if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { console.error("Couldn't work out the repository (set VITE_UPDATE_REPO=owner/repo in apps/web/.env.local)."); process.exit(2); }
const base = `https://github.com/${repo}/releases/download/v${version}`;
const manifest = { version, name: `Kizuna ${version}`, notes, page: `https://github.com/${repo}/releases/tag/v${version}`, android: `${base}/Kizuna-${version}.apk`, desktop: `${base}/Kizuna_${version}_x64-setup.exe` };
writeFileSync("update.json", JSON.stringify(manifest, null, 2) + "\n");
console.log(`Wrote update.json for ${repo} v${version}. Commit and push it.`);
