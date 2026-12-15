import { TERMS_VERSION } from "./legal";
import {
  collection, deleteDoc, doc, getDoc, getDocFromServer, increment, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch, type Unsubscribe,
} from "firebase/firestore";
import { ref as rtRef, remove as rtRemove, set as rtSet } from "firebase/database";
import { fb, isPresenceConfigured } from "./firebase";
import type { AvatarSpec, Role } from "../types";

export const MAX_MEMBERS = 20;
export interface Profile { uid: string; username: string; role: Role; avatar: AvatarSpec; /** unique @name, if the member has chosen one */ handle?: string }
export interface Invite { email: string; role: Exclude<Role, "owner">; createdAt?: number }
/** Invitations stop working after this many days (enforced by the security rules too). */
export const INVITE_TTL_DAYS = 30;
export const isInviteExpired = (i: Pick<Invite, "createdAt">, now = Date.now()) => !!i.createdAt && now > i.createdAt + INVITE_TTL_DAYS * 86_400_000;

const toProfile = (uid: string, d: Record<string, unknown>): Profile => ({
  uid, username: String(d.username), role: d.role as Role, avatar: d.avatar as AvatarSpec, handle: typeof d.handle === "string" ? d.handle : undefined,
});
/** Realtime Database keys can't contain "." — mirrors the rule's  email.replace('.', ',') */
export const emailKey = (email: string) => email.trim().toLowerCase().replace(/\./g, ",");

export async function getMyProfile(uid: string): Promise<Profile | null> {
  const s = await getDoc(doc(fb().db, "members", uid));
  return s.exists() ? toProfile(uid, s.data()) : null;
}

export function watchMembers(cb: (p: Profile[]) => void, onError: (e: unknown) => void): Unsubscribe {
  return onSnapshot(query(collection(fb().db, "members"), orderBy("createdAt")), (snap) => cb(snap.docs.map((d) => toProfile(d.id, d.data()))), onError);
}

export function watchRosterCount(cb: (n: number) => void): Unsubscribe {
  return onSnapshot(doc(fb().db, "meta", "roster"), (s) => cb(Number(s.data()?.count ?? 0)), () => cb(0));
}

/** Looks up my own invite (rules let me read only the doc matching my verified email). */
export async function getMyInvite(email: string): Promise<Invite | null> {
  const id = email.toLowerCase();
  const s = await getDoc(doc(fb().db, "invites", id));
  return s.exists() ? { email: id, role: s.data().role, createdAt: s.data().createdAt?.toMillis?.() } : null;
}

/** Joins the circle: member doc + seat counter + private email + invite consumption in ONE atomic batch. */
export async function claimInvite(uid: string, email: string, username: string, avatar: AvatarSpec, role: Role) {
  const { db } = fb();
  const b = writeBatch(db);
  b.set(doc(db, "members", uid), { username: username.trim(), role, avatar, createdAt: serverTimestamp(), termsVersion: TERMS_VERSION, termsAt: serverTimestamp() });
  b.update(doc(db, "meta", "roster"), { count: increment(1) });
  b.set(doc(db, "private", uid), { email: email.toLowerCase() });
  b.delete(doc(db, "invites", email.toLowerCase()));
  await b.commit();
}

/** Older accounts may have no private email record; create it so the owner can manage presence access. */
export async function ensurePrivateRecord(uid: string, email: string) {
  const { db } = fb(); const ref = doc(db, "private", uid);
  if (!(await getDoc(ref)).exists()) await setDoc(ref, { email: email.toLowerCase() });
}

/** Owner only: promote a member to admin or demote an admin (the rules also forbid touching the owner role). */
export const setMemberRole = (uid: string, role: "member" | "admin") => updateDoc(doc(fb().db, "members", uid), { role });

/** Saves my profile, then reads it back from the server so "Saved" only appears when it really is stored for every device. */
export async function updateMyProfile(uid: string, username: string, avatar: AvatarSpec) {
  const ref = doc(fb().db, "members", uid);
  await updateDoc(ref, { username: username.trim(), avatar });
  const back = (await getDocFromServer(ref)).data()?.avatar as AvatarSpec | undefined;
  if ((back?.photo ?? null) !== (avatar.photo ?? null)) throw new Error("The picture didn’t reach the server. Check your connection and try again.");
}

// ---- owner tools ----
export function watchInvites(cb: (i: Invite[]) => void): Unsubscribe {
  return onSnapshot(collection(fb().db, "invites"), (s) => cb(s.docs.map((d) => ({ email: d.id, role: d.data().role, createdAt: d.data().createdAt?.toMillis?.() }))), () => cb([]));
}

/** Returns { presence: false } if the Realtime Database allow-list couldn't be updated (invite itself still worked). */
export async function createInvite(ownerUid: string, email: string, role: Invite["role"]) {
  const clean = email.trim().toLowerCase();
  await setDoc(doc(fb().db, "invites", clean), { role, invitedBy: ownerUid, createdAt: serverTimestamp() });
  return { presence: await setPresenceAccess(clean, true) };
}
export async function revokeInvite(email: string) {
  await deleteDoc(doc(fb().db, "invites", email));
  await setPresenceAccess(email, false);
}
export async function removeMember(uid: string) {
  const { db } = fb();
  const email = (await getDoc(doc(db, "private", uid))).data()?.email as string | undefined;
  const b = writeBatch(db);
  b.delete(doc(db, "members", uid)); b.delete(doc(db, "private", uid));
  b.update(doc(db, "meta", "roster"), { count: increment(-1) });
  await b.commit();
  if (email) await setPresenceAccess(email, false);
}

async function setPresenceAccess(email: string, allow: boolean): Promise<boolean> {
  const { rtdb } = fb();
  if (!isPresenceConfigured || !rtdb) return false;
  try { await (allow ? rtSet(rtRef(rtdb, `allow/${emailKey(email)}`), true) : rtRemove(rtRef(rtdb, `allow/${emailKey(email)}`))); return true; }
  catch { return false; }
}
