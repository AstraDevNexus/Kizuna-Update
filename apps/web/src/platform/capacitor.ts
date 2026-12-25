import { App } from "@capacitor/app";
import { registerPlugin } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { PushNotifications } from "@capacitor/push-notifications";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Share } from "@capacitor/share";
import { setPlatform } from "@kizuna/shared";

const CHANNEL = "messages";
// Implemented natively in KizunaKeyVaultPlugin.java (registered in MainActivity).
const Capture = registerPlugin<{ start(): Promise<{ screenshots: boolean; recordings: boolean }>; stop(): Promise<void>; addListener(e: "capture", cb: (d: { kind: "screenshot" | "recording" }) => void): Promise<{ remove(): Promise<void> }> }>("KizunaCapture");
const CallAudio = registerPlugin<{ begin(o: { speaker: boolean }): Promise<void>; setSpeaker(o: { on: boolean }): Promise<void>; end(): Promise<void> }>("KizunaCallAudio");
let captureHandle: { remove(): Promise<void> } | null = null;
const KeyVault = registerPlugin<{ getKey(): Promise<{ key: string }>; reset(): Promise<void> }>("KizunaKeyVault");

/** Android adapter (Capacitor). Loaded only when running inside the native shell. */
export async function registerCapacitor() {
  // Lock-screen privacy: "private" visibility hides content on the lock screen.
  try { await LocalNotifications.createChannel({ id: CHANNEL, name: "Messages", description: "New message alerts", importance: 4, visibility: 0, vibration: true }); } catch { /* channel may already exist */ }

  // One long-lived pair of listeners (adding new ones on every register() would pile up duplicates).
  type RegResult = { ok: true; token: string; platform: "android" } | { ok: false; message: string };
  let regWaiter: ((r: RegResult) => void) | null = null;
  const tokenSubs = new Set<(t: string) => void>();
  void PushNotifications.addListener("registration", (t) => { if (regWaiter) { const w = regWaiter; regWaiter = null; w({ ok: true, token: t.value, platform: "android" }); } else tokenSubs.forEach((f) => f(t.value)); });
  void PushNotifications.addListener("registrationError", (err) => { if (regWaiter) { const w = regWaiter; regWaiter = null; w({ ok: false, message: `Android couldn’t register for push${err.error ? `: ${err.error}` : "."} This build may be missing google-services.json, or Google Play services is unavailable.` }); } });

  /** One channel per chosen tone (+ vibration): its sound is a bundled file in res/raw. Channels no longer in use are removed. */
  const syncChannels = async (s: { on: boolean; vib: boolean; tones: string[] }) => {
    const wanted = new Map<string, { tone: string }>();
    for (const t of new Set(s.on ? s.tones : ["none"])) wanted.set(`k_${t}_${s.vib ? "v" : "n"}`, { tone: t });
    try { const have = (await PushNotifications.listChannels()).channels; for (const c of have) if (c.id.startsWith("k_") && !wanted.has(c.id)) await PushNotifications.deleteChannel({ id: c.id }); } catch { /* listing is best-effort */ }
    for (const [id, { tone }] of wanted) {
      const label = ({ chime: "Chime", pop: "Pop", bell: "Bell", drop: "Water drop", soft: "Soft", none: "Silent" } as Record<string, string>)[tone] ?? tone;
      try { await PushNotifications.createChannel({ id, name: `Messages · ${label}${s.vib ? "" : " (no vibration)"}`, description: "New message alerts", importance: tone === "none" ? 2 : 4, visibility: 0, vibration: s.vib && tone !== "none", ...(tone === "none" ? {} : { sound: `kz_${tone}` }) }); } catch { /* exists */ }
    }
  };

  let tap: ((path: string) => void) | null = null;
  let pending: string | null = null; // a tap that launched the app before the router was ready
  void LocalNotifications.addListener("localNotificationActionPerformed", (e) => {
    const path = (e.notification.extra as { path?: string } | undefined)?.path;
    if (!path || !path.startsWith("/")) return;
    if (tap) tap(path); else pending = path;
  });

  // Remote push: tapping a push notification opens the conversation it was about.
  void PushNotifications.addListener("pushNotificationActionPerformed", (e) => {
    const path = (e.notification.data as { path?: string } | undefined)?.path;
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
    callAudio: { begin: (speaker) => CallAudio.begin({ speaker }), setSpeaker: (on) => CallAudio.setSpeaker({ on }), end: () => CallAudio.end().catch(() => {}) },
    capture: {
      start: async (cb) => { await captureHandle?.remove().catch(() => {}); captureHandle = await Capture.addListener("capture", (d) => cb(d.kind)); return Capture.start(); },
      stop: async () => { await captureHandle?.remove().catch(() => {}); captureHandle = null; await Capture.stop().catch(() => {}); },
    },
    keyVault: {
      label: "Android Keystore",
      getKey: async () => (await KeyVault.getKey()).key,
      reset: async () => { await KeyVault.reset(); },
    },
    push: {
      isSupported: async () => true,
      permission: async () => { try { const p = (await PushNotifications.checkPermissions()).receive; return p === "granted" ? "granted" : p === "denied" ? "denied" : "prompt"; } catch { return "unsupported"; } },
      register: async () => {
        try {
          let p = await PushNotifications.checkPermissions();
          if (p.receive === "prompt" || p.receive === "prompt-with-rationale") p = await PushNotifications.requestPermissions();
          if (p.receive !== "granted") return { ok: false as const, message: "Notifications are blocked for Kizuna. Open Android Settings › Apps › Kizuna › Notifications and allow them." };
          try { await PushNotifications.createChannel({ id: CHANNEL, name: "Messages", description: "New message alerts", importance: 4, visibility: 0, vibration: true }); } catch { /* exists */ }
          return await new Promise<{ ok: true; token: string; platform: "android" } | { ok: false; message: string }>((resolve) => {
            const timer = setTimeout(() => { regWaiter = null; resolve({ ok: false, message: "Android didn’t return a push token. Check your internet connection and that this build includes google-services.json." }); }, 20000);
            regWaiter = (r) => { clearTimeout(timer); resolve(r); };
            void PushNotifications.register();
          });
        } catch (err) { return { ok: false as const, message: err instanceof Error ? err.message : "Couldn’t register for push." }; }
      },
      onReceive: (cb) => {
        const h = PushNotifications.addListener("pushNotificationReceived", (n) => cb((n.data ?? {}) as Record<string, string>));
        return () => { void h.then((x) => x.remove()); };
      },
      onToken: (cb) => { tokenSubs.add(cb); return () => { tokenSubs.delete(cb); }; },
      syncChannels,
      unregister: async () => { try { await PushNotifications.unregister(); } catch { /* ignore */ } },
    },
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
