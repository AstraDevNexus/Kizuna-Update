import { sendPushReliably } from "./push";
import { collection, deleteDoc, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Unsubscribe } from "firebase/firestore";
import { fb } from "./firebase";

export const HANDLE_RE = /^[a-z0-9_.]{3,24}$/;
/** Lower-cases and strips a leading @, so "@Maya" and "maya" are the same handle. */
export const normalizeHandle = (s: string) => s.trim().replace(/^@+/, "").toLowerCase();
export function handleProblem(h: string): string | null {
  if (h.length < 3) return "Use at least 3 characters.";
  if (h.length > 24) return "Use 24 characters or fewer.";
  if (!HANDLE_RE.test(h)) return "Use only letters, numbers, underscores and dots.";
  if (/^\.|\.$|\.\./.test(h)) return "Dots can’t start, end or repeat.";
  return null;
}

/** Who owns a handle (uid), or null if it is free. Members can look up one exact name; there is no listing. */
export async function handleOwner(h: string): Promise<string | null> {
  const s = await getDoc(doc(fb().db, "usernames", h)); return s.exists() ? String(s.data().uid) : null;
}

/** Claims `next` and releases `prev` in one batch; the rules reject it if someone else already holds `next`. */
export async function setHandle(uid: string, prev: string | undefined, next: string) {
  const { db } = fb(); const b = writeBatch(db);
  b.set(doc(db, "usernames", next), { uid });
  if (prev && prev !== next) b.delete(doc(db, "usernames", prev));
  b.update(doc(db, "members", uid), { handle: next });
  await b.commit();
}

export type ContactStatus = "pending" | "accepted" | "declined";
export interface Contact { id: string; from: string; to: string; status: ContactStatus }
export const pairId = (a: string, b: string) => (a < b ? `${a}_${b}` : `${b}_${a}`);

export function watchContacts(me: string, cb: (c: Contact[]) => void): Unsubscribe {
  return onSnapshot(query(collection(fb().db, "contacts"), where("users", "array-contains", me)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, from: d.data().from, to: d.data().to, status: d.data().status }))), () => cb([]));
}
export async function sendRequest(me: string, to: string) {
  if (me === to) throw new Error("You can’t add yourself.");
  const id = pairId(me, to); const ref = doc(fb().db, "contacts", id);
  if ((await getDoc(ref)).exists()) throw new Error("There’s already a request or contact with this person.");
  await setDoc(ref, { users: [me, to], from: me, to, status: "pending", createdAt: serverTimestamp() });
  void sendPushReliably({ type: "contact", toUid: to });
}
export const respondToRequest = (id: string, status: "accepted" | "declined") => updateDoc(doc(fb().db, "contacts", id), { status });
export const removeContact = (id: string) => deleteDoc(doc(fb().db, "contacts", id));
