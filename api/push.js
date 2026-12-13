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

function app() {
  if (admin.apps.length) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set");
  return admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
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
const DEFAULT_PREFS = { enabled: true, messages: true, groups: true, contacts: true, preview: "hidden", muted: {} };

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
    const sender = await db.doc(`members/${me}`).get();
    if (!sender.exists) return res.status(403).json({ ok: false, error: "Not a Kizuna member." });
    const senderName = String(sender.data().username || "Someone").slice(0, 40);

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const type = body.type;
    let recipients = []; let title = "Kizuna"; let pathOut = "/"; let tag = ""; let kind = "messages"; let text = "New message"; let senderLine = ""; let full = "";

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
      if (!lm || lm.senderId !== me || Date.now() - Number(lm.at || 0) > 120_000) return res.status(409).json({ ok: false, error: "No recent message from you in this chat." });
      if (body.messageId && lm.id !== body.messageId) return res.status(409).json({ ok: false, error: "Message mismatch." });
      kind = c.kind === "group" || c.all === true ? "groups" : "messages";
      tag = `chat-${chatId}`; pathOut = `/chats/${chatId}`; senderLine = `${senderName} sent a message`; full = `${senderName}: ${String(lm.text || "").slice(0, 120)}`;
      if (kind === "groups" && c.title) { senderLine = `${senderName} in ${String(c.title).slice(0, 40)}`; full = `${senderLine}: ${String(lm.text || "").slice(0, 120)}`; }
    } else if (type === "contact") {
      const to = String(body.toUid || ""); if (!to || to === me) return res.status(400).json({ ok: false, error: "Bad recipient." });
      const req_ = await db.doc(`contacts/${pairId(me, to)}`).get();
      const d = req_.data();
      if (!req_.exists || d.from !== me || d.to !== to || d.status !== "pending") return res.status(409).json({ ok: false, error: "No pending request." });
      recipients = [to]; kind = "contacts"; tag = `contact-${pairId(me, to)}`; pathOut = "/settings"; senderLine = `${senderName} sent you a contact request`; full = senderLine;
    } else return res.status(400).json({ ok: false, error: "Unknown type." });

    const sent = []; let accepted = 0; let attempted = 0; let skipped = 0;
    for (const uid of recipients) {
      const p = { ...DEFAULT_PREFS, ...((await db.doc(`notifPrefs/${uid}`).get()).data() || {}) };
      const muted = (p.muted && p.muted[(pathOut.split("/")[2] || "")] === true);
      if (kind !== "test" && (!p.enabled || p[kind] === false || muted)) { skipped++; continue; }
      const bodyText = kind === "test" ? text : kind === "contacts" ? (p.preview === "hidden" ? "New contact request" : senderLine) : p.preview === "full" ? full : p.preview === "sender" ? senderLine : "New message";
      const devices = await db.collection(`pushTokens/${uid}/devices`).get();
      const toks = devices.docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => typeof d.token === "string");
      if (!toks.length) { skipped++; continue; }
      const data = { title, body: bodyText, path: pathOut, tag };
      const android = toks.filter((t) => t.platform === "android"); const web = toks.filter((t) => t.platform !== "android");
      const batches = [];
      if (android.length) batches.push({ list: android, msg: { notification: { title, body: bodyText }, data, android: { priority: "high", collapseKey: tag, notification: { channelId: "messages", tag, visibility: "private" } } } });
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
    console.error("push failed", e);
    return res.status(500).json({ ok: false, error: "Push service error." });
  }
};
