import { announceMessage } from "./push";
import { LOCKED_SNIPPET, chatWasEncrypted, decryptMessage, encryptMessage, encryptPayload, forgetMessage, initE2EE, markChatEncrypted, type Payload } from "./e2ee";
import { applyEvents, type OpenedItem } from "./encevents";
import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, increment, limit, limitToLast, onSnapshot, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
  type DocumentData, type QueryDocumentSnapshot, type Unsubscribe,
} from "firebase/firestore";
import { fb } from "./firebase";
import type { Attachment, Chat, Message, ReplyRef } from "../types";

export const SQUAD_ID = "squad";
export const DISAPPEAR_OPTIONS = [0, 3600, 86400, 604800, 2592000] as const; // seconds; must match firestore.rules
export const dmId = (a: string, b: string) => { const [x, y] = [a, b].sort(); return `dm_${x}_${y}`; };

const millis = (v: unknown) => (v && typeof (v as { toMillis?: unknown }).toMillis === "function" ? (v as { toMillis(): number }).toMillis() : undefined);
export const snippet = (text: string, a?: { kind: string; name: string } | null) => (text ? text.slice(0, 80) : a ? (a.kind === "image" ? "📷 Photo" : `📎 ${a.name}`.slice(0, 80)) : "");

function toChat(id: string, d: DocumentData, me: string): Chat {
  const ids: string[] = d.memberIds ?? [];
  const lm = d.lastMessage;
  return {
    id, kind: d.kind, title: d.title ?? "", description: d.description, memberIds: ids,
    peerId: d.kind === "direct" ? ids.find((x) => x !== me) : undefined,
    unread: Number(d.unread?.[me] ?? 0),
    unreadBy: Object.fromEntries(Object.entries((d.unread ?? {}) as Record<string, unknown>).map(([k, v]) => [k, Number(v) || 0])),
    deliveredAt: Object.fromEntries(Object.entries((d.delivered ?? {}) as Record<string, unknown>).filter(([, v]) => typeof v === "number") as [string, number][]),
    lastMessage: lm ? { id: lm.id, text: String(lm.text ?? ""), senderId: lm.senderId, at: Number(lm.at ?? 0), expiresAt: typeof lm.expiresAt === "number" ? lm.expiresAt : undefined } : undefined,
    disappearAfter: Number(d.disappearAfter ?? 0),
    photoUrl: typeof d.photoUrl === "string" ? d.photoUrl : undefined,
    ownerId: typeof d.ownerId === "string" ? d.ownerId : undefined, legacyAll: d.all === true,
    pins: Array.isArray(d.pins) ? (d.pins as string[]) : [], e2ee: false, // encryption was removed; old encrypted messages still display via their own flag
    lastAt: millis(d.lastAt),
  };
}

/** My direct chats and groups (plus the older shared chat, if it already exists). Returns an unsubscribe. */
export function watchChats(me: string, cb: (c: Chat[]) => void, onError: (e: unknown) => void): Unsubscribe {
  const { db } = fb();
  let squad: Chat | null = null; let dms: Chat[] = [];
  const emit = () => cb(squad ? [squad, ...dms] : dms);
  const a = onSnapshot(doc(db, "chats", SQUAD_ID), (s) => { squad = s.exists() ? toChat(s.id, s.data(), me) : null; emit(); }, onError);
  const b = onSnapshot(query(collection(db, "chats"), where("memberIds", "array-contains", me)), (s) => {
    dms = s.docs.map((d) => toChat(d.id, d.data(), me)); emit();
  }, onError);
  return () => { a(); b(); };
}

export const MAX_GROUP_MEMBERS = 20;
export interface NewGroup { title: string; description?: string; photoUrl?: string; ownerId: string; memberIds: string[] }

/** Creates a custom group. The creator is the owner; the rules check members exist and the picture host. */
export async function createGroup(g: NewGroup): Promise<string> {
  const { db } = fb(); const ref = doc(collection(db, "chats"));
  const ids = [...new Set([g.ownerId, ...g.memberIds])];
  await setDoc(ref, {
    kind: "group", title: g.title.trim(), ...(g.description?.trim() ? { description: g.description.trim() } : {}), ...(g.photoUrl ? { photoUrl: g.photoUrl } : {}),
    ownerId: g.ownerId, memberIds: ids, createdAt: serverTimestamp(), unread: {},
  });
  return ref.id;
}

