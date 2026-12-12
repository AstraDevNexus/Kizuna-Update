import { onDisconnect, onValue, ref, serverTimestamp, set } from "firebase/database";
import { fb } from "./firebase";
import type { Focus, PresenceStatus } from "../types";

export interface PresenceEntry { state: "online" | "offline"; status?: PresenceStatus; custom?: string; focus?: Focus; lastChanged?: number }
export interface MyPresence { status: PresenceStatus; custom: string; ghost: boolean; focus?: Focus | null }

/**
 * Connection-aware presence. onDisconnect is registered on the server BEFORE we mark ourselves online,
 * so crashes, closed laptops and lost networks all flip us to offline without polling.
 * Ghost mode publishes "offline" (and no status/custom text) while we're actually connected.
 */
export function startPresence(uid: string, get: () => MyPresence) {
  const { rtdb } = fb(); if (!rtdb) return { refresh: async () => {}, stop: () => {} };
  const mine = ref(rtdb, `presence/${uid}`);
  const offline = () => ({ state: "offline", lastChanged: serverTimestamp() });
  const publish = () => {
    const p = get();
    return set(mine, p.ghost ? offline() : { state: "online", status: p.status, ...(p.custom ? { custom: p.custom.slice(0, 60) } : {}), ...(p.focus ? { focus: { mode: p.focus.mode, startedAt: p.focus.startedAt, ...(p.focus.until ? { until: p.focus.until } : {}), ...(p.focus.label ? { label: p.focus.label.slice(0, 40) } : {}) } } : {}), lastChanged: serverTimestamp() });
  };
  const off = onValue(ref(rtdb, ".info/connected"), async (s) => {
    if (s.val() !== true) return;
    try { await onDisconnect(mine).set(offline()); await publish(); } catch { /* rules/setup problem: surfaced via watchPresence */ }
  });
  return { refresh: () => publish().catch(() => {}), stop: () => off() };
}

export async function setOfflineNow(uid: string) {
  const { rtdb } = fb(); if (!rtdb) return;
  try { await set(ref(rtdb, `presence/${uid}`), { state: "offline", lastChanged: serverTimestamp() }); } catch { /* ignore */ }
}

export function watchPresence(cb: (m: Record<string, PresenceEntry>) => void, onError: () => void) {
  const { rtdb } = fb(); if (!rtdb) { onError(); return () => {}; }
  return onValue(ref(rtdb, "presence"), (s) => cb((s.val() ?? {}) as Record<string, PresenceEntry>), onError);
}
