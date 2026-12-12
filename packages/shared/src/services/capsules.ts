import { collection, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, Timestamp, writeBatch, type Unsubscribe } from "firebase/firestore";
import { fb } from "./firebase";
import type { Capsule, CapsuleContent } from "../types";

const millis = (v: unknown) => (v && typeof (v as { toMillis?: unknown }).toMillis === "function" ? (v as { toMillis(): number }).toMillis() : undefined);

export function watchCapsules(cb: (c: Capsule[]) => void, onError: (e: unknown) => void): Unsubscribe {
  return onSnapshot(query(collection(fb().db, "capsules"), orderBy("unlockAt", "asc")), (s) => cb(s.docs.map((d) => {
    const x = d.data({ serverTimestamps: "estimate" });
    return { id: d.id, title: x.title, to: x.to, unlockAt: millis(x.unlockAt) ?? 0, createdBy: x.createdBy, createdAt: millis(x.createdAt) ?? Date.now() };
  })), onError);
}

/** Seals a message: the public stub and the secret content are written together; the rules reject either alone. */
export async function createCapsule(uid: string, c: { title: string; to: string; unlockAt: number; body: string; imageUrl?: string }) {
  const { db } = fb(); const ref = doc(collection(db, "capsules")); const b = writeBatch(db);
  b.set(doc(db, "capsuleContent", ref.id), { body: c.body.trim(), ...(c.imageUrl ? { imageUrl: c.imageUrl } : {}) });
  b.set(ref, { title: c.title.trim(), to: c.to, unlockAt: Timestamp.fromMillis(c.unlockAt), createdBy: uid, createdAt: serverTimestamp() });
  b.set(doc(collection(db, "activity")), { type: "capsule", actorId: uid, text: "sealed a time capsule", refId: ref.id, createdAt: serverTimestamp() });
  await b.commit();
}

/** The server checks its own clock: this fails with permission-denied until the unlock time has really passed. */
export async function readCapsule(id: string): Promise<CapsuleContent> {
  const s = await getDoc(doc(fb().db, "capsuleContent", id));
  if (!s.exists()) throw new Error("missing");
  return { body: s.data().body, imageUrl: s.data().imageUrl };
}
export async function deleteCapsule(id: string) {
  const { db } = fb(); const b = writeBatch(db);
  b.delete(doc(db, "capsules", id)); b.delete(doc(db, "capsuleContent", id));
  await b.commit();
}