/** Owner: change who is in the group. */
export const setGroupMembers = (chatId: string, memberIds: string[]) => updateDoc(doc(fb().db, "chats", chatId), { memberIds: [...new Set(memberIds)] });

/** Member (not the owner): leave a group. */
export const leaveGroup = (chat: { id: string; memberIds: string[] }, me: string) => updateDoc(doc(fb().db, "chats", chat.id), { memberIds: chat.memberIds.filter((x) => x !== me) });

/** Owner: delete the group and its messages (messages first, in batches, while the owner can still prove ownership). */
export async function deleteGroup(chatId: string) {
  const { db } = fb();
  for (;;) {
    const s = await getDocs(query(collection(db, "chats", chatId, "messages"), limit(400)));
    if (s.empty) break;
    const b = writeBatch(db); s.docs.forEach((d) => b.delete(d.ref)); await b.commit();
  }
  await deleteDoc(doc(db, "chats", chatId));
}

export async function getOrCreateDm(me: string, other: string) {
  const { db } = fb(); const id = dmId(me, other); const ref = doc(db, "chats", id);
  if (!(await getDoc(ref)).exists()) await setDoc(ref, { kind: "direct", memberIds: [me, other].sort(), createdAt: serverTimestamp(), unread: {} });
  return id;
}

export async function sendMessage(chatId: string, me: string, others: string[], text: string, o: { replyTo?: ReplyRef; attachment?: Attachment; expiresAfter?: number; encryptFor?: { id: string; memberIds: string[] } } = {}) {
  const { db } = fb(); const ref = doc(collection(db, "chats", chatId, "messages"));
  const msg: DocumentData = { senderId: me, text, createdAt: serverTimestamp() };
  let skipped = 0;
  if (!o.encryptFor && (await chatWasEncrypted(chatId))) throw new Error("This chat was encrypted, but it now looks switched off. Nothing was sent. Make sure everyone has the latest app, and check the rules are deployed.");
  if (o.encryptFor) {
    await initE2EE(me); await markChatEncrypted(chatId);
    const a = o.attachment;
    const e = await encryptMessage(o.encryptFor, me, ref.id, text, o.replyTo, a && a.key && a.url && (a.kind === "image" || a.kind === "file") ? { kind: a.kind, name: a.name.slice(0, 200), url: a.url, size: a.size ?? 0, mime: a.mime, key: a.key } : undefined);
    delete msg.text; msg.senderDeviceId = e.senderDeviceId; msg.enc = e.enc; skipped = e.skipped.length;
  } else if (o.replyTo) msg.replyTo = o.replyTo;
  if (o.attachment && !o.encryptFor) {
    const a = o.attachment;
    msg.attachment = { kind: a.kind, name: a.name.slice(0, 200), url: a.url, size: a.size ?? 0, ...(a.mime ? { mime: a.mime } : {}) };
  }
  const expiresAt = o.expiresAfter ? Date.now() + o.expiresAfter * 1000 : undefined;
  if (expiresAt) msg.expiresAt = Timestamp.fromMillis(expiresAt); // rules check this matches the chat's timer (±10 min)
  const upd: DocumentData = { lastMessage: { id: ref.id, text: o.encryptFor ? LOCKED_SNIPPET : snippet(text, o.attachment), senderId: me, at: Date.now(), ...(expiresAt ? { expiresAt } : {}) }, lastAt: serverTimestamp() };
  for (const u of others) upd[`unread.${u}`] = increment(1);
  const b = writeBatch(db);
  b.set(ref, msg); b.update(doc(db, "chats", chatId), upd);
  try { await b.commit(); announceMessage(chatId, ref.id); return { skipped }; } catch (e) {
    if ((e as { code?: string }).code === "permission-denied" && expiresAt) throw new Error("Couldn’t send. Check that your device’s date and time are correct.");
    throw e;
  }
  return { skipped };
}

/** One-way switch: new messages in this direct chat are encrypted. Older messages are left exactly as they were. */
export const enableChatEncryption = (chatId: string) => updateDoc(doc(fb().db, "chats", chatId), { e2ee: true });

export const setDisappear = (chatId: string, seconds: number) => updateDoc(doc(fb().db, "chats", chatId), { disappearAfter: seconds });

