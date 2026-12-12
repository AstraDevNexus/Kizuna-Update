import { collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, writeBatch, type DocumentData, type Unsubscribe } from "firebase/firestore";
import { fb } from "./firebase";
import type { SpaceItem, SpaceKind, TodoItem } from "../types";

const millis = (v: unknown) => (v && typeof (v as { toMillis?: unknown }).toMillis === "function" ? (v as { toMillis(): number }).toMillis() : undefined);
const toItems = (m: Record<string, { text: string; done: boolean; at: number }> | undefined): TodoItem[] =>
  Object.entries(m ?? {}).map(([id, v]) => ({ id, text: v.text, done: !!v.done, at: Number(v.at ?? 0) })).sort((a, b) => a.at - b.at);

export function watchSpace(cb: (s: SpaceItem[]) => void, onError: (e: unknown) => void): Unsubscribe {
  return onSnapshot(query(collection(fb().db, "space"), orderBy("createdAt", "desc")), (s) => cb(s.docs.map((d) => {
    const x = d.data({ serverTimestamps: "estimate" });
    return { id: d.id, kind: x.kind, title: x.title, body: x.body, items: x.kind === "todo" ? toItems(x.items) : undefined, url: x.url, fileUrl: x.fileUrl, name: x.name, size: x.size, mime: x.mime, createdBy: x.createdBy, createdAt: millis(x.createdAt) ?? Date.now(), updatedAt: millis(x.updatedAt) };
  })), onError);
}

const noun: Record<SpaceKind, string> = { note: "a note", todo: "a to-do list", link: "a link", file: "a file", idea: "an idea" };
export type NewSpace = { kind: SpaceKind; title: string; body?: string; url?: string; fileUrl?: string; name?: string; size?: number; mime?: string };
export async function createSpace(uid: string, n: NewSpace) {
  const { db } = fb(); const ref = doc(collection(db, "space")); const b = writeBatch(db);
  const data: DocumentData = { kind: n.kind, title: n.title.trim(), createdBy: uid, createdAt: serverTimestamp() };
  if (n.kind === "note" || n.kind === "idea") { if (n.kind === "note" || n.body?.trim()) data.body = (n.body ?? "").trim(); }
  if (n.kind === "todo") data.items = {};
  if (n.kind === "link") data.url = n.url;
  if (n.kind === "file") { data.fileUrl = n.fileUrl; data.name = n.name?.slice(0, 200); data.size = n.size ?? 0; if (n.mime) data.mime = n.mime; }
  b.set(ref, data);
  b.set(doc(collection(db, "activity")), { type: "space", actorId: uid, text: `added ${noun[n.kind]}`, refId: ref.id, createdAt: serverTimestamp() });
  await b.commit();
}
export const updateSpace = (id: string, p: { title?: string; body?: string; url?: string }) =>
  updateDoc(doc(fb().db, "space", id), { ...(p.title !== undefined ? { title: p.title.trim() } : {}), ...(p.body !== undefined ? { body: p.body } : {}), ...(p.url !== undefined ? { url: p.url } : {}), updatedAt: serverTimestamp() });
export const addTodo = (listId: string, itemId: string, text: string) => updateDoc(doc(fb().db, "space", listId), { [`items.${itemId}`]: { text: text.trim().slice(0, 120), done: false, at: Date.now() }, updatedAt: serverTimestamp() });
export const toggleTodo = (listId: string, itemId: string, done: boolean) => updateDoc(doc(fb().db, "space", listId), { [`items.${itemId}.done`]: done, updatedAt: serverTimestamp() });
export const removeTodo = (listId: string, itemId: string) => updateDoc(doc(fb().db, "space", listId), { [`items.${itemId}`]: deleteField(), updatedAt: serverTimestamp() });
export const deleteSpace = (id: string) => deleteDoc(doc(fb().db, "space", id));
