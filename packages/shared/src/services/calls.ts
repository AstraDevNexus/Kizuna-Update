import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { fb } from "./firebase";
import { PUSH_API } from "./push";

export type CallType = "voice" | "video";
export type CallScope = "direct" | "group";
/** The call service lives next to the push service on the same Vercel project. Empty = calling isn't configured in this build. */
export const CALL_API = (((import.meta.env.VITE_CALL_API_URL as string | undefined) ?? "").trim()) || (PUSH_API ? PUSH_API.replace(/\/push\/?$/, "/call") : "");
export const callsConfigured = CALL_API !== "" && CALL_API !== PUSH_API;
export const MAX_CALL_PEOPLE = 5;

export interface Invite { callId: string; chatId: string; createdBy: string; createdByName: string; callType: CallType; callScope: CallScope; status: string; ringUntil: number; open: boolean }
export interface CallJoin { ok: true; callId: string; callType: CallType; scope: CallScope; serverUrl: string; token: string; roomExpMs?: number; warn?: boolean }
export interface CallUsage { ok: true; month: string; audioMinutes: number; videoMinutes: number; calls: number; total: number; limit: number; freeAllowance: number; warnAt: number; state: "ok" | "warning" | "paused"; previous: { month: string; total: number } }

export class CallError extends Error { constructor(message: string, public status = 0, public code?: string, public callId?: string) { super(message); } }

/** Every request carries the caller's Firebase ID token; the server decides everything (membership, limits, usage). */
export async function callApi<T = { ok: true }>(action: string, body: Record<string, unknown> = {}, opts: { keepalive?: boolean } = {}): Promise<T> {
  if (!callsConfigured) throw new CallError("Calling isn’t set up in this build.");
  const idToken = await fb().auth.currentUser?.getIdToken();
  if (!idToken) throw new CallError("Sign in again to make calls.", 401);
  let r: Response;
  try { r = await fetch(CALL_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ action, ...body }), keepalive: opts.keepalive }); }
  catch { throw new CallError("Couldn’t reach the call service. Check your connection."); }
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; code?: string; callId?: string };
  if (!r.ok || j.ok === false) throw new CallError(j.error ?? "The call service had a problem.", r.status, j.code, j.callId);
  return j as T;
}

/** Live list of this person's open invitations. Calls are written by the server only; the app just reads. */
export function watchInvites(uid: string, cb: (list: Invite[]) => void, onError: () => void): () => void {
  const q = query(collection(fb().db, "callInvites", uid, "items"), where("open", "==", true));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => d.data() as Invite)), onError);
}
/** Status of one call I'm in (so I notice when the other side ends it). */
export function watchCall(callId: string, cb: (c: { status: string; open: boolean; endReason?: string; startedAt?: number | null } | null) => void): () => void {
  return onSnapshot(doc(fb().db, "calls", callId), (s) => cb(s.exists() ? (s.data() as { status: string; open: boolean; endReason?: string; startedAt?: number | null }) : null), () => cb(null));
}