/** Save = keep for everyone: the expiry is removed, so the message never disappears. */
export async function keepMessage(chat: Chat, m: Message, me: string) {
  const { db } = fb(); const b = writeBatch(db);
  b.update(doc(db, "chats", chat.id, "messages", m.id), { kept: true, keptBy: me, expiresAt: deleteField() });
  if (chat.lastMessage?.id === m.id) b.update(doc(db, "chats", chat.id), { "lastMessage.expiresAt": deleteField() });
  await b.commit();
}
export async function unkeepMessage(chat: Chat, m: Message) {
  const { db } = fb(); const ttl = chat.disappearAfter ?? 0;
  const data: DocumentData = { kept: deleteField(), keptBy: deleteField() };
  if (ttl > 0) data.expiresAt = Timestamp.fromMillis(Date.now() + ttl * 1000);
  const b = writeBatch(db); b.update(doc(db, "chats", chat.id, "messages", m.id), data);
  if (ttl > 0 && chat.lastMessage?.id === m.id) b.update(doc(db, "chats", chat.id), { "lastMessage.expiresAt": Date.now() + ttl * 1000 });
  await b.commit();
}

/**
 * Removes expired, un-saved messages from the database (and a stale last-message preview).
 * Runs in every member's app. A 1-minute margin avoids clock-skew rejections. Errors are ignored: another member's app will retry.
 */
export async function sweepExpired(chat: Chat) {
  const { db } = fb();
  const cutoff = Timestamp.fromMillis(Date.now() - 60_000);
  const s = await getDocs(query(collection(db, "chats", chat.id, "messages"), where("expiresAt", "<=", cutoff), limit(200)));
  if (!s.empty) { const b = writeBatch(db); s.docs.forEach((d) => b.delete(d.ref)); await b.commit(); }
  const lm = chat.lastMessage;
  if (lm?.expiresAt && lm.expiresAt <= Date.now() - 60_000) await updateDoc(doc(db, "chats", chat.id), { lastMessage: deleteField() });
}
export async function editMessage(chat: Chat, msgId: string, text: string) {
  const { db } = fb(); const b = writeBatch(db);
  b.update(doc(db, "chats", chat.id, "messages", msgId), { text, edited: true, editedAt: serverTimestamp() });
  if (chat.lastMessage?.id === msgId) b.update(doc(db, "chats", chat.id), { "lastMessage.text": snippet(text) });
  await b.commit();
}

export async function deleteMessage(chat: Chat, msgId: string) {
  const { db } = fb(); const b = writeBatch(db);
  b.update(doc(db, "chats", chat.id, "messages", msgId), { deleted: true, text: "", attachment: deleteField(), enc: deleteField() });
  if (chat.lastMessage?.id === msgId) b.update(doc(db, "chats", chat.id), { "lastMessage.text": "Message deleted" });
  await b.commit();
}

export async function reactTo(chatId: string, msgId: string, me: string, emoji: string | null) {
  const { db } = fb(); const b = writeBatch(db);
  b.update(doc(db, "chats", chatId, "messages", msgId), { [`reactions.${me}`]: emoji ?? deleteField() });
  await b.commit();
}

/** "This device has received everything up to `at`" — lets the sender see Delivered. Only my own entry is writable (rules). */
export async function markChatDelivered(chatId: string, me: string, at: number) {
  await updateDoc(doc(fb().db, "chats", chatId), { [`delivered.${me}`]: at });
}

export async function markChatRead(chatId: string, me: string) {
  const { db } = fb(); const b = writeBatch(db);
  b.update(doc(db, "chats", chatId), { [`unread.${me}`]: 0 });
  await b.commit();
}

function toMessage(chatId: string, d: QueryDocumentSnapshot): Message {
  const x = d.data({ serverTimestamps: "estimate" });
  const byEmoji: Record<string, string[]> = {};
  for (const [uid, e] of Object.entries((x.reactions ?? {}) as Record<string, string>)) (byEmoji[e] ??= []).push(uid);
  return {
    id: d.id, chatId, senderId: x.senderId, text: x.text ?? "", at: millis(x.createdAt) ?? Date.now(),
    attachment: x.attachment ?? undefined, replyTo: x.replyTo ?? undefined, edited: !!x.edited, deleted: !!x.deleted,
    reactions: byEmoji, pending: d.metadata.hasPendingWrites,
    expiresAt: millis(x.expiresAt), kept: !!x.kept, keptBy: x.keptBy ?? undefined,
    ...(x.enc ? { enc: x.enc as Record<string, string>, senderDeviceId: Number(x.senderDeviceId), ...(x.ev === true ? { ev: true } : {}) } : {}),
  };
}

