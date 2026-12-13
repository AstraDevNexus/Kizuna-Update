import { deleteToken, getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { fb } from "./firebase";
import type { PushAdapter } from "./platform";

const e = import.meta.env;
const VAPID = (e.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim() ?? "";

/** Browser push through Firebase Cloud Messaging. Needs the service worker in /firebase-messaging-sw.js and a Web Push key (VAPID). */
export const webPush: PushAdapter = {
  isSupported: async () => { try { return VAPID !== "" && "serviceWorker" in navigator && typeof Notification !== "undefined" && (await isSupported()); } catch { return false; } },
  permission: async () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission === "default" ? "prompt" : Notification.permission),
  register: async () => {
    try {
      if (!VAPID) return { ok: false, message: "This build has no Web Push key (VITE_FIREBASE_VAPID_KEY)." };
      const perm = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      if (perm !== "granted") return { ok: false, message: "Notifications are blocked. Allow them for this site in your browser settings, then try again." };
      const q = new URLSearchParams({ apiKey: String(e.VITE_FIREBASE_API_KEY), authDomain: String(e.VITE_FIREBASE_AUTH_DOMAIN), projectId: String(e.VITE_FIREBASE_PROJECT_ID), messagingSenderId: String(e.VITE_FIREBASE_MESSAGING_SENDER_ID), appId: String(e.VITE_FIREBASE_APP_ID) });
      const reg = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${q.toString()}`);
      await navigator.serviceWorker.ready;
      const token = await getToken(getMessaging(fb().app), { vapidKey: VAPID, serviceWorkerRegistration: reg });
      return token ? { ok: true, token, platform: "web" } : { ok: false, message: "The browser didn’t return a push token." };
    } catch (err) { return { ok: false, message: `Couldn’t turn on push: ${err instanceof Error ? err.message : "unknown error"}` }; }
  },
  onReceive: (cb) => { try { return onMessage(getMessaging(fb().app), (m) => cb((m.data ?? {}) as Record<string, string>)); } catch { return () => {}; } },
  unregister: async () => { try { await deleteToken(getMessaging(fb().app)); } catch { /* ignore */ } },
};
