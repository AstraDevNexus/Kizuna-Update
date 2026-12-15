// Runs the push sender against an in-memory fake of firebase-admin (no network, no real project).
const Module = require("module"); const test = require("node:test"); const assert = require("node:assert/strict");
const store = new Map(); const sent = []; const set = (p, v) => store.set(p, v);
const docRef = (p) => ({ path: p,
  get: async () => ({ exists: store.has(p), data: () => store.get(p), id: p.split("/").pop() }),
  create: async (v) => { if (store.has(p)) { const e = new Error("ALREADY_EXISTS"); e.code = 6; throw e; } store.set(p, v); },
  delete: async () => { store.delete(p); } });
const colRef = (p) => ({ get: async () => ({ docs: [...store.keys()].filter((k) => k.startsWith(p + "/") && !k.slice(p.length + 1).includes("/")).map((k) => ({ id: k.split("/").pop(), data: () => store.get(k) })) }) });
const fake = { apps: [1], app: () => ({}), credential: { cert: () => ({}) }, initializeApp: () => ({}),
  auth: () => ({ verifyIdToken: async (t) => ({ uid: t, email_verified: true }) }),
  firestore: Object.assign(() => ({ doc: docRef, collection: colRef }), { Timestamp: { fromMillis: (m) => m } }),
  messaging: () => ({ sendEachForMulticast: async (m) => { sent.push(m); return { responses: m.tokens.map(() => ({ success: true })) }; } }) };
const orig = Module._load; Module._load = function (r, ...a) { return r === "firebase-admin" ? fake : orig.call(this, r, ...a); };
const handler = require("../push.js");
const call = async (uid, body) => { let out; const res = { setHeader() {}, status(c) { this.c = c; return this; }, json(j) { out = { c: this.c, j }; return this; }, end() { out = { c: this.c }; return this; } };
  await handler({ method: "POST", headers: { authorization: `Bearer ${uid}` }, body }, res); return out; };
const seed = () => { store.clear(); sent.length = 0;
  for (const u of ["amy", "bob", "cat"]) { set(`members/${u}`, { username: u === "bob" ? "Bob" : u, handle: u === "bob" ? "bobby" : undefined }); set(`pushTokens/${u}/devices/d1`, { token: "t-" + u + "x".repeat(20), platform: "android" }); }
  set("chats/g1", { kind: "group", title: "Gang", ownerId: "amy", memberIds: ["amy", "bob", "cat"], lastMessage: { id: "m1", text: "hey @bobby look", senderId: "amy", at: Date.now() } });
  set("chats/d1", { kind: "direct", memberIds: ["amy", "bob"], lastMessage: { id: "m9", text: "hi", senderId: "amy", at: Date.now() } }); };
const chanOf = (tok) => sent.find((m) => m.tokens[0].startsWith(tok))?.android.notification.channelId;

test("mention reaches the mentioned person with the mention channel, others get the group channel", async () => {
  seed(); set("notifPrefs/bob", { enabled: true, groups: false, mentions: true, sound: { on: true, vib: true, direct: "chime", group: "pop", request: "bell", mention: "drop" } });
  const r = await call("amy", { type: "message", chatId: "g1", messageId: "m1" }); assert.equal(r.c, 200);
  assert.equal(chanOf("t-bob"), "k_drop_v"); assert.equal(chanOf("t-cat"), "messages"); // bob muted groups but was mentioned
});
test("same message is announced once (retry is a no-op)", async () => {
  seed(); await call("amy", { type: "message", chatId: "g1", messageId: "m1" }); const n = sent.length;
  const r = await call("amy", { type: "message", chatId: "g1", messageId: "m1" }); assert.equal(r.j.duplicate, true); assert.equal(sent.length, n);
});
test("a failed send releases the marker so a retry works", async () => {
  seed(); const was = fake.messaging; fake.messaging = () => ({ sendEachForMulticast: async () => { throw new Error("boom"); } });
  const r1 = await call("amy", { type: "message", chatId: "g1", messageId: "m1" }); assert.equal(r1.c, 500); fake.messaging = was;
  const r2 = await call("amy", { type: "message", chatId: "g1", messageId: "m1" }); assert.equal(r2.c, 200); assert.ok(sent.length > 0);
});
test("per-chat mute and the master switch win, even over a mention", async () => {
  seed(); set("notifPrefs/bob", { muted: { g1: true } }); await call("amy", { type: "message", chatId: "g1", messageId: "m1" }); assert.equal(chanOf("t-bob"), undefined);
  seed(); set("notifPrefs/bob", { enabled: false }); await call("amy", { type: "message", chatId: "g1", messageId: "m1" }); assert.equal(chanOf("t-bob"), undefined);
});
test("encrypted chats never inspect text for mentions", async () => {
  seed(); const c = store.get("chats/g1"); c.e2ee = true; set("notifPrefs/bob", { groups: false }); await call("amy", { type: "message", chatId: "g1", messageId: "m1" }); assert.equal(chanOf("t-bob"), undefined);
});
test("sound switched off or silent tone maps to the silent channel; no vibration variant", async () => {
  seed(); set("notifPrefs/cat", { sound: { on: false, vib: false, direct: "chime", group: "pop", request: "bell", mention: "bell" } }); await call("amy", { type: "message", chatId: "g1", messageId: "m1" });
  assert.equal(chanOf("t-cat"), "k_none_n");
});
test("sender can't announce someone else's message, nor an old/unknown one", async () => {
  seed(); assert.equal((await call("bob", { type: "message", chatId: "g1", messageId: "m1" })).c, 409);
  seed(); store.get("chats/g1").lastMessage.at = Date.now() - 3_600_000; assert.equal((await call("amy", { type: "message", chatId: "g1", messageId: "m1" })).c, 409);
  seed(); assert.equal((await call("amy", { type: "message", chatId: "g1", messageId: "nope" })).c, 409);
});
test("group invite: only the owner, only real members, skips the sender", async () => {
  seed(); const ok = await call("amy", { type: "invite", chatId: "g1", toUids: ["bob", "zed", "amy"] }); assert.equal(ok.c, 200); assert.equal(ok.j.attempted, 1);
  seed(); assert.equal((await call("bob", { type: "invite", chatId: "g1", toUids: ["cat"] })).c, 403);
});
test("direct message uses the direct channel and a generic body by default", async () => {
  seed(); set("notifPrefs/bob", { sound: { on: true, vib: true, direct: "soft", group: "pop", request: "bell", mention: "bell" } }); await call("amy", { type: "message", chatId: "d1", messageId: "m9" });
  assert.equal(chanOf("t-bob"), "k_soft_v"); assert.equal(sent[0].notification.body, "New message");
});
