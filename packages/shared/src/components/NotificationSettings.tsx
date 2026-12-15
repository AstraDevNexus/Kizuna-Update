import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useAuth } from "../contexts/AuthContext";
import { getPlatform, type NotifyPermission } from "../services/platform";
import { disablePush, enablePush, pushStatus, sendPush, type PushStatus } from "../services/push";
import { toast } from "./Toast";

const PERM_TEXT: Record<NotifyPermission, string> = {
  granted: "Allowed", denied: "Blocked: enable notifications for Kizuna in your system settings", prompt: "Not asked yet: turn on below to be asked", unsupported: "Not available on this device",
};
const PUSH_TEXT: Record<PushStatus, string> = {
  on: "On for this device", off: "Off for this device", denied: "Blocked by the system", unsupported: "Not available here", unconfigured: "Not set up in this build",
};

function Switch({ label, hint, on, onChange, disabled }: { label: string; hint?: string; on: boolean; onChange(v: boolean): void; disabled?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-2 ${disabled ? "opacity-50" : ""}`}>
      <span className="min-w-0 text-sm"><span className="block">{label}</span>{hint && <span className="block text-xs text-ink-mute">{hint}</span>}</span>
      <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-lav-500" : "bg-night-700"}`}>
        <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
      </button>
    </div>
  );
}

