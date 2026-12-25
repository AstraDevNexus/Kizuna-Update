import { webPush } from "./webpush";
/**
 * Platform adapter. Shared components talk only to this interface.
 * Desktop (Tauri) and Android (Capacitor) register real implementations at start-up.
 */
export interface PlatformAdapter {
  name: "web" | "desktop" | "android";
  windowControls?: { minimize(): void; toggleMaximize(): void; close(): void };
  /** Show a native notification and report what really happened (never resolves ok when nothing was shown). `path` is the in-app route a tap should open (Android). */
  notify?(title: string, body?: string, opts?: { path?: string }): Promise<NotifyResult>;
  /** Save a downloaded file to the device (native Save dialog on desktop, share sheet on Android). */
  saveFile?(name: string, blob: Blob): Promise<SaveResult>;
  /** Open an https link in the system browser. */
  openExternal?(url: string): Promise<boolean>;
  /** Current notification permission, without prompting. */
  notificationPermission?(): Promise<NotifyPermission>;
  /** Replace the scheduled reminders of one group (e.g. "calendar", "capsules"); they fire even when the app is closed on Android. */
  scheduleReminders?(group: string, items: { id: number; title: string; body: string; at: number; path?: string }[]): Promise<void>;
  /** Ask for notification permission up-front (Android 13+ shows a system prompt). */
  prepareNotifications?(): Promise<void>;
  /** Hardware/gesture back. Return true if the handler consumed it; false lets the app minimise. */
  onBack?(handler: () => boolean): () => void;
  /** Remote push (FCM). Absent where the OS has no push channel for this app (Windows desktop). */
  push?: PushAdapter;
  /** OS-protected storage for the key that seals the encryption keys (Android Keystore / Windows Credential Manager). Absent in the browser. */
  keyVault?: { label: string; getKey(): Promise<string>; reset(): Promise<void> };
  /** Reports screenshots (Android 14+) and screen recordings (Android 15+) of this app. Absent where the OS gives no such signal. */
  capture?: { start(cb: (kind: "screenshot" | "recording") => void): Promise<{ screenshots: boolean; recordings: boolean }>; stop(): Promise<void> };
  /** Android only: puts the phone in call-audio mode and switches loudspeaker/earpiece; always call end() when the call is over. */
  callAudio?: { begin(speaker: boolean): Promise<void>; setSpeaker(on: boolean): Promise<void>; end(): Promise<void> };
  /** Called with an in-app route when the user taps a notification. */
  onNotificationOpen?(cb: (path: string) => void): () => void;
}
export interface PushAdapter {
  isSupported(): Promise<boolean>;
  permission(): Promise<NotifyPermission>;
  /** Asks permission if needed and returns this device's FCM token. */
  register(): Promise<{ ok: true; token: string; platform: "web" | "android" } | { ok: false; message: string }>;
  unregister(): Promise<void>;
  /** Fires when a push arrives while Kizuna is in the foreground (used to prove a test push really reached this device). */
  onReceive(cb: (data: Record<string, string>) => void): () => void;
  /** The push token changed (Android rotates them). Not every platform reports this. */
  onToken?(cb: (token: string) => void): () => void;
  /** Android: make the notification channels (sound/vibration) match the person's choices. */
  syncChannels?(s: { on: boolean; vib: boolean; tones: string[] }): Promise<void>;
}
export type SaveResult = { ok: true; where?: string } | { ok: false; cancelled?: boolean; message: string };
export type NotifyPermission = "granted" | "denied" | "prompt" | "unsupported";
export type NotifyResult = { ok: true } | { ok: false; reason: "denied" | "unsupported" | "error"; message: string };

/** Browser fallback so the web build behaves honestly too (desktop/Android replace this at start-up). */
const webAdapter: PlatformAdapter = {
  name: "web",
  push: webPush,
  onNotificationOpen: (cb) => {
    if (!("serviceWorker" in navigator)) return () => {};
    const h = (e: MessageEvent) => { const d = e.data as { type?: string; path?: string } | null; if (d?.type === "kizuna-open" && typeof d.path === "string" && d.path.startsWith("/")) cb(d.path); };
    navigator.serviceWorker.addEventListener("message", h);
    return () => navigator.serviceWorker.removeEventListener("message", h);
  },
  openExternal: async (url) => { const w = window.open(url, "_blank", "noopener,noreferrer"); return !!w; },
  saveFile: async (name, blob) => {
    try {
      const url = URL.createObjectURL(blob); const a = document.createElement("a");
      a.href = url; a.download = name; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000); return { ok: true };
    } catch { return { ok: false, message: "Your browser blocked the download." }; }
  },
  notificationPermission: async () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission === "default" ? "prompt" : Notification.permission),
  notify: async (title, body) => {
    if (typeof Notification === "undefined") return { ok: false, reason: "unsupported", message: "This browser doesn’t support notifications." };
    try {
      let perm = Notification.permission;
      if (perm === "default") perm = await Notification.requestPermission();
      if (perm !== "granted") return { ok: false, reason: "denied", message: "Notifications are blocked. Allow them for this site in your browser settings, then try again." };
      const n = new Notification(title, { body, icon: undefined });
      n.onclick = () => { window.focus(); n.close(); };
      return { ok: true };
    } catch (e) { return { ok: false, reason: "error", message: e instanceof Error ? e.message : "The notification couldn’t be shown." }; }
  },
};
let current: PlatformAdapter = webAdapter;
export const setPlatform = (p: PlatformAdapter) => { current = p; };
export const getPlatform = () => current;
