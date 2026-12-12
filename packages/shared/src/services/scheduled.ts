import { collection, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, Timestamp, writeBatch, type Unsubscribe } from "firebase/firestore";
import { fb } from "./firebase";

/**
 * Time-locked messages (no server). Two documents per message:
 *   chats/{chat}/scheduled/{id}      { senderId, unlockAt }  — visible to the chat: "a message is waiting"
 *   chats/{chat}/scheduledText/{id}  { text }                — the security rules only release it to the sender, or to anyone once unlockAt has passed.
 * So the other person genuinely cannot read it early, and the sender's device does not need to stay on.
 */
export interface TimedMessage { id: string; chatId: string; senderId: string; unlockAt: number }

export const MIN_LEAD_MS = 60_000;
export function whenProblem(at: number, now = Date.now()): string | null {
  if (!Number.isFinite(at)) return "Choose a date and time.";
  if (at < now + MIN_LEAD_MS) return "Pick a time at least a minute from now.";
  if (at > now + 365 * 86_400_000) return "Pick a time within the next year.";
  return null;
}

export function watchTimed(chatId: string, cb: (m: TimedMessage[]) => void, onErr: (e: Error) => void): Unsubscribe {
  return onSnapshot(query(collection(fb().db, "chats", chatId, "scheduled"), orderBy("unlockAt", "asc")), (s) =>
    cb(s.docs.map((d) => ({ id: d.id, chatId, senderId: String(d.data().senderId), unlockAt: (d.data().unlockAt as Timestamp | null)?.toMillis() ?? 0 }))), onErr);
}

export async function scheduleMessage(uid: string, chatId: string, text: string, at: number) {
  const { db } = fb(); const meta = doc(collection(db, "chats", chatId, "scheduled")); const b = writeBatch(db);
  b.set(meta, { senderId: uid, unlockAt: Timestamp.fromMillis(at), createdAt: serverTimestamp() });
  b.set(doc(db, "chats", chatId, "scheduledText", meta.id), { text: text.trim() });
  await b.commit();
}
export async function cancelTimed(chatId: string, id: string) {
  const { db } = fb(); const b = writeBatch(db);
  b.delete(doc(db, "chats", chatId, "scheduledText", id)); b.delete(doc(db, "chats", chatId, "scheduled", id));
  await b.commit();
}
/** Returns the text, or null while it is still locked for you (the rules refuse it until the unlock time). */
export async function readTimedText(chatId: string, id: string): Promise<string | null> {
  try { const s = await getDoc(doc(fb().db, "chats", chatId, "scheduledText", id)); return s.exists() ? String(s.data().text) : null; }
  catch (e) { if ((e as { code?: string }).code === "permission-denied") return null; throw e; }
}