export function NotificationSettings() {
  const { prefs, updatePrefs, chats, isLive, toggleMute } = useApp(); const { user } = useAuth();
  const uid = user?.uid ?? "";
  const plat = getPlatform();
  const [perm, setPerm] = useState<NotifyPermission | null>(null); const [push, setPush] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const refresh = useCallback(async () => { setPerm((await plat.notificationPermission?.()) ?? "unsupported"); setPush(await pushStatus()); }, [plat]);
  useEffect(() => { void refresh(); }, [refresh]);
  if (!plat.notify) return null;
  const save = (p: Parameters<typeof updatePrefs>[0]) => void updatePrefs(p).catch(() => toast("Couldn’t save that setting.", "error"));
  const muted = chats.filter((c) => prefs.muted[c.id] === true);

  const turnOn = async () => {
    setBusy("push"); setMsg(null);
    const r = await enablePush(uid); await refresh(); setBusy("");
    if (r.ok) { save({ enabled: true }); setMsg({ ok: true, text: "Push is on for this device." }); } else setMsg({ ok: false, text: r.message });
  };
  const turnOff = async () => { setBusy("push"); await disablePush(uid); await refresh(); setBusy(""); setMsg({ ok: true, text: "Push is off for this device." }); };

  // A success is reported only when something really arrived or the system really showed it.
  const test = async () => {
    setBusy("test"); setMsg(null);
    try {
      if (push === "on" && plat.push) {
        let got = false; const off = plat.push.onReceive((d) => { if ((d.tag ?? "").startsWith("test-")) got = true; });
        const r = await sendPush({ type: "test" });
        if (!r.ok) { setMsg({ ok: false, text: r.message }); return; }
        if (r.attempted === 0) { setMsg({ ok: false, text: "No device is registered for push. Turn push on first." }); return; }
        for (let i = 0; i < 30 && !got; i++) await new Promise((res) => setTimeout(res, 500));
        off();
        if (got) { setMsg({ ok: true, text: "Delivered: this device received the push from Firebase." }); toast("Test push delivered", "success"); }
        else setMsg({ ok: false, text: `Firebase accepted it for ${r.accepted} of ${r.attempted} device(s), but it hasn't reached this device. Check the system settings and your connection, then try again.` });
      } else {
        const r = await plat.notify!("Kizuna", "This is a test notification. Together, always.", { path: "/settings" });
        if (r.ok) setMsg({ ok: true, text: plat.push ? "Shown by your system (local test). Turn push on to receive messages when Kizuna is closed." : "Shown by your system. On this device Kizuna notifies you while it is running." });
        else setMsg({ ok: false, text: r.message });
      }
    } finally { setBusy(""); void refresh(); }
  };

  const pushHelp = push === "unsupported" && plat.name === "desktop"
    ? "Windows has no push channel for Kizuna. You get notifications while Kizuna is running; closing the window keeps it running in the tray so they keep coming (use Quit in the tray menu to stop)."
    : push === "unconfigured" ? "This build wasn’t given a push service address, so only local notifications work."
    : push === "unsupported" ? "This browser can’t receive push." : "";

  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-2 flex items-center gap-2 font-medium text-lav-300"><Bell className="h-4 w-4" />Notifications</h2>
      <p className="mb-1 text-sm text-ink-soft">System permission: <span className={perm === "denied" ? "text-busy" : perm === "granted" ? "text-ok" : ""}>{perm ? PERM_TEXT[perm] : "Checking…"}</span></p>
      <p className="mb-2 text-sm text-ink-soft">Push on this device: <span className={push === "on" ? "text-ok" : ""}>{push ? PUSH_TEXT[push] : "Checking…"}</span></p>
      {pushHelp && <p className="mb-2 text-xs text-ink-mute">{pushHelp}</p>}
      {push && plat.push && (push === "off" || push === "on" || push === "denied") && (
        <button disabled={busy !== ""} onClick={() => void (push === "on" ? turnOff() : turnOn())} className="mb-3 flex items-center gap-2 rounded-xl border border-lav-400/30 px-4 py-2 text-sm disabled:opacity-60">
          {push === "on" ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}{busy === "push" ? "Working…" : push === "on" ? "Turn push off on this device" : "Turn on push on this device"}
        </button>)}
      {isLive && (
        <div className="divide-y divide-lav-400/10 border-y border-lav-400/10">
          <Switch label="Notifications" hint="Master switch for all your devices" on={prefs.enabled} onChange={(v) => save({ enabled: v })} />
          <Switch label="Direct messages" on={prefs.messages} disabled={!prefs.enabled} onChange={(v) => save({ messages: v })} />
          <Switch label="Group messages" on={prefs.groups} disabled={!prefs.enabled} onChange={(v) => save({ groups: v })} />
          <Switch label="Contact requests" on={prefs.contacts} disabled={!prefs.enabled} onChange={(v) => save({ contacts: v })} />
          <Switch label="Mentions & group invitations" hint="@yourname in a group (not in encrypted chats), and being added to a group" on={prefs.mentions} disabled={!prefs.enabled} onChange={(v) => save({ mentions: v })} />
          {plat.name === "android" && <p className="mt-2 rounded-lg bg-black/20 p-3 text-xs text-ink-mute">Late or missing alerts? Android may be restricting Kizuna to save battery. Open Android Settings → Apps → Kizuna → Battery and choose “Unrestricted”, and keep Notifications allowed. Android can’t guarantee instant delivery when Battery Saver or Data Saver is strict.</p>}
        </div>)}
      <label className="my-3 block text-sm"><span className="mb-1 block text-ink-soft">What notifications reveal</span>
        <select value={prefs.preview} onChange={(e) => save({ preview: e.target.value as "hidden" | "sender" | "full" })} className="glass-soft h-11 w-full rounded-xl px-3 outline-none">
          <option value="hidden">Nothing, just “New message” (default)</option>
          <option value="sender">Who sent it</option>
          <option value="full">Who sent it and the text</option>
        </select></label>
      {isLive && muted.length > 0 && (
        <div className="mb-3"><p className="mb-1 text-sm text-ink-soft">Muted chats</p>
          <ul className="space-y-1">{muted.map((c) => <li key={c.id} className="flex items-center justify-between text-sm"><span className="truncate">{c.title}</span><button className="text-lav-300 underline" onClick={() => void toggleMute(c.id)}>Unmute</button></li>)}</ul></div>)}
      <button disabled={busy !== "" || perm === "unsupported"} className="rounded-xl bg-lav-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-60" onClick={() => void test()}>{busy === "test" ? "Waiting for delivery…" : "Send test notification"}</button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-ok" : "text-busy"}`}>{msg.text}</p>}
    </section>
  );
}