/** One realtime listener on the newest `size` messages, oldest → newest. Older pages are loaded on demand by raising `size`. */
export const PAGE = 60;
export function watchAll(chatId: string, cb: (m: Message[]) => void, onError: (e: unknown) => void, me?: string, size = PAGE): Unsubscribe {
  let seq = 0;
  return onSnapshot(query(collection(fb().db, "chats", chatId, "messages"), orderBy("createdAt", "asc"), limitToLast(size)), (s) => {
    const list = s.docs.map((d) => toMessage(chatId, d));
    if (!me || !list.some((m) => m.enc)) { cb(list); return; }
    const mine = ++seq; // encrypted messages are opened on this device first; only the newest snapshot is delivered
    void openEncrypted(list, me).then((out) => { if (mine === seq) cb(out); });
  }, onError);
}

async function openEncrypted(list: Message[], me: string): Promise<Message[]> {
  try { await initE2EE(me); } catch { return list.filter((m) => !m.ev).map((m) => (m.enc ? { ...m, text: "Encryption isn’t available on this device.", locked: true, encrypted: true } : m)); }
  const items: OpenedItem[] = await Promise.all(list.map(async (m): Promise<OpenedItem> => {
    if (!m.enc) return { m };
    const r = await decryptMessage(m.chatId, m.id, m.senderId, m.senderDeviceId ?? 0, m.enc, me);
    if (!r.ok) return { m: { ...m, text: r.reason, locked: true, encrypted: true } };
    // An event's kind must agree with its (visible) flag, so a message can't masquerade as an event or the other way round.
    if ((r.p.t !== "msg") !== !!m.ev) return { m: { ...m, ev: true } };
    return { p: r.p, m: { ...m, text: r.p.text, replyTo: r.p.replyTo, encrypted: true, ...(r.p.attachment ? { attachment: r.p.attachment } : {}) } };
  }));
  if (items.some((it) => it.m.enc)) await markChatEncrypted(list[0].chatId);
  // Once a chat has encrypted messages, a readable one after them can only have been added outside the app's own path: flag it.
  const firstEnc = items.findIndex((it) => it.m.enc);
  for (let i = 0; i < items.length; i++) {
    const m = items[i].m;
    if (m.deleted && m.enc === undefined) void forgetMessage(m.chatId, m.id);
    if (firstEnc >= 0 && i > firstEnc && !m.enc && !m.deleted) items[i] = { ...items[i], m: { ...m, plainInEncrypted: true } };
  }
  return applyEvents(items.map((it) => (it.m.ev && !it.p ? { m: it.m } : it)));
}

/** Edit or react in an encrypted chat: a small encrypted event, folded into the message on every device. No unread bump, no push. */
export async function sendEncEvent(chat: { id: string; memberIds: string[]; disappearAfter?: number }, me: string, ev: { t: "edit" | "react"; target: string; text?: string; emoji?: string | null }) {
  const { db } = fb(); await initE2EE(me); const ref = doc(collection(db, "chats", chat.id, "messages"));
  const e = await encryptPayload(chat, me, ref.id, { t: ev.t, text: ev.text ?? "", target: ev.target, ...(ev.t === "react" ? { emoji: ev.emoji ?? null } : {}) } as Omit<Payload, "v" | "c" | "id" | "s">);
  const msg: DocumentData = { senderId: me, senderDeviceId: e.senderDeviceId, enc: e.enc, ev: true, createdAt: serverTimestamp() };
  if (chat.disappearAfter) msg.expiresAt = Timestamp.fromMillis(Date.now() + chat.disappearAfter * 1000);
  await setDoc(ref, msg);
}

/** Group name, description and picture (the group's owner; for the older shared chat, an owner/admin — the rules enforce it). photoUrl null removes the picture. */
export const updateGroup = (chatId: string, p: { title: string; description?: string; photoUrl?: string | null }) =>
  updateDoc(doc(fb().db, "chats", chatId), {
    title: p.title.trim(),
    description: p.description?.trim() ? p.description.trim() : deleteField(),
    ...(p.photoUrl === null ? { photoUrl: deleteField() } : p.photoUrl ? { photoUrl: p.photoUrl } : {}),
  });
export const pinMessage = (chatId: string, msgId: string) => updateDoc(doc(fb().db, "chats", chatId), { pins: arrayUnion(msgId) });
export const unpinMessage = (chatId: string, msgId: string) => updateDoc(doc(fb().db, "chats", chatId), { pins: arrayRemove(msgId) });
