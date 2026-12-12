import { useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { APP_VERSION } from "../version";
import { checkForUpdate, dismissedVersion, dismissVersion, openRelease, updatesConfigured, type UpdateResult } from "../services/updates";
import { getPlatform } from "../services/platform";
import { toast } from "./Toast";

/** Settings card: manual check, release notes, and "Later" that remembers the version you skipped. */
export function UpdateCard() {
  const [res, setRes] = useState<UpdateResult | null>(null); const [busy, setBusy] = useState(false);
  const [skipped, setSkipped] = useState(dismissedVersion());
  const check = async () => { setBusy(true); setRes(await checkForUpdate()); setBusy(false); };
  useEffect(() => { if (updatesConfigured) void check(); }, []);
  const rel = res?.state === "available" ? res.release : null;
  const hidden = rel && skipped === rel.version;
  return (
    <section className="glass rounded-card p-5">
      <div className="mb-2 flex items-center justify-between"><h2 className="flex items-center gap-2 font-medium text-lav-300"><RefreshCw className="h-4 w-4" />Updates</h2>
        <button onClick={() => { setSkipped(null); void check(); }} disabled={busy || !updatesConfigured} className="rounded-lg bg-lav-500/20 px-3 py-1 text-sm hover:bg-lav-500/30 disabled:opacity-50">{busy ? "Checking…" : "Check for updates"}</button></div>
      <p className="text-sm text-ink-soft" role="status">
        {!updatesConfigured ? "Update checks aren’t set up for this build (no release repository is configured)."
          : res?.state === "current" ? `You’re on the latest version (${APP_VERSION}).`
          : res?.state === "error" ? res.message
          : rel && hidden ? `Version ${rel.version} is available. You chose to skip it for now.`
          : rel ? `Version ${rel.version} is available — you have ${APP_VERSION}.` : "Checking…"}
      </p>
      {rel && !hidden && (
        <div className="mt-3 space-y-3">
          {rel.notes && <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-black/20 p-3 text-xs text-ink-soft">{rel.notes}</pre>}
          {rel.sha256 && <p className="break-all text-xs text-ink-mute">SHA-256 of {rel.assetName}: <code>{rel.sha256}</code></p>}
          <div className="flex gap-2">
            {getPlatform().name === "web"
              ? <button className="flex items-center gap-2 rounded-xl bg-lav-500 px-4 py-2 text-sm font-medium text-white" onClick={() => window.location.reload()}><RefreshCw className="h-4 w-4" />Reload to update</button>
              : <button className="flex items-center gap-2 rounded-xl bg-lav-500 px-4 py-2 text-sm font-medium text-white" onClick={() => void openRelease(rel).then((ok) => !ok && toast("Couldn’t open the download page.", "error"))}><Download className="h-4 w-4" />{rel.assetUrl ? "Download update" : "View release"}</button>}
            <button className="rounded-xl border border-lav-400/30 px-4 py-2 text-sm" onClick={() => { dismissVersion(rel.version); setSkipped(rel.version); }}>Later</button>
          </div>
          <p className="text-xs text-ink-mute">Kizuna hands the file to your system to install; it never installs anything silently. Only update from releases you trust.</p>
        </div>)}
    </section>
  );
}
