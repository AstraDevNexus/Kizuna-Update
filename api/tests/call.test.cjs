// Runs api/call.js against an in-memory fake of firebase-admin and a fake LiveKit room-service API (no network, no real project, no real key).
const Module = require("module"); const test = require("node:test"); const assert = require("node:assert/strict");
const store = new Map(); const pushes = []; const lkCalls = []; let nextId = 1;
const INC = Symbol("inc"), DEL = Symbol("del");
const apply = (base, patch) => { const o = { ...(base || {}) }; for (const [k, v] of Object.entries(patch)) { if (v && v.__t === INC) o[k] = (o[k] || 0) + v.n; else if (v && v.__t === DEL) delete o[k]; else o[k] = v; } return o; };
const docRef = (p) => ({ path: p, id: p.split("/").pop(),
  get: async () => ({ exists: store.has(p), data: () => store.get(p), id: p.split("/").pop(), ref: docRef(p) }),
  set: async (v, opt) => { store.set(p, opt && opt.merge ? apply(store.get(p), v) : apply({}, v)); },
  update: async (v) => { if (!store.has(p)) throw new Error("NOT_FOUND"); store.set(p, apply(store.get(p), v)); },
  delete: async () => { store.delete(p); },
  collection: (n) => colRef(`${p}/${n}`) });
const colRef = (p, filters = [], lim = 1e9) => ({ path: p,
  doc: (id) => docRef(`${p}/${id || "auto" + nextId++}`),
  where: (f, op, v) => colRef(p, [...filters, [f, op, v]], lim), limit: (n) => colRef(p, filters, n),
  get: async () => ({ docs: [...store.keys()].filter((k) => k.startsWith(p + "/") && !k.slice(p.length + 1).includes("/")).map((k) => ({ id: k.split("/").pop(), ref: docRef(k), data: () => store.get(k) }))
    .filter((d) => filters.every(([f, op, v]) => { const x = d.data()[f]; return op === "==" ? x === v : op === "<" ? typeof x === "number" && x < v : false; })).slice(0, lim) }) });
const txOf = () => ({ get: async (r) => r.get(), set: (r, v, o) => r.set(v, o), update: (r, v) => r.update(v) });
const db = { doc: docRef, collection: colRef, runTransaction: async (fn) => fn(txOf()),
  batch: () => { const ops = []; return { set: (r, v, o) => ops.push(() => r.set(v, o)), update: (r, v) => ops.push(() => r.update(v)), commit: async () => { for (const f of ops) await f(); } }; } };
const fake = { apps: [1], app: () => ({}), credential: { cert: () => ({}) }, initializeApp: () => ({}),
  auth: () => ({ verifyIdToken: async (t) => ({ uid: t, email_verified: t !== "unverified" }) }),
  firestore: Object.assign(() => db, { FieldValue: { increment: (n) => ({ __t: INC, n }), delete: () => ({ __t: DEL }) }, Timestamp: { fromMillis: (m) => m } }),
  messaging: () => ({ sendEachForMulticast: async (m) => { pushes.push(m); return { responses: m.tokens.map(() => ({ success: true })) }; } }) };
const orig = Module._load; Module._load = function (r, ...a) { return r === "firebase-admin" ? fake : orig.call(this, r, ...a); };
process.env.LIVEKIT_URL = "wss://kizuna-test.livekit.cloud"; process.env.LIVEKIT_API_KEY = "APItestkey"; process.env.LIVEKIT_API_SECRET = "test-secret-not-real-0123456789abcdef";
const decode = (t) => { const [h, b] = t.split("."); return { head: JSON.parse(Buffer.from(h, "base64url")), body: JSON.parse(Buffer.from(b, "base64url")) }; };
const verify = (t) => { const [h, b, sg] = t.split("."); return require("crypto").createHmac("sha256", process.env.LIVEKIT_API_SECRET).update(`${h}.${b}`).digest("base64url") === sg; };
let failRoom = false;
global.fetch = async (url, init) => {
  const path = url.replace("https://kizuna-test.livekit.cloud/twirp/livekit.RoomService/", ""); const body = init.body ? JSON.parse(init.body) : null; lkCalls.push({ path, method: path, body, auth: init.headers.Authorization });
  if (path === "CreateRoom") { if (failRoom) return { ok: false, status: 500, json: async () => ({}) }; return { ok: true, status: 200, json: async () => ({ name: body.name, sid: "RM_x" }) }; }
  return { ok: true, status: 200, json: async () => ({}) };
};
const handler = require("../call.js");
const api = async (uid, body) => { let out; const res = { setHeader() {}, status(c) { this.c = c; return this; }, json(j) { out = { c: this.c, j }; return this; }, end() { out = { c: 204 }; return this; } };
  await handler({ method: "POST", headers: { authorization: `Bearer ${uid}` }, body }, res); return out; };
