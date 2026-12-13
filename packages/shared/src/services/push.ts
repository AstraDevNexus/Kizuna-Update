import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { fb } from "./firebase";
import { getPlatform } from "./platform";

export type Preview = "hidden" | "sender" | "full";
export interface NotifPrefs { enabled: boolean; messages: boolean; groups: boolean; contacts: boolean; preview: Preview; muted: Record<string, boolean> }
export const DEFAULT_PREFS: NotifPrefs = { enabled: true, messages: true, groups: true, contacts: true, preview: "hidden", muted: {} };

/** Where the sender service lives (your Vercel site, e.g. https://kizuna.vercel.app/api/push). Empty = push isn't configured. */
export const PUSH_API = ((import.meta.env.VITE_PUSH_API_URL as string | undefined) ?? "").trim();
export const pushConfigured = PUSH_API !== "";

export async function loadPrefs(uid: string): Promise<NotifPrefs> {
  const s = await getDoc(doc(fb().db, "notifPrefs", uid));
  return { ...DEFAULT_PREFS, ...(s.exists() ? (s.data() as Partial<NotifPrefs>) : {}), muted: { ...((s.data()?.muted as Record<string, boolean> | undefined) ?? {}) } };
}
export const savePrefs = (uid: string, p: NotifPrefs) => {
  const muted = Object.fromEntries(Object.entries(p.muted).filter(([, v]) => v === true));
  return setDoc(doc(fb().db, "notifPrefs", uid), { enabled: p.enabled, messages: p.messages, groups: p.groups, contacts: p.contacts, preview: p.preview, muted });
};

async function tokenId(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(d)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function saveToken(uid: string, token: string, platform: "web" | "android") {
  await setDoc(doc(fb().db, "pushTokens", uid, "devices", await tokenId(token)), { token, platform, updatedAt: serverTimestamp() });
}
export async function removeToken(uid: string, token: string) { await deleteDoc(doc(fb().db, "pushTokens", uid, "devices", await tokenId(token))); }

const KEY = "kizuna.pushToken";
export const thisDeviceToken = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const remember = (t: string | null) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch { /* ignore */ } };

export type PushStatus = "unsupported" | "unconfigured" | "denied" | "off" | "on";
export async function pushStatus(): Promise<PushStatus> {
  const p = getPlatform().push;
  if (!p || !(await p.isSupported())) return "unsupported";
  if (!pushConfigured) return "unconfigured";
  if ((await p.permission()) === "denied") return "denied";
  return thisDeviceToken() ? "on" : "off";
}

/** Asks permission, gets this device's FCM token and stores it. Resolves only when the token is really saved. */
export async function enablePush(uid: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const p = getPlatform().push;
  if (!p || !(await p.isSupported())) return { ok: false, message: "Push notifications aren’t available on this device." };
  if (!pushConfigured) return { ok: false, message: "This build has no push service address (VITE_PUSH_API_URL)." };
  const r = await p.register();
  if (!r.ok) return r;
  try { await saveToken(uid, r.token, r.platform); } catch { return { ok: false, message: "Couldn’t register this device. Check that the latest Firebase rules are deployed." }; }
  remember(r.token); return { ok: true };
}
export async function disablePush(uid: string) {
  const t = thisDeviceToken();
  if (t) { try { await removeToken(uid, t); } catch { /* the server also prunes dead tokens */ } }
  try { await getPlatform().push?.unregister(); } catch { /* ignore */ }
  remember(null);
}
/** Called on start-up: refreshes the stored token (tokens rotate) without prompting. */
export async function refreshPush(uid: string) {
  const p = getPlatform().push; if (!p || !pushConfigured || !thisDeviceToken()) return;
  try { if ((await p.permission()) !== "granted") return; const r = await p.register(); if (r.ok) { await saveToken(uid, r.token, r.platform); remember(r.token); } } catch { /* try again next start */ }
}

type Body = { type: "message"; chatId: string; messageId?: string } | { type: "contact"; toUid: string } | { type: "test" };
export type PushResult = { ok: true; accepted: number; attempted: number; skipped: number } | { ok: false; message: string };
/** Asks the sender service to notify the other people. Failures here never block sending a message. */
export async function sendPush(body: Body, signal?: AbortSignal): Promise<PushResult> {
  if (!pushConfigured) return { ok: false, message: "Push isn’t configured for this build." };
  try {
    const t = await fb().auth.currentUser?.getIdToken(); if (!t) return { ok: false, message: "Not signed in." };
    const res = await fetch(PUSH_API, { method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; accepted?: number; attempted?: number; skipped?: number };
    if (!res.ok || !j.ok) return { ok: false, message: j.error ?? `The push service answered with error ${res.status}.` };
    return { ok: true, accepted: j.accepted ?? 0, attempted: j.attempted ?? 0, skipped: j.skipped ?? 0 };
  } catch { return { ok: false, message: "Couldn’t reach the push service." }; }
}
export const announceMessage = (chatId: string, messageId?: string) => { void sendPush({ type: "message", chatId, messageId }); };
