"use strict";
/**
 * Kizuna calling service (Vercel serverless, same project as api/push.js).
 *
 * Environment (Vercel → Settings → Environment Variables). None of these may ever be put in the app, in Firestore or in Git:
 *   LIVEKIT_URL                   your LiveKit Cloud project URL, e.g. wss://your-project.livekit.cloud (public; the app is handed it with each call).
 *   LIVEKIT_API_KEY               LiveKit API key. SERVER ONLY.
 *   LIVEKIT_API_SECRET            LiveKit API secret. SERVER ONLY.
 *   FIREBASE_SERVICE_ACCOUNT      same service-account JSON api/push.js uses.
 *   CALL_MONTHLY_LIMIT_MINUTES    optional. New calls stop at this many estimated participant-minutes per month (default 3000).
 *   CALL_WARN_FRACTION            optional. Warn the owner once usage passes this share of the limit (default 0.8).
 *   ALLOWED_ORIGINS               optional, as for push.
 *
 * Every request carries the caller's Firebase ID token. Membership, the 5-person limit, the ringing window and the usage guard
 * are all decided HERE; the app is never trusted. Clients cannot write to `calls` at all (see firestore.rules); this service does.
 * LiveKit access tokens are issued per person, expire in minutes, and are never stored.
 */
const crypto = require("crypto");
const admin = require("firebase-admin");

const LIMIT = 5;                    // total participants including the caller
const RING_MS = 45_000;             // how long an invitation rings before it counts as missed
const ROOM_MAX_MS = 2 * 3600_000;   // hard cap on call length; the room is deleted (everyone disconnected) when it is reached
const TOKEN_TTL_S = 600;            // an access token must be used within 10 minutes

