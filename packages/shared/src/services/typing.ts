import { onDisconnect, onValue, ref, remove, set } from "firebase/database";
import { fb } from "./firebase";
import { isPresenceConfigured } from "./firebase";

/** "Maya is typing…" via the Realtime Database: typing/{chatId}/{uid} = true while typing. The server clears it if the connection drops. */
export function setTyping(chatId: string, uid: string, on: boolean) {
  if (!isPresenceConfigured) return;
  const { rtdb } = fb(); if (!rtdb) return;
  const r = ref(rtdb, `typing/${chatId}/${uid}`);
  if (on) { void onDisconnect(r).remove().then(() => set(r, true)).catch(() => {}); } else { void remove(r).catch(() => {}); }
}

/** Calls back with the ids of the OTHER people currently typing in this chat. */
export function watchTyping(chatId: string, me: string, cb: (uids: string[]) => void): () => void {
  if (!isPresenceConfigured) return () => {};
  const { rtdb } = fb(); if (!rtdb) return () => {};
  return onValue(ref(rtdb, `typing/${chatId}`), (s) => cb(Object.entries((s.val() ?? {}) as Record<string, unknown>).filter(([u, v]) => v === true && u !== me).map(([u]) => u)), () => cb([]));
}
