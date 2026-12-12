import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Share } from "@capacitor/share";
import { setPlatform } from "@kizuna/shared";

const CHANNEL = "messages";

/** Android adapter (Capacitor). Loaded only when running inside the native shell. */
export async function registerCapacitor() {
  // Lock-screen privacy: "private" visibility hides content on the lock screen.
  try { await LocalNotifications.createChannel({ id: CHANNEL, name: "Messages", description: "New message alerts", importance: 4, visibility: 0, vibration: true }); } catch { /* channel may already exist */ }

  let tap: ((path: string) => void) | null = null;
  let pending: string | null = null; // a tap that launched the app before the router was ready
  void LocalNotifications.addListener("localNotificationActionPerformed", (e) => {
    const path = (e.notification.extra as { path?: string } | undefined)?.path;
    if (!path || !path.startsWith("/")) return;
    if (tap) tap(path); else pending = path;
  });

  const ensurePermission = async () => {
    let p = await LocalNotifications.checkPermissions();
    if (p.display === "prompt" || p.display === "prompt-with-rationale") p = await LocalNotifications.requestPermissions();
    return p.display === "granted";
  };

  setPlatform({
    name: "android",
    prepareNotifications: async () => { try { await ensurePermission(); } catch { /* ignore */ } },
    // Android has no "Save as" dialog for a webview: write the file to the app cache and open the system share sheet,
    // where "Save to device / Files / Drive" are offered. The user confirms where it goes.
    openExternal: async (url) => { try { await Browser.open({ url }); return true; } catch { return false; } },
    saveFile: async (name, blob) => {
      try {
        const safe = name.replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 120) || "file";
        const data = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
        const f = await Filesystem.writeFile({ path: `downloads/${safe}`, data, directory: Directory.Cache, recursive: true });
        await Share.share({ title: safe, url: f.uri, dialogTitle: "Save or open" });
        return { ok: true };
      } catch (e) {
        const m = e instanceof Error ? e.message : "";
        return /cancel/i.test(m) ? { ok: false, cancelled: true, message: "Save cancelled." } : { ok: false, message: `Couldn’t save the file${m ? `: ${m}` : "."}` };
      }
    },
    notificationPermission: async () => {
      try { const p = (await LocalNotifications.checkPermissions()).display; return p === "granted" ? "granted" : p === "denied" ? "denied" : "prompt"; } catch { return "unsupported"; }
    },
    notify: async (title, body, opts) => {
      try {
        if (!(await ensurePermission())) return { ok: false, reason: "denied", message: "Notifications are blocked for Kizuna. Open Android Settings › Apps › Kizuna › Notifications and allow them." };
        await LocalNotifications.schedule({ notifications: [{ id: Math.floor(Math.random() * 2_000_000_000), title, body: body ?? "", channelId: CHANNEL, extra: { path: opts?.path } }] });
        return { ok: true };
      } catch (e) { return { ok: false, reason: "error", message: `Android couldn’t show the notification${e instanceof Error ? `: ${e.message}` : "."}` }; }
    },
    // Calendar reminders are scheduled with Android's alarm service, so they fire even when Kizuna is closed.
    // (Inexact alarms: they may arrive a few minutes late; exact timing would need a special permission.)
    scheduleReminders: async (group, items) => {
      try {
        const pending = await LocalNotifications.getPending();
        const ours = pending.notifications.filter((n) => { const x = n.extra as { kind?: string; group?: string } | undefined; return x?.kind === "reminder" && x.group === group; });
        if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
        if (!items.length || !(await ensurePermission())) return;
        await LocalNotifications.schedule({ notifications: items.slice(0, 40).map((i) => ({
          id: i.id, title: i.title, body: i.body, channelId: CHANNEL,
          schedule: { at: new Date(i.at), allowWhileIdle: true }, extra: { kind: "reminder", group, path: i.path ?? "/calendar" },
        })) });
      } catch { /* best-effort */ }
    },
    onBack: (handler) => {
      const h = App.addListener("backButton", () => { if (!handler()) void App.minimizeApp(); });
      return () => { void h.then((x) => x.remove()); };
    },
    onNotificationOpen: (cb) => {
      tap = cb;
      if (pending) { cb(pending); pending = null; }
      return () => { if (tap === cb) tap = null; };
    },
  });
}
