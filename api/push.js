"use strict";
/**
 * Kizuna push sender: one small serverless function (Vercel free tier). It replaces a paid Cloud Function.
 *
 * Setup (Vercel → Settings → Environment Variables):
 *   FIREBASE_SERVICE_ACCOUNT   the JSON of a Firebase service-account key (Firebase console → Project settings → Service accounts). KEEP PRIVATE.
 *   ALLOWED_ORIGINS            optional, comma-separated web origins allowed to call this (default: any; the caller is still authenticated).
 *
 * The caller sends its Firebase ID token. The function verifies it, checks the caller really belongs to the chat / contact request,
 * and sends only a generic payload. It never trusts message text from the client.
 */
const admin = require("firebase-admin");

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
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set");
  return admin.initializeApp({ credential: admin.credential.cert(serviceAccount(raw)) });
}

const cors = (req, res) => {
  const origin = req.headers.origin || "*";
  const allowed = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!allowed.length || allowed.includes(origin) || /^(https?:\/\/(localhost|tauri\.localhost)(:\d+)?|capacitor:\/\/localhost|https?:\/\/localhost)$/.test(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Vary", "Origin");
};

const pairId = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const DEFAULT_PREFS = { enabled: true, messages: true, groups: true, contacts: true, mentions: true, preview: "hidden", muted: {} };
const TONES = ["chime", "pop", "bell", "drop", "soft", "none"];
const DEFAULT_TONE = { direct: "chime", group: "pop", request: "bell", mention: "bell" };
/** Android channel that carries the recipient's chosen sound (the app creates the same ids). Falls back to the default channel. */
const channelFor = (p, soundKind) => {
  const s = p.sound; if (!s || typeof s !== "object") return "messages";
  const tone = s.on === false ? "none" : (TONES.includes(s[soundKind]) ? s[soundKind] : DEFAULT_TONE[soundKind]);
  return `k_${tone}_${s.vib === false ? "n" : "v"}`;
};
const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

module.exports = async (req, res) => {
  let logRef = null; let db = null;
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST only" });
  try {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization || "")?.[1];
    if (!token) return res.status(401).json({ ok: false, error: "Sign in first." });
    const a = app(); db = admin.firestore(a);
    const who = await admin.auth(a).verifyIdToken(token).catch(() => null);
    if (!who || who.email_verified !== true) return res.status(401).json({ ok: false, error: "Invalid or unverified session." });
    const me = who.uid;
    const sender = await db.doc(`members/${me}`).get();
    if (!sender.exists) return res.status(403).json({ ok: false, error: "Not a Kizuna member." });
    const senderName = String(sender.data().username || "Someone").slice(0, 40);

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const type = body.type;
    let recipients = []; let title = "Kizuna"; let pathOut = "/"; let tag = ""; let kind = "messages"; let chatData = null; let lmText = ""; let soundKind = "direct"; let text = "New message"; let senderLine = ""; let full = "";

    if (type === "test") {
      recipients = [me]; kind = "test"; text = "Test notification: push is working."; tag = `test-${me}`; pathOut = "/settings"; senderLine = text; full = text;
    } else if (type === "message") {
      const chatId = String(body.chatId || ""); if (!/^[\w-]{1,60}$/.test(chatId)) return res.status(400).json({ ok: false, error: "Bad chat." });
      const chat = await db.doc(`chats/${chatId}`).get(); if (!chat.exists) return res.status(404).json({ ok: false, error: "No such chat." });
      const c = chat.data();
      if (c.all === true) recipients = (await db.collection("members").get()).docs.map((d) => d.id).filter((id) => id !== me);
      else if (Array.isArray(c.memberIds) && c.memberIds.includes(me)) recipients = c.memberIds.filter((id) => id !== me);
      else return res.status(403).json({ ok: false, error: "Not in this chat." });
      // Only announce a message the caller really just sent in this chat.
      const lm = c.lastMessage;
      // 15 minutes: a message written while offline is announced once the phone reconnects.
      if (!lm || lm.senderId !== me || Date.now() - Number(lm.at || 0) > 900_000) return res.status(409).json({ ok: false, error: "No recent message from you in this chat." });
      if (body.messageId && lm.id !== body.messageId) return res.status(409).json({ ok: false, error: "Message mismatch." });
      // Announce each message once, even if the app retries or the response was lost on the way back.
      if (lm.id) {
        logRef = db.doc(`pushLog/${chatId}_${String(lm.id).replace(/[^\w-]/g, "").slice(0, 60)}`);
        try { await logRef.create({ at: Date.now(), expireAt: admin.firestore.Timestamp.fromMillis(Date.now() + 7 * 86400000) }); }
        catch (e) { if (e && (e.code === 6 || /ALREADY_EXISTS/.test(String(e.message)))) { logRef = null; return res.status(200).json({ ok: true, accepted: 0, attempted: 0, skipped: 0, duplicate: true }); } throw e; }
      }
      chatData = c; lmText = String(lm.text || "");
      kind = c.kind === "group" || c.all === true ? "groups" : "messages"; soundKind = kind === "groups" ? "group" : "direct";
      tag = `chat-${chatId}`; pathOut = `/chats/${chatId}`; senderLine = `${senderName} sent a message`; full = `${senderName}: ${String(lm.text || "").slice(0, 120)}`;
      if (kind === "groups" && c.title) { senderLine = `${senderName} in ${String(c.title).slice(0, 40)}`; full = `${senderLine}: ${String(lm.text || "").slice(0, 120)}`; }
    } else if (type === "contact") {
      const to = String(body.toUid || ""); if (!to || to === me) return res.status(400).json({ ok: false, error: "Bad recipient." });
      const req_ = await db.doc(`contacts/${pairId(me, to)}`).get();
      const d = req_.data();
      if (!req_.exists || d.from !== me || d.to !== to || d.status !== "pending") return res.status(409).json({ ok: false, error: "No pending request." });
      recipients = [to]; kind = "contacts"; soundKind = "request"; tag = `contact-${pairId(me, to)}`; pathOut = "/settings"; senderLine = `${senderName} sent you a contact request`; full = senderLine;
    } else if (type === "invite") {
      const chatId = String(body.chatId || ""); if (!/^[\w-]{1,60}$/.test(chatId)) return res.status(400).json({ ok: false, error: "Bad chat." });
      const chat = await db.doc(`chats/${chatId}`).get(); if (!chat.exists) return res.status(404).json({ ok: false, error: "No such chat." });
      const c = chat.data();
      if (c.kind !== "group" || c.all === true || c.ownerId !== me || !Array.isArray(c.memberIds)) return res.status(403).json({ ok: false, error: "Only a group’s owner can invite." });
      const want = Array.isArray(body.toUids) ? body.toUids.map(String).slice(0, 20) : [];
      recipients = want.filter((u) => u !== me && c.memberIds.includes(u));
      kind = "invites"; soundKind = "mention"; tag = `invite-${chatId}`; pathOut = `/chats/${chatId}`; title = "Kizuna";
      senderLine = `${senderName} added you to ${String(c.title || "a group").slice(0, 40)}`; full = senderLine;
    } else return res.status(400).json({ ok: false, error: "Unknown type." });

    const sent = []; let accepted = 0; let attempted = 0; let skipped = 0;
    for (const uid of recipients) {
      const p = { ...DEFAULT_PREFS, ...((await db.doc(`notifPrefs/${uid}`).get()).data() || {}) };
      const muted = (p.muted && p.muted[(pathOut.split("/")[2] || "")] === true);
      // An @mention in a group is announced even if group alerts are off (per-chat mute and the master switch still win).
      let mention = false;
      if (kind === "groups" && chatData && chatData.e2ee !== true && lmText && p.mentions !== false) {
        const m = (await db.doc(`members/${uid}`).get()).data() || {};
        const names = [m.username, m.handle].filter((x) => typeof x === "string" && x.length >= 2).map(escapeRe);
        mention = names.length > 0 && new RegExp(`(^|\\s)@(${names.join("|")})(?![\\w])`, "i").test(lmText);
      }
      const group = kind === "invites" ? p.groups !== false && p.mentions !== false : p[kind] !== false;
      if (kind !== "test" && (!p.enabled || muted || !(mention || group))) { skipped++; continue; }
      const rk = mention ? "mention" : soundKind;
      const bodyText = kind === "test" ? text : kind === "contacts" ? (p.preview === "hidden" ? "New contact request" : senderLine) : kind === "invites" ? (p.preview === "hidden" ? "You were added to a group" : senderLine) : mention ? (p.preview === "hidden" ? "You were mentioned" : `${senderName} mentioned you`) : p.preview === "full" ? full : p.preview === "sender" ? senderLine : "New message";
      const devices = await db.collection(`pushTokens/${uid}/devices`).get();
      const toks = devices.docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => typeof d.token === "string");
      if (!toks.length) { skipped++; continue; }
      const data = { title, body: bodyText, path: pathOut, tag };
      const android = toks.filter((t) => t.platform === "android"); const web = toks.filter((t) => t.platform !== "android");
      const batches = [];
      if (android.length) batches.push({ list: android, msg: { notification: { title, body: bodyText }, data, android: { priority: "high", ttl: 86400000, collapseKey: tag, notification: { channelId: channelFor(p, rk), tag, visibility: "private" } } } });
      if (web.length) batches.push({ list: web, msg: { data, webpush: { headers: { Urgency: "high", TTL: "86400" } } } });
      for (const b of batches) {
        const r = await admin.messaging(a).sendEachForMulticast({ tokens: b.list.map((t) => t.token), ...b.msg });
        attempted += b.list.length;
        r.responses.forEach((resp, i) => {
          if (resp.success) { accepted++; return; }
          const code = resp.error && resp.error.code;
          if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") sent.push(db.doc(`pushTokens/${uid}/devices/${b.list[i].id}`).delete().catch(() => {}));
        });
      }
    }
    await Promise.all(sent);
    return res.status(200).json({ ok: true, accepted, attempted, skipped });
  } catch (e) {
    // The message wasn't announced: forget the marker so the app's retry can try again.
    if (logRef) await logRef.delete().catch(() => {});
    console.error("push failed", e);
    return res.status(500).json({ ok: false, error: "Push service error." });
  }
};