function serviceAccount(raw) {
  // Accepts the key file pasted as-is, as one line, wrapped in quotes, or base64-encoded.
  const t = String(raw).trim();
  const attempts = [() => JSON.parse(t), () => JSON.parse(t.replace(/^['"]|['"]$/g, "")), () => JSON.parse(Buffer.from(t, "base64").toString("utf8"))];
  let o; for (const a of attempts) { try { o = a(); if (typeof o === "string") o = JSON.parse(o); if (o && typeof o === "object") break; } catch { o = undefined; } }
  if (!o || typeof o !== "object") throw new Error("unreadable key");
  if (o.private_key) o.private_key = String(o.private_key).replace(/\\n/g, "\n");
  return o;
}
function app() {
  if (admin.apps.length) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Fail(503, "Server setup: FIREBASE_SERVICE_ACCOUNT is missing in Vercel (add it, then redeploy).");
  try { return admin.initializeApp({ credential: admin.credential.cert(serviceAccount(raw)) }); }
  catch { throw new Fail(503, "Server setup: FIREBASE_SERVICE_ACCOUNT in Vercel isn’t valid (paste the whole key file, then redeploy)."); }
}
const cors = (req, res) => {
  const origin = req.headers.origin || "*";
  const allowed = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!allowed.length || allowed.includes(origin) || /^(https?:\/\/(localhost|tauri\.localhost)(:\d+)?|capacitor:\/\/localhost|https?:\/\/localhost)$/.test(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Vary", "Origin");
};

class Fail extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }

const b64u = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
function livekitConfig() {
  const url = String(process.env.LIVEKIT_URL || "").trim(); const key = process.env.LIVEKIT_API_KEY; const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) throw new Fail(503, "Calling isn’t set up on the server yet.");
  if (!/^wss?:\/\/[^\s/]+/i.test(url)) throw new Fail(503, "Server setup: LIVEKIT_URL must look like wss://your-project.livekit.cloud (then redeploy).");
  return { url: url.replace(/\/+$/, ""), http: url.replace(/^ws/i, "http").replace(/\/+$/, ""), key, secret };
}
/** A LiveKit access token is an HS256 JWT signed with the API secret. */
function jwt(cfg, claims, ttlS) {
  const nowS = Math.floor(Date.now() / 1000);
  const head = b64u({ alg: "HS256", typ: "JWT" });
  const body = b64u({ iss: cfg.key, nbf: nowS - 5, exp: nowS + ttlS, jti: crypto.randomBytes(8).toString("hex"), ...claims });
  return `${head}.${body}.${crypto.createHmac("sha256", cfg.secret).update(`${head}.${body}`).digest("base64url")}`;
}
/** LiveKit's room-service API (Twirp over HTTPS, JSON). Needs a roomCreate grant. */
async function lk(method, body) {
  const cfg = livekitConfig();
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 10_000);
  try {
    const r = await fetch(`${cfg.http}/twirp/livekit.RoomService/${method}`, { method: "POST", headers: { Authorization: `Bearer ${jwt(cfg, { video: { roomCreate: true } }, 60)}`, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
    if (!r.ok) {
      if (method === "DeleteRoom" && r.status === 404) return {};
      if (r.status === 401 || r.status === 403) throw new Fail(502, "Server setup: LiveKit rejected LIVEKIT_API_KEY / LIVEKIT_API_SECRET (check them and LIVEKIT_URL in Vercel, then redeploy).");
      throw new Fail(502, `LiveKit couldn’t set up the call (HTTP ${r.status}).`);
    }
    return await r.json().catch(() => ({}));
  } catch (e) { if (e instanceof Fail) throw e; throw new Fail(502, "LiveKit couldn’t be reached to set up the call."); }
  finally { clearTimeout(t); }
}
const monthKey = (ms) => new Date(ms).toISOString().slice(0, 7);
const limitMinutes = () => Math.max(1, Number(process.env.CALL_MONTHLY_LIMIT_MINUTES) || 3000);
const freeAllowance = () => Math.max(1, Number(process.env.CALL_FREE_ALLOWANCE_MINUTES) || 5000);
const warnFraction = () => { const f = Number(process.env.CALL_WARN_FRACTION); return f > 0 && f < 1 ? f : 0.8; };

async function ledger(db, ms) { const s = await db.doc(`callUsage/${monthKey(ms)}`).get(); const d = s.exists ? s.data() : {}; return { audioMinutes: d.audioMinutes || 0, videoMinutes: d.videoMinutes || 0, calls: d.calls || 0, total: (d.audioMinutes || 0) + (d.videoMinutes || 0) }; }

async function meetingToken(call, uid, name, video) {
  const cfg = livekitConfig();
  // Voice calls may only publish the microphone; video calls microphone + camera. Screen sharing is never allowed. No data channel.
  return jwt(cfg, { sub: uid, name, video: { room: call.roomName, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false, canUpdateOwnMetadata: false, canPublishSources: video ? ["microphone", "camera"] : ["microphone"] } }, TOKEN_TTL_S);
}

/** Adds one person's time to the monthly ledger exactly once, however many times leave/end/sweep fire. */
async function finalizeParticipant(db, callRef, call, uid, leftAt) {
  const pref = callRef.collection("participants").doc(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(pref);
    if (!snap.exists) return;
    const p = snap.data();
    if (p.counted === true || typeof p.joinedAt !== "number") return;
    const end = Math.min(leftAt, call.roomExpMs || leftAt);
    const minutes = Math.max(0, Math.ceil((end - p.joinedAt) / 60_000));
    tx.update(pref, { status: "left", leftAt: end, counted: true, minutes });
    const f = admin.firestore.FieldValue;
    tx.set(db.doc(`callUsage/${monthKey(end)}`), { [call.callType === "video" ? "videoMinutes" : "audioMinutes"]: f.increment(minutes), updatedAt: Date.now() }, { merge: true });
  });
}

async function closeCall(db, callRef, call, status, reason, at) {
  const parts = await callRef.collection("participants").get();
  for (const d of parts.docs) if (d.data().status === "joined") await finalizeParticipant(db, callRef, call, d.id, at);
  await callRef.update({ status, endReason: reason, endedAt: at, open: false, openUntil: admin.firestore.FieldValue.delete() });
  for (const u of call.memberIds) if (u !== call.createdBy) await db.doc(`callInvites/${u}/items/${callRef.id}`).set({ open: false, status }, { merge: true }).catch(() => {});
  try { await lk("DeleteRoom", { room: call.roomName }); } catch (e) { console.error("room cleanup failed", String(e.message || e).slice(0, 120)); }
}

/** Closes calls whose room has expired (their people never told us they left). Runs opportunistically on every request. */
async function sweep(db, now) {
  const stale = await db.collection("calls").where("openUntil", "<", now).limit(20).get();
  for (const d of stale.docs) { const c = d.data(); try { await closeCall(db, d.ref, c, "ended", "expired", c.roomExpMs || now); } catch (e) { console.error("sweep failed", d.id); } }
}

async function notify(a, db, uids, p) {
  let sent = 0;
  for (const uid of uids) {
    const prefs = (await db.doc(`notifPrefs/${uid}`).get()).data() || {};
    if (prefs.enabled === false) continue;
    const devs = (await db.collection(`pushTokens/${uid}/devices`).get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => typeof d.token === "string");
    if (!devs.length) continue;
    const data = { title: "Kizuna", body: p.body, path: p.path, tag: p.tag };
    const android = devs.filter((d) => d.platform === "android"); const web = devs.filter((d) => d.platform !== "android");
    const msgs = [];
    if (android.length) msgs.push({ list: android, msg: { notification: { title: "Kizuna", body: p.body }, data, android: { priority: "high", ttl: p.ttl, collapseKey: p.tag, notification: { channelId: "messages", tag: p.tag, visibility: "private" } } } });
    if (web.length) msgs.push({ list: web, msg: { data, webpush: { headers: { Urgency: "high", TTL: String(Math.ceil(p.ttl / 1000)) } } } });
    for (const b of msgs) { const r = await admin.messaging(a).sendEachForMulticast({ tokens: b.list.map((t) => t.token), ...b.msg }); sent += r.responses.filter((x) => x.success).length; }
  }
  return sent;
}

async function chatMembers(db, chatId, me) {
  if (!/^[\w-]{1,60}$/.test(chatId)) throw new Fail(400, "Bad chat.");
  const chat = await db.doc(`chats/${chatId}`).get();
  if (!chat.exists) throw new Fail(404, "No such chat.");
  const c = chat.data();
  const ids = c.all === true ? (await db.collection("members").get()).docs.map((d) => d.id) : Array.isArray(c.memberIds) ? c.memberIds.map(String) : [];
  if (!ids.includes(me)) throw new Fail(403, "You’re not in this chat.");
  return { c, ids };
}

const view = (id, call, extra) => ({ ok: true, callId: id, callType: call.callType, scope: call.callScope, ...extra });

const actions = {
  async start({ db, a, me, name, body, now }) {
    const callType = body.callType === "video" ? "video" : body.callType === "voice" ? "voice" : null;
    if (!callType) throw new Fail(400, "Choose voice or video.");
    const { c, ids } = await chatMembers(db, String(body.chatId || ""), me);
    const others = ids.filter((u) => u !== me);
    if (!others.length) throw new Fail(400, "There’s nobody to call in this chat.");
    const scope = c.kind === "group" || c.all === true ? "group" : "direct";
    if (scope === "direct" && ids.length !== 2) throw new Fail(400, "Direct calls are between two people.");

    // A repeated tap, or a second device, gets the call that already exists instead of a duplicate.
    const open = await db.collection("calls").where("chatId", "==", String(body.chatId)).where("open", "==", true).get();
    for (const d of open.docs) {
      const o = d.data();
      if (o.openUntil < now || (o.status === "ringing" && o.ringUntil < now && o.createdBy !== me)) continue;
      if (o.createdBy === me && o.status === "ringing") { const token = await meetingToken(o, me, name, o.callType === "video"); return view(d.id, o, { serverUrl: livekitConfig().url, token, existing: true, roomExpMs: o.roomExpMs }); }
      throw new Fail(409, "A call is already in progress in this chat.", { callId: d.id });
    }
    const mine = await db.collection("calls").where("createdBy", "==", me).where("open", "==", true).get();
    if (mine.docs.some((d) => d.data().openUntil >= now && d.data().chatId !== String(body.chatId))) throw new Fail(409, "You’re already in another call.");

    const led = await ledger(db, now);
    if (led.total >= limitMinutes()) throw new Fail(429, "Calls are paused for this month to avoid unexpected charges.", { code: "usage" });

    const ref = db.collection("calls").doc(); const callId = ref.id;
    const roomName = `k${crypto.randomBytes(9).toString("hex")}`;
    const roomExpMs = now + ROOM_MAX_MS;
    const serverUrl = livekitConfig().url;
    await lk("CreateRoom", { name: roomName, maxParticipants: LIMIT, emptyTimeout: 60, departureTimeout: 20 });
    const call = { chatId: String(body.chatId), createdBy: me, createdByName: name, callType, callScope: scope, status: "ringing", roomName, participantLimit: LIMIT, memberIds: ids, createdAt: now, startedAt: null, endedAt: null, ringUntil: now + RING_MS, roomExpMs, open: true, openUntil: roomExpMs };
    try {
      const token = await meetingToken(call, me, name, callType === "video");
      const batch = db.batch();
      batch.set(ref, call);
      batch.set(ref.collection("participants").doc(me), { uid: me, displayName: name, status: "joined", joinedAt: now, leftAt: null, counted: false });
      // One small invitation document per invitee: it is what their app listens to (no cross-call queries, no composite indexes).
      for (const u of others) batch.set(db.doc(`callInvites/${u}/items/${callId}`), { callId, chatId: call.chatId, createdBy: me, createdByName: name, callType, callScope: scope, status: "ringing", ringUntil: call.ringUntil, roomExpMs, open: true, expireAt: admin.firestore.Timestamp.fromMillis(roomExpMs + 7 * 86400_000) });
      batch.set(db.doc(`callUsage/${monthKey(now)}`), { calls: admin.firestore.FieldValue.increment(1), updatedAt: now }, { merge: true });
      await batch.commit();
      await notify(a, db, others, { body: callType === "video" ? "Incoming video call" : "Incoming voice call", path: `/chats/${call.chatId}`, tag: `call-${callId}`, ttl: RING_MS }).catch((e) => console.error("call push failed", String(e.message || e).slice(0, 100)));
      return view(callId, call, { roomExpMs, serverUrl, token, warn: led.total >= limitMinutes() * warnFraction() });
    } catch (e) { await lk("DeleteRoom", { room: roomName }).catch(() => {}); throw e; }
  },

  async join({ db, me, name, body, now }) {
    const ref = db.doc(`calls/${String(body.callId || "").replace(/[^\w-]/g, "")}`);
    const out = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Fail(404, "This call has ended.");
      const c = snap.data();
      if (!c.memberIds.includes(me)) throw new Fail(403, "You’re not invited to this call.");
      if (!c.open || c.openUntil < now) throw new Fail(410, "This call has ended.");
      if (c.status === "ringing" && c.ringUntil < now) throw new Fail(410, "This call wasn’t answered in time.");
      const parts = await tx.get(ref.collection("participants"));
      const joined = parts.docs.filter((d) => d.data().status === "joined");
      const mine = parts.docs.find((d) => d.id === me);
      if (mine && mine.data().status === "joined") throw new Fail(409, "You’re already in this call on another device.");
      if (joined.length >= LIMIT) throw new Fail(409, "This call is full (5 people).");
      tx.set(ref.collection("participants").doc(me), { uid: me, displayName: name, status: "joined", joinedAt: now, leftAt: null, counted: false });
      tx.update(ref, { status: "active", ...(c.startedAt ? {} : { startedAt: now }) });
      return c;
    });
    if ((await ledger(db, now)).total >= limitMinutes()) throw new Fail(429, "Calls are paused for this month to avoid unexpected charges.", { code: "usage" });
    try { const token = await meetingToken(out, me, name, out.callType === "video"); return view(ref.id, out, { serverUrl: livekitConfig().url, token, roomExpMs: out.roomExpMs }); }
    catch (e) { await ref.collection("participants").doc(me).delete().catch(() => {}); throw e; }
  },

  async decline({ db, me, name, body, now }) {
    const ref = db.doc(`calls/${String(body.callId || "").replace(/[^\w-]/g, "")}`);
    const snap = await ref.get(); if (!snap.exists) return { ok: true };
    const c = snap.data();
    if (!c.memberIds.includes(me) || c.createdBy === me) throw new Fail(403, "Not your invitation.");
    if (!c.open) return { ok: true };
    const p = ref.collection("participants").doc(me);
    if (!(await p.get()).exists) await p.set({ uid: me, displayName: name, status: "declined", reason: body.reason === "busy" ? "busy" : "declined", joinedAt: null, leftAt: now, counted: true });
    if (c.callScope === "direct" && c.status === "ringing") await closeCall(db, ref, c, "ended", body.reason === "busy" ? "busy" : "declined", now);
    return { ok: true };
  },

  async leave({ db, me, body, now }) {
    const ref = db.doc(`calls/${String(body.callId || "").replace(/[^\w-]/g, "")}`);
    const snap = await ref.get(); if (!snap.exists) return { ok: true };
    const c = snap.data();
    if (!c.memberIds.includes(me)) throw new Fail(403, "Not your call.");
    if (!c.open) return { ok: true };
    await finalizeParticipant(db, ref, c, me, now);
    const parts = await ref.collection("participants").get();
    const left = parts.docs.filter((d) => d.data().status === "joined").length;
    if (c.status === "ringing" && c.createdBy === me) await closeCall(db, ref, c, "cancelled", "cancelled", now);
    else if (c.callScope === "direct" || left === 0) await closeCall(db, ref, c, "ended", "left", now);
    return { ok: true };
  },

  /** The caller's app reports that nobody answered. Only valid once the ringing window has really passed. */
  async timeout({ db, a, me, body, now }) {
    const ref = db.doc(`calls/${String(body.callId || "").replace(/[^\w-]/g, "")}`);
    const snap = await ref.get(); if (!snap.exists) return { ok: true };
    const c = snap.data();
    if (c.createdBy !== me) throw new Fail(403, "Only the caller can do that.");
    if (!c.open || c.status !== "ringing") return { ok: true };
    if (now < c.ringUntil - 2000) throw new Fail(409, "Still ringing.");
    await closeCall(db, ref, c, "missed", "no-answer", now);
    await notify(a, db, c.memberIds.filter((u) => u !== me), { body: "Missed call", path: `/chats/${c.chatId}`, tag: `call-${ref.id}`, ttl: 86_400_000 }).catch(() => {});
    return { ok: true };
  },

  async usage({ db, me, now }) {
    const m = await db.doc(`members/${me}`).get();
    if (!m.exists || m.data().role !== "owner") throw new Fail(403, "Owner only.");
    const cur = await ledger(db, now); const prev = await ledger(db, now - 31 * 86400_000);
    const lim = limitMinutes();
    return { ok: true, month: monthKey(now), ...cur, limit: lim, freeAllowance: freeAllowance(), warnAt: Math.round(lim * warnFraction()), state: cur.total >= lim ? "paused" : cur.total >= lim * warnFraction() ? "warning" : "ok", previous: { month: monthKey(now - 31 * 86400_000), ...prev } };
  },
};

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST only" });
  try {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization || "")?.[1];
    if (!token) return res.status(401).json({ ok: false, error: "Sign in first." });
    const a = app(); const db = admin.firestore(a);
    const who = await admin.auth(a).verifyIdToken(token).catch(() => null);
    if (!who || who.email_verified !== true) return res.status(401).json({ ok: false, error: "Invalid or unverified session." });
    const me = who.uid;
    const member = await db.doc(`members/${me}`).get();
    if (!member.exists) return res.status(403).json({ ok: false, error: "Not a Kizuna member." });
    const name = String(member.data().username || "Someone").slice(0, 40);
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const fn = Object.prototype.hasOwnProperty.call(actions, body.action) ? actions[body.action] : null;
    if (!fn) return res.status(400).json({ ok: false, error: "Unknown action." });
    const now = Date.now();
    await sweep(db, now).catch(() => {});
    const out = await fn({ db, a, me, name, body, now });
    return res.status(200).json(out);
  } catch (e) {
    if (e instanceof Fail) return res.status(e.status).json({ ok: false, error: e.message, ...(e.extra || {}) });
    console.error("call failed", String((e && e.message) || e).slice(0, 200));
    return res.status(500).json({ ok: false, error: "Call service error." });
  }
};
module.exports.LIMIT = LIMIT;
