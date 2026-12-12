import { getPlatform } from "./platform";
import { APP_VERSION } from "../version";

/** "owner/repo" or a github.com URL. Set VITE_UPDATE_REPO to point the app at your releases. */
const raw = (import.meta.env.VITE_UPDATE_REPO as string | undefined)?.trim() ?? "";
export const updateRepo = (() => { const m = raw.replace(/\.git$/, "").match(/^(?:https:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+)\/?$/); return m ? `${m[1]}/${m[2]}` : ""; })();
export const updatesConfigured = updateRepo !== "";

export interface ReleaseInfo { version: string; name: string; notes: string; page: string; assetUrl?: string; assetName?: string; sha256?: string; published?: string }
export type UpdateResult = { state: "current"; version: string } | { state: "available"; release: ReleaseInfo } | { state: "error"; message: string } | { state: "unconfigured" };

/** Numeric semver compare (ignores a leading v and any -prerelease/+build tail). >0 if a is newer. */
export function compareVersions(a: string, b: string) {
  const n = (v: string) => v.replace(/^v/i, "").split(/[-+]/)[0].split(".").map((x) => parseInt(x, 10) || 0);
  const x = n(a), y = n(b);
  for (let i = 0; i < Math.max(x.length, y.length, 3); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d; }
  return 0;
}

interface GhAsset { name: string; browser_download_url: string }
function pickAsset(assets: GhAsset[]): GhAsset | undefined {
  const plat = getPlatform().name;
  if (plat === "android") return assets.find((a) => /\.apk$/i.test(a.name));
  if (plat === "desktop") return assets.find((a) => /setup.*\.exe$/i.test(a.name)) ?? assets.find((a) => /\.exe$/i.test(a.name));
  return undefined;
}

export async function checkForUpdate(signal?: AbortSignal): Promise<UpdateResult> {
  if (!updatesConfigured) return { state: "unconfigured" };
  try {
    const res = await fetch(`https://api.github.com/repos/${updateRepo}/releases/latest`, { headers: { Accept: "application/vnd.github+json" }, signal });
    if (res.status === 404) return { state: "error", message: "No published release was found for this app yet." };
    if (res.status === 403 || res.status === 429) return { state: "error", message: "GitHub is limiting requests right now. Try again in a little while." };
    if (!res.ok) return { state: "error", message: `Couldn’t check for updates (error ${res.status}).` };
    const r = await res.json() as { tag_name?: string; name?: string; body?: string; html_url?: string; published_at?: string; draft?: boolean; prerelease?: boolean; assets?: GhAsset[] };
    if (!r.tag_name || r.draft || r.prerelease) return { state: "current", version: APP_VERSION };
    if (compareVersions(r.tag_name, APP_VERSION) <= 0) return { state: "current", version: APP_VERSION };
    const assets = r.assets ?? []; const asset = pickAsset(assets);
    let sha256: string | undefined;
    const sums = assets.find((a) => /^sha256sums?(\.txt)?$/i.test(a.name));
    if (asset && sums) { try { const t = await (await fetch(sums.browser_download_url, { signal })).text(); sha256 = t.split("\n").map((l) => l.trim().split(/\s+\*?/)).find((p) => p[1] === asset.name)?.[0]; } catch { /* checksum is informational */ } }
    const page = typeof r.html_url === "string" && r.html_url.startsWith(`https://github.com/${updateRepo}/`) ? r.html_url : `https://github.com/${updateRepo}/releases`;
    return { state: "available", release: { version: r.tag_name.replace(/^v/i, ""), name: r.name || r.tag_name, notes: (r.body ?? "").slice(0, 4000), page, assetUrl: asset?.browser_download_url, assetName: asset?.name, sha256, published: r.published_at } };
  } catch (e) { if ((e as Error).name === "AbortError") return { state: "current", version: APP_VERSION }; return { state: "error", message: "Couldn’t reach GitHub. Check your connection." }; }
}

const KEY = "kizuna.update.dismissed";
export const dismissedVersion = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const dismissVersion = (v: string) => { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } };

/** Hands the download to the system browser / package installer — the user always confirms the install; nothing is installed silently. */
export async function openRelease(r: ReleaseInfo) { const p = getPlatform(); return (await p.openExternal?.(r.assetUrl ?? r.page)) ?? false; }
