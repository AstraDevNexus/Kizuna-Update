import { collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, serverTimestamp, Timestamp, updateDoc, writeBatch, type DocumentData, type Unsubscribe } from "firebase/firestore";
import { fb } from "./firebase";
import type { Memory, MemoryCollection } from "../types";

const millis = (v: unknown) => (v && typeof (v as { toMillis?: unknown }).toMillis === "function" ? (v as { toMillis(): number }).toMillis() : undefined);

export function watchMemories(cb: (m: Memory[]) => void, onError: (e: unknown) => void): Unsubscribe {
  return onSnapshot(query(collection(fb().db, "memories"), orderBy("takenAt", "desc")), (s) => cb(s.docs.map((d) => {
    const x = d.data();
    return { id: d.id, type: x.type, caption: x.caption, imageUrl: x.imageUrl, collectionId: x.collectionId, takenAt: millis(x.takenAt) ?? 0, createdBy: x.createdBy, message: x.message };
  })), onError);
}
export function watchCollections(cb: (c: MemoryCollection[]) => void, onError: (e: unknown) => void): Unsubscribe {
  return onSnapshot(query(collection(fb().db, "collections"), orderBy("createdAt", "asc")), (s) => cb(s.docs.map((d) => ({ id: d.id, name: d.data().name, createdBy: d.data().createdBy }))), onError);
}

export type NewMemory = Omit<Memory, "id" | "createdBy">;
export async function addMemory(uid: string, m: NewMemory) {
  const { db } = fb(); const ref = doc(collection(db, "memories")); const b = writeBatch(db);
  const data: DocumentData = { type: m.type, takenAt: Timestamp.fromMillis(m.takenAt), createdBy: uid, createdAt: serverTimestamp() };
  if (m.caption?.trim()) data.caption = m.caption.trim();
  if (m.collectionId) data.collectionId = m.collectionId;
  if (m.type === "photo") data.imageUrl = m.imageUrl; else data.message = m.message;
  b.set(ref, data);
  b.set(doc(collection(db, "activity")), { type: "memory", actorId: uid, text: m.type === "photo" ? "added a memory" : "saved a message to Memories", refId: ref.id, createdAt: serverTimestamp() });
  await b.commit();
}
export const updateMemory = (id: string, p: { caption?: string; collectionId?: string; takenAt?: number }) =>
  updateDoc(doc(fb().db, "memories", id), {
    ...(p.caption !== undefined ? { caption: p.caption.trim() || deleteField() } : {}),
    ...("collectionId" in p ? { collectionId: p.collectionId || deleteField() } : {}),
    ...(p.takenAt !== undefined ? { takenAt: Timestamp.fromMillis(p.takenAt) } : {}),
  });
export const deleteMemory = (id: string) => deleteDoc(doc(fb().db, "memories", id));

export async function createCollection(uid: string, name: string) {
  const { db } = fb(); await writeBatch(db).set(doc(collection(db, "collections")), { name: name.trim(), createdBy: uid, createdAt: serverTimestamp() }).commit();
}
export const renameCollection = (id: string, name: string) => updateDoc(doc(fb().db, "collections", id), { name: name.trim() });
export const deleteCollection = (id: string) => deleteDoc(doc(fb().db, "collections", id));
