import type { LucideIcon } from "lucide-react";
import { Bell, Moon, Palette, ShieldCheck, Sun, Sunset } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Avatar } from "../components/Avatar";
import { UsernameContacts } from "../components/UsernameContacts";
import { InviteManager, PresenceSettings, ProfileSettings } from "../components/ProfileAdmin";
import { StatusPicker } from "../components/StatusPicker";
import { getPlatform, type NotifyPermission } from "../services/platform";
import { toast } from "../components/Toast";
import { UpdateCard } from "../components/UpdateCard";
import { APP_VERSION } from "../version";
import { useApp } from "../contexts/AppContext";
import { useIsDesktop } from "../hooks/useMediaQuery";
import type { ThemeName } from "../types";
import { cx } from "../utils";

export function PageFrame({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  const desktop = useIsDesktop();
  return (
    <div className={cx("scroll-y h-full", desktop ? "glass-soft rounded-2xl" : "bg-night-950")}>
      <div className="flex items-center justify-between gap-3 px-6 pb-2 pt-[max(1.5rem,env(safe-area-inset-top))]"><h1 className="text-2xl font-semibold">{title}</h1>{actions}</div>
      <div className="px-6 pb-8">{children}</div>
    </div>
  );
}

const THEMES: { id: ThemeName; label: string; icon: LucideIcon }[] = [
  { id: "midnight", label: "Midnight", icon: Moon }, { id: "violet", label: "Deep Violet", icon: Sunset }, { id: "day", label: "Sakura Day", icon: Sun },
];
export function SettingsPage() {
  const { theme, setTheme, me, isLive, notifyPreview, setNotifyPreview } = useApp();
  return (
    <PageFrame title="Settings">
      <div className="max-w-xl space-y-5">
        {isLive && <ProfileSettings />}
        {isLive && <UsernameContacts />}
        {isLive && <PresenceSettings />}
        {isLive && <InviteManager />}
        <section className="glass rounded-card p-5">
          <h2 className="mb-3 flex items-center gap-2 font-medium text-lav-300"><Palette className="h-4 w-4" />Theme</h2>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
            {THEMES.map(({ id, label, icon: Icon }) => (
              <button key={id} role="radio" aria-checked={theme === id} onClick={() => setTheme(id)}
                className={cx("flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm", theme === id ? "border-lav-400 bg-lav-500/20" : "border-lav-400/15 hover:bg-lav-500/10")}>
                <Icon className="h-5 w-5" />{label}
              </button>
            ))}
          </div>
        </section>
        <section className="glass relative z-20 rounded-card p-5">
          <h2 className="mb-3 font-medium text-lav-300">My status</h2>
          <div className="flex items-center gap-3"><Avatar size={44} spec={me.avatar} status={me.status} /><div className="flex-1"><StatusPicker direction="down" /></div></div>
        </section>
        <UpdateCard />
        <NotificationSettings notifyPreview={notifyPreview} setNotifyPreview={setNotifyPreview} />
        <section className="glass rounded-card p-5">
          <h2 className="mb-2 flex items-center gap-2 font-medium text-lav-300"><ShieldCheck className="h-4 w-4" />Privacy</h2>
          <p className="text-sm text-ink-soft">Kizuna uses no analytics or tracking. Access is limited to invited members through server-enforced security rules. Messages are protected in transit and at rest by Firebase, but are not end-to-end encrypted. </p>
        </section>
        <p className="text-center text-xs text-ink-mute">Kizuna {APP_VERSION}{isLive ? "" : " · demo data only"}</p>
      </div>
    </PageFrame>
  );
}

const PERM_TEXT: Record<NotifyPermission, string> = {
  granted: "Allowed", denied: "Blocked — enable notifications for Kizuna in your system settings", prompt: "Not asked yet — you’ll be asked when you send a test", unsupported: "Not supported on this device",
};
function NotificationSettings({ notifyPreview, setNotifyPreview }: { notifyPreview: "hidden" | "sender" | "full"; setNotifyPreview: (v: "hidden" | "sender" | "full") => void }) {
  const [perm, setPerm] = useState<NotifyPermission | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const refresh = useCallback(async () => { setPerm((await getPlatform().notificationPermission?.()) ?? "unsupported"); }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  if (!getPlatform().notify) return null;
  const test = async () => {
    setBusy(true); setErr("");
    const r = await getPlatform().notify!("Kizuna", "This is a test notification. Together, always.", { path: "/settings" });
    setBusy(false); void refresh();
    if (r.ok) toast("Test notification sent — check your notification area.", "success"); else { setErr(r.message); toast(r.message, "error"); }
  };
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-2 flex items-center gap-2 font-medium text-lav-300"><Bell className="h-4 w-4" />Notifications</h2>
      <p className="mb-3 text-sm text-ink-soft">Status: <span className={perm === "denied" ? "text-busy" : perm === "granted" ? "text-ok" : ""}>{perm ? PERM_TEXT[perm] : "Checking…"}</span></p>
      <label className="mb-3 block text-sm"><span className="mb-1 block text-ink-soft">What notifications reveal</span>
        <select value={notifyPreview} onChange={(e) => setNotifyPreview(e.target.value as "hidden" | "sender" | "full")} className="glass-soft h-11 w-full rounded-xl px-3 outline-none">
          <option value="hidden">Nothing — just “New message”</option>
          <option value="sender">Who sent it</option>
          <option value="full">Who sent it and the text</option>
        </select></label>
      <button disabled={busy || perm === "unsupported"} className="rounded-xl bg-lav-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-60" onClick={() => void test()}>{busy ? "Sending…" : "Send test notification"}</button>
      {err && <p role="alert" className="mt-2 text-sm text-busy">{err}</p>}
    </section>
  );
}