const seed = () => { store.clear(); pushes.length = 0; lkCalls.length = 0; failRoom = false; delete process.env.CALL_MONTHLY_LIMIT_MINUTES;
  for (const u of ["amy", "bob", "cat", "dan", "eve", "fay"]) { store.set(`members/${u}`, { username: u, role: u === "amy" ? "owner" : "member" }); store.set(`pushTokens/${u}/devices/d1`, { token: `t-${u}`, platform: "android" }); }
  store.set("chats/d1", { kind: "direct", memberIds: ["amy", "bob"] });
  store.set("chats/g1", { kind: "group", title: "Gang", ownerId: "amy", memberIds: ["amy", "bob", "cat", "dan", "eve", "fay"] });
  store.set("chats/other", { kind: "direct", memberIds: ["cat", "dan"] }); };
const callDoc = (id) => store.get(`calls/${id}`);

test("a member starts a call: private room, 5-person limit, token for the caller only, invitation pushed generically", async () => {
  seed(); const r = await api("amy", { action: "start", chatId: "d1", callType: "video" });
  assert.equal(r.c, 200); assert.equal(r.j.serverUrl, "wss://kizuna-test.livekit.cloud"); assert.equal(r.j.roomUrl, undefined);
  const room = lkCalls.find((c) => c.path === "CreateRoom"); assert.equal(room.body.maxParticipants, 5); assert.ok(room.body.emptyTimeout > 0); assert.match(room.body.name, /^k[0-9a-f]{18}$/);
  assert.equal(room.body.egress, undefined); assert.equal(JSON.stringify(room.body).includes("record"), false); // recording is never switched on
  assert.ok(verify(r.j.token)); const tok = decode(r.j.token); assert.equal(tok.head.alg, "HS256"); assert.equal(tok.body.iss, "APItestkey"); assert.equal(tok.body.sub, "amy"); assert.equal(tok.body.video.room, room.body.name);
  assert.ok(tok.body.exp - Date.now() / 1000 <= 601); assert.equal(tok.body.video.roomJoin, true); assert.equal(tok.body.video.roomAdmin, undefined); assert.equal(tok.body.video.roomCreate, undefined); assert.equal(tok.body.video.canPublishData, false); assert.deepEqual(tok.body.video.canPublishSources, ["microphone", "camera"]); // no screen share
  const c = callDoc(r.j.callId); assert.equal(c.status, "ringing"); assert.deepEqual(c.memberIds, ["amy", "bob"]); assert.equal(JSON.stringify(c).includes(r.j.token), false); assert.equal(JSON.stringify(c).includes("test-secret"), false); assert.equal(JSON.stringify(r.j).includes("test-secret"), false);
  assert.equal(pushes.length, 1); assert.deepEqual(pushes[0].tokens, ["t-bob"]); assert.equal(pushes[0].notification.body, "Incoming video call");
});
test("each invitee gets an invitation document that is closed when the call ends", async () => {
  seed(); const r = await api("amy", { action: "start", chatId: "d1", callType: "voice" }); const inv = () => store.get(`callInvites/bob/items/${r.j.callId}`);
  assert.equal(inv().open, true); assert.equal(inv().status, "ringing"); assert.equal(inv().createdByName, "amy"); assert.equal(store.has(`callInvites/amy/items/${r.j.callId}`), false);
  await api("amy", { action: "leave", callId: r.j.callId }); assert.equal(inv().open, false); assert.equal(inv().status, "cancelled");
});
test("voice calls start with video off", async () => {
  seed(); await api("amy", { action: "start", chatId: "d1", callType: "voice" });
  const t = decode((await api("amy", { action: "start", chatId: "d1", callType: "voice" })).j.token); assert.deepEqual(t.body.video.canPublishSources, ["microphone"]);
});
test("strangers, non-members, bad input and unverified emails are refused before LiveKit is touched", async () => {
  seed();
  assert.equal((await api("cat", { action: "start", chatId: "d1", callType: "voice" })).c, 403);
  assert.equal((await api("ghost", { action: "start", chatId: "d1", callType: "voice" })).c, 403);
  assert.equal((await api("unverified", { action: "start", chatId: "d1", callType: "voice" })).c, 401);
  assert.equal((await api("amy", { action: "start", chatId: "d1", callType: "hologram" })).c, 400);
  assert.equal((await api("amy", { action: "start", chatId: "../x", callType: "voice" })).c, 400);
  assert.equal((await api("amy", { action: "nope" })).c, 400);
  assert.equal(lkCalls.length, 0);
});
test("double tap returns the same call, someone else starting while it rings gets a clear refusal", async () => {
  seed(); const a = await api("amy", { action: "start", chatId: "d1", callType: "voice" }); const b = await api("amy", { action: "start", chatId: "d1", callType: "voice" });
  assert.equal(a.j.callId, b.j.callId); assert.equal(lkCalls.filter((c) => c.path === "CreateRoom").length, 1); assert.equal(pushes.length, 1);
  const c = await api("bob", { action: "start", chatId: "d1", callType: "voice" }); assert.equal(c.c, 409); assert.equal(c.j.callId, a.j.callId);
});
test("only invited people can join; outsiders and the unauthenticated are rejected", async () => {
  seed(); const s = await api("amy", { action: "start", chatId: "d1", callType: "voice" });
  assert.equal((await api("cat", { action: "join", callId: s.j.callId })).c, 403);
  const j = await api("bob", { action: "join", callId: s.j.callId }); assert.equal(j.c, 200); assert.equal(decode(j.j.token).body.sub, "bob"); assert.equal(callDoc(s.j.callId).status, "active");
  assert.equal((await api("bob", { action: "join", callId: s.j.callId })).c, 409); // already in the call
});
test("a group call holds five people; the sixth is told it is full", async () => {
  seed(); const s = await api("amy", { action: "start", chatId: "g1", callType: "video" });
  for (const u of ["bob", "cat", "dan", "eve"]) assert.equal((await api(u, { action: "join", callId: s.j.callId })).c, 200);
  const full = await api("fay", { action: "join", callId: s.j.callId }); assert.equal(full.c, 409); assert.match(full.j.error, /full/);
  assert.equal(pushes.length, 5); // each of the other five members was invited
});
test("decline in a direct call ends it; a stale invitation can't be joined", async () => {
  seed(); const s = await api("amy", { action: "start", chatId: "d1", callType: "voice" });
  assert.equal((await api("amy", { action: "decline", callId: s.j.callId })).c, 403); // the caller can't decline their own call
  assert.equal((await api("bob", { action: "decline", callId: s.j.callId })).c, 200); assert.equal(callDoc(s.j.callId).status, "ended"); assert.equal(callDoc(s.j.callId).endReason, "declined");
  assert.equal((await api("bob", { action: "join", callId: s.j.callId })).c, 410);
  assert.ok(lkCalls.some((c) => c.path === "DeleteRoom")); // room removed
});
test("unanswered call: the caller can only mark it missed once the ringing window has passed; the callee is told", async () => {
  seed(); const s = await api("amy", { action: "start", chatId: "d1", callType: "voice" });
  assert.equal((await api("amy", { action: "timeout", callId: s.j.callId })).c, 409);
  assert.equal((await api("bob", { action: "timeout", callId: s.j.callId })).c, 403);
  callDoc(s.j.callId).ringUntil = Date.now() - 1; pushes.length = 0;
  assert.equal((await api("amy", { action: "timeout", callId: s.j.callId })).c, 200); assert.equal(callDoc(s.j.callId).status, "missed"); assert.equal(pushes[0].notification.body, "Missed call");
  assert.equal((await api("bob", { action: "join", callId: s.j.callId })).c, 410);
});
test("caller hangs up while ringing → cancelled", async () => {
  seed(); const s = await api("amy", { action: "start", chatId: "d1", callType: "voice" }); await api("amy", { action: "leave", callId: s.j.callId });
  assert.equal(callDoc(s.j.callId).status, "cancelled"); assert.equal(callDoc(s.j.callId).open, false);
});
test("usage is counted once per person, split audio/video, even if leave/end fire repeatedly", async () => {
  seed(); const s = await api("amy", { action: "start", chatId: "g1", callType: "video" }); await api("bob", { action: "join", callId: s.j.callId });
  const id = s.j.callId; const t0 = Date.now(); store.get(`calls/${id}/participants/amy`).joinedAt = t0 - 5 * 60_000 - 1000; store.get(`calls/${id}/participants/bob`).joinedAt = t0 - 2 * 60_000;
  await api("bob", { action: "leave", callId: id }); await api("bob", { action: "leave", callId: id }); await api("amy", { action: "leave", callId: id }); await api("amy", { action: "leave", callId: id });
  const led = [...store.entries()].find(([k]) => k.startsWith("callUsage/"))[1];
  assert.equal(led.videoMinutes, 6 + 2); assert.equal(led.audioMinutes || 0, 0); assert.equal(led.calls, 1); assert.equal(callDoc(id).status, "ended");
});
test("a call can never bill past its room expiry; the sweep closes forgotten calls and counts them once", async () => {
  seed(); const s = await api("amy", { action: "start", chatId: "d1", callType: "voice" }); const id = s.j.callId; await api("bob", { action: "join", callId: id });
  const c = callDoc(id); const now = Date.now(); c.roomExpMs = now - 1000; c.openUntil = now - 1000; store.get(`calls/${id}/participants/amy`).joinedAt = c.roomExpMs - 2 * 3600_000; store.get(`calls/${id}/participants/bob`).joinedAt = c.roomExpMs - 2 * 3600_000;
  await api("cat", { action: "usage" }); // any request sweeps (403 is fine)
  assert.equal(callDoc(id).status, "ended"); assert.equal(callDoc(id).endReason, "expired");
  const led = [...store.entries()].find(([k]) => k.startsWith("callUsage/"))[1]; assert.equal(led.audioMinutes, 2 * 120); // 2h room life, two people
});
test("new calls stop at the configured threshold, and only the owner can read usage", async () => {
  seed(); process.env.CALL_MONTHLY_LIMIT_MINUTES = "10"; store.set(`callUsage/${new Date().toISOString().slice(0, 7)}`, { audioMinutes: 10, videoMinutes: 0, calls: 3 });
  const r = await api("amy", { action: "start", chatId: "d1", callType: "voice" }); assert.equal(r.c, 429); assert.equal(r.j.code, "usage"); assert.equal(lkCalls.length, 0);
  assert.equal((await api("bob", { action: "usage" })).c, 403);
  const u = await api("amy", { action: "usage" }); assert.equal(u.c, 200); assert.equal(u.j.state, "paused"); assert.equal(u.j.limit, 10); assert.equal(u.j.freeAllowance, 5000);
});
test("warning state appears before the limit", async () => {
  seed(); process.env.CALL_MONTHLY_LIMIT_MINUTES = "100"; store.set(`callUsage/${new Date().toISOString().slice(0, 7)}`, { audioMinutes: 85, videoMinutes: 0 });
  assert.equal((await api("amy", { action: "usage" })).j.state, "warning");
  const r = await api("amy", { action: "start", chatId: "d1", callType: "voice" }); assert.equal(r.c, 200); assert.equal(r.j.warn, true);
});
test("if LiveKit refuses to create the room no call document, invitation or push is left behind", async () => {
  seed(); failRoom = true; const r = await api("amy", { action: "start", chatId: "d1", callType: "voice" });
  assert.equal(r.c, 502); assert.equal([...store.keys()].some((k) => k.startsWith("calls/") || k.startsWith("callInvites/")), false); assert.equal(pushes.length, 0);
});
test("the API secret never leaves the server, the room API gets a roomCreate-only token, and the server refuses to run without LiveKit settings", async () => {
  seed(); const r = await api("amy", { action: "start", chatId: "d1", callType: "voice" });
  for (const c of lkCalls) { const t = c.auth.replace("Bearer ", ""); assert.ok(verify(t)); assert.equal(decode(t).body.video.roomCreate, true); assert.equal(decode(t).body.video.roomJoin, undefined); assert.ok(decode(t).body.exp - Date.now() / 1000 <= 61); }
  assert.equal(JSON.stringify(r.j).includes("test-secret"), false); assert.equal(JSON.stringify([...store.values()]).includes("test-secret"), false);
  seed();
  const k = process.env.LIVEKIT_API_SECRET; delete process.env.LIVEKIT_API_SECRET; const r2 = await api("amy", { action: "start", chatId: "g1", callType: "voice" }); process.env.LIVEKIT_API_SECRET = k; assert.equal(r2.c, 503);
  seed();
  const u = process.env.LIVEKIT_URL; process.env.LIVEKIT_URL = "kizuna.livekit.cloud"; const r3 = await api("amy", { action: "start", chatId: "g1", callType: "voice" }); process.env.LIVEKIT_URL = u; assert.equal(r3.c, 503); assert.match(r3.j.error, /LIVEKIT_URL/);
});