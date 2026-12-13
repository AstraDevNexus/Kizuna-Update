import { useCallback, useEffect, useState } from "react";
import { KeyRound, ShieldCheck, ShieldAlert } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useAuth } from "../contexts/AuthContext";
import { backupKeys, initE2EE, keyProtection, listDevices, myDeviceId, resetThisDevice, restoreKeys, safetyNumber, untrustDevice, verifyDevice, type RemoteDevice } from "../services/e2ee";
import { getPlatform } from "../services/platform";
import { toast } from "./Toast";

const group = (n: string) => n.replace(/\s/g, "").replace(/(.{5})/g, "$1 ").trim();
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

/** One device row: shows the safety number to compare with the other person, and verifies only when asked. */
function DeviceRow({ d, mine, onChange }: { d: RemoteDevice; mine: boolean; onChange(): void }) {
  const [open, setOpen] = useState(false); const [shown, setShown] = useState<{ key: string; n: string } | null>(null); const [busy, setBusy] = useState(false);
  const isThis = mine && d.deviceId === myDeviceId();
  // The number on screen always belongs to the key it was computed from; "verify" is only offered when that key is the device's current one.
  useEffect(() => { if (!open || isThis || shown?.key === d.identityKey) return; let off = false; safetyNumber(d).then((n) => !off && setShown({ key: d.identityKey, n })).catch(() => !off && setShown({ key: d.identityKey, n: "" })); return () => { off = true; }; }, [open, d, isThis, shown]);
  const num = shown?.key === d.identityKey ? shown.n : "";
  const act = async (f: () => Promise<void>, ok: string) => { setBusy(true); try { await f(); toast(ok, "success"); onChange(); } catch (e) { toast(errText(e), "error"); } finally { setBusy(false); } };
  const status = isThis ? "Yours" : d.keyChanged ? "Key changed" : d.verified ? "Verified" : "Not verified";
  return (
    <li className="rounded-xl border border-lav-400/15 p-3 text-sm">
      <div className="flex items-center gap-2">
        {d.verified || isThis ? <ShieldCheck className="h-4 w-4 text-ok" aria-hidden /> : <ShieldAlert className="h-4 w-4 text-busy" aria-hidden />}
        <span className="min-w-0 flex-1 truncate">{d.name ?? d.platform}{isThis ? " (this device)" : ""}</span>
        <span className={`text-xs ${d.keyChanged ? "text-busy" : "text-ink-mute"}`}>{status}</span>
        {!isThis && <button className="rounded-lg px-2 py-1 text-xs text-lav-300 hover:bg-lav-500/15" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Hide" : d.keyChanged ? "Review" : d.verified ? "Details" : "Verify"}</button>}
      </div>
      {open && !isThis && (
        <div className="mt-2 space-y-2">
          {d.keyChanged && <p className="text-xs text-busy" role="alert">This device is now using a different key than the one you verified. Messages aren’t sent to it. It could be a reinstall, or someone replacing the device. Check with them before trusting the new key.</p>}
          <p className="text-xs text-ink-mute">Compare this number with the one on {mine ? "that device" : "their device"} (in person or over a call you trust). Only verify if they match exactly.</p>
          <p className="select-all break-words rounded-lg bg-black/20 p-2 font-mono text-sm tracking-wide">{num ? group(num) : shown?.key === d.identityKey ? "Couldn’t work out the number." : "Working out the number…"}</p>
          {d.verified
            ? <button disabled={busy} className="rounded-lg border border-busy/40 px-3 py-1.5 text-xs text-busy" onClick={() => void act(() => untrustDevice(d), "No longer trusted.")}>Stop trusting this device</button>
            : <button disabled={busy || !num} className="rounded-lg bg-lav-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50" onClick={() => void act(() => verifyDevice(d), "Device verified.")}>{d.keyChanged ? "The numbers match: trust the new key" : "The numbers match: verify"}</button>}
        </div>
      )}
    </li>
  );
}

export function DevicesFor({ uid, name, mine, onChange }: { uid: string; name: string; mine: boolean; onChange?(): void }) {
  const [list, setList] = useState<RemoteDevice[] | null>(null); const [err, setErr] = useState("");
  const load = useCallback(() => { listDevices(uid).then((l) => { setList(l); setErr(""); onChange?.(); }).catch((e) => setErr(errText(e))); }, [uid, onChange]);
  useEffect(() => { load(); }, [load]);
  return (
    <div>
      <h3 className="mb-1 text-sm font-medium">{name}</h3>
      {err && <p className="text-xs text-busy" role="alert">{err.includes("permission") ? "Couldn’t read devices. The newest security rules probably aren’t deployed yet." : err}</p>}
      {list && list.length === 0 && <p className="text-xs text-ink-mute">No devices registered yet. They appear once this person opens the updated app.</p>}
      <ul className="space-y-2">{list?.map((d) => <DeviceRow key={d.deviceId} d={d} mine={mine} onChange={load} />)}</ul>
    </div>
  );
}

export function SecurityPanel() {
  const { members, me, isLive } = useApp(); const { user } = useAuth(); const uid = user?.uid ?? "";
  const [ready, setReady] = useState<"loading" | "ok" | string>("loading");
  const [pass, setPass] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!isLive || !uid) return; initE2EE(uid).then(() => setReady("ok")).catch((e) => setReady(errText(e))); }, [isLive, uid]);
  if (!isLive) return null;

  const saveBackup = async () => {
    setBusy(true);
    try {
      const file = await backupKeys(pass); const r = await getPlatform().saveFile?.("kizuna-keys.kizunabackup", new Blob([file], { type: "application/json" }));
      if (r && "cancelled" in r && r.cancelled) return; toast("Backup saved. Keep it and the passphrase somewhere safe; without both it can’t be restored.", "success"); setPass("");
    } catch (e) { toast(errText(e), "error"); } finally { setBusy(false); }
  };
  const restore = async (f: File | undefined) => {
    if (!f) return; setBusy(true);
    try { await restoreKeys(await f.text(), pass); toast("Keys restored on this device.", "success"); setPass(""); } catch (e) { toast(errText(e), "error"); } finally { setBusy(false); }
  };
  const others = members.filter((m) => m.id !== me.id);

  return (
    <section className="glass rounded-card p-5" aria-labelledby="sec-h">
      <h2 id="sec-h" className="mb-1 flex items-center gap-2 font-medium text-lav-300"><KeyRound className="h-4 w-4" />Encryption &amp; devices</h2>
      <p className="mb-3 text-xs text-ink-mute">Encrypted chats are new and haven’t been independently reviewed yet. They only apply to messages sent after you turn them on, and only for one-to-one chats for now. Older messages stay as they were.</p>
      {ready === "loading" && <p className="text-sm text-ink-mute">Setting up this device…</p>}
      {ready !== "loading" && ready !== "ok" && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-busy">{ready}</p>
          <p className="text-xs text-ink-mute">If your keys can’t be opened (for example after restoring a phone), you can restore a backup, or reset encryption on this device. Resetting makes this device a new, unverified one and old encrypted messages stay unreadable here.</p>
          <button className="rounded-lg border border-busy/40 px-3 py-1.5 text-xs text-busy" onClick={() => { if (confirm("Reset encryption on this device? Old encrypted messages will stay unreadable here unless you restore a backup.")) void resetThisDevice(uid).then(() => { setReady("loading"); return initE2EE(uid); }).then(() => setReady("ok")).catch((e) => setReady(errText(e))); }}>Reset encryption on this device</button>
        </div>
      )}
      {ready === "ok" && <p className="mb-3 text-xs text-ink-mute">Keys on this device are protected by: {keyProtection() || "this device"}.</p>}
      {ready === "ok" && (
        <div className="space-y-5">
          <DevicesFor uid={uid} name="Your devices" mine />
          {others.map((m) => <DevicesFor key={m.id} uid={m.id} name={m.name} mine={false} />)}
          <div className="space-y-2 border-t border-lav-400/15 pt-4">
            <h3 className="text-sm font-medium">Key backup</h3>
            <p className="text-xs text-ink-mute">Without a backup, losing this device means losing access to its encrypted history. The file is locked with your passphrase; Kizuna never receives it.</p>
            <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Passphrase (at least 10 characters)" autoComplete="new-password" aria-label="Backup passphrase"
              className="w-full rounded-xl border border-lav-400/20 bg-transparent px-3 py-2 text-sm" />
            <div className="flex flex-wrap gap-2">
              <button disabled={busy || pass.length < 10} onClick={() => void saveBackup()} className="rounded-lg bg-lav-500 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">Save backup</button>
              <label className={`cursor-pointer rounded-lg border border-lav-400/30 px-3 py-1.5 text-sm ${busy || pass.length < 1 ? "pointer-events-none opacity-50" : ""}`}>Restore from file
                <input type="file" accept=".kizunabackup,application/json" className="sr-only" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
