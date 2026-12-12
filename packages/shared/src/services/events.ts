import { collection, deleteDoc, deleteField, doc, limit, onSnapshot, orderBy, query, serverTimestamp, Timestamp, writeBatch, type DocumentData, type Unsubscribe } from "firebase/firestore";
import { fb } from "./firebase";
import type { Activity, CalEvent } from "../types";

export type EventInput = Omit<CalEvent, "id" | "createdBy">;
const millis = (v: unknown) => (v && typeof (v as { toMillis?: unknown }).toMillis === "function" ? (v as { toMillis(): number }).toMillis() : undefined);

export function watchEvents(cb: (e: CalEvent[]) => void, onError: (e: unknown) => void): Unsubscribe {
  return onSnapshot(query(collection(fb().db, "events"), orderBy("startsAt", "asc")), (s) => cb(s.docs.map((d) => {
    const x = d.data();
    return { id: d.id, title: x.title, notes: x.notes, kind: x.kind, startsAt: millis(x.startsAt) ?? 0, endsAt: millis(x.endsAt), allDay: !!x.allDay, yearly: !!x.yearly, remindBefore: Number(x.remindBefore ?? 0), createdBy: x.createdBy };
  })), onError);
}

export function watchActivity(cb: (a: Activity[]) => void, onError: (e: unknown) => void): Unsubscribe {
  return onSnapshot(query(collection(fb().db, "activity"), orderBy("createdAt", "desc"), limit(10)), (s) => cb(s.docs.map((d) => {
    const x = d.data({ serverTimestamps: "estimate" });
    return { id: d.id, type: x.type, actorId: x.actorId, text: x.text, at: millis(x.createdAt) ?? Date.now(), refId: x.refId };
  })), onError);
}

export async function saveEvent(uid: string, input: EventInput, id?: string) {
  const { db } = fb(); const b = writeBatch(db);
  const base: DocumentData = { title: input.title.trim(), kind: input.kind, startsAt: Timestamp.fromMillis(input.startsAt), allDay: input.allDay, yearly: input.yearly, remindBefore: input.remindBefore };
  const notes = input.notes?.trim();
  if (!id) {
    const ref = doc(collection(db, "events"));
    b.set(ref, { ...base, ...(notes ? { notes } : {}), ...(input.endsAt ? { endsAt: Timestamp.fromMillis(input.endsAt) } : {}), createdBy: uid, createdAt: serverTimestamp() });
    b.set(doc(collection(db, "activity")), { type: "event", actorId: uid, text: `added “${base.title}”`.slice(0, 140), refId: ref.id, createdAt: serverTimestamp() });
  } else {
    b.update(doc(db, "events", id), { ...base, notes: notes || deleteField(), endsAt: input.endsAt ? Timestamp.fromMillis(input.endsAt) : deleteField() });
  }
  await b.commit();
}
export const deleteEvent = (id: string) => deleteDoc(doc(fb().db, "events", id));
