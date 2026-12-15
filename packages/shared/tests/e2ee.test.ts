import { test } from "node:test";
import assert from "node:assert/strict";
import { E2EEDevice, E2EEError, MemoryPersist, SealedPersist, newWrappingKey, encryptFile, decryptFile, exportBackup, importBackup, utf8, unutf8, b64, unb64, type DeviceBundle } from "../src/crypto";

const dev = async (uid: string, p = new MemoryPersist()) => ({ p, d: await E2EEDevice.open(p, uid) });
/** Two people who have verified each other's devices. */
async function pair() {
  const a = await dev("alice"), b = await dev("bob");
  const ab = await a.d.bundle(), bb = await b.d.bundle();
  await a.d.pin("bob", bb.deviceId, bb.identityKey); await b.d.pin("alice", ab.deviceId, ab.identityKey);
  return { a, b, ab, bb };
}
const send = (from: { d: E2EEDevice }, to: { uid: string; id: number }, text: string, bundle?: DeviceBundle) => from.d.encryptTo(to.uid, to.id, utf8(text), bundle);
const rejects = async (f: () => Promise<unknown>, code?: string) => { try { await f(); } catch (e) { if (code) assert.equal((e as E2EEError).code, code); return; } assert.fail("expected rejection"); };

test("round trip both directions, ciphertext hides the text", async () => {
  const { a, b, ab, bb } = await pair();
  const w1 = await send(a, { uid: "bob", id: bb.deviceId }, "hello bob", bb);
  assert.ok(!w1.includes(btoa("hello bob")));
  assert.equal(unutf8(await b.d.decryptFrom("alice", ab.deviceId, w1)), "hello bob");
  const w2 = await send(b, { uid: "alice", id: ab.deviceId }, "hi alice", ab);
  assert.equal(unutf8(await a.d.decryptFrom("bob", bb.deviceId, w2)), "hi alice");
});

test("ratchet advances: every message has different ciphertext, out-of-order delivery works", async () => {
  const { a, b, ab, bb } = await pair();
  const w = []; for (let i = 0; i < 4; i++) w.push(await send(a, { uid: "bob", id: bb.deviceId }, "same text", bb));
  assert.equal(new Set(w).size, 4);
  for (const i of [0, 3, 1, 2]) assert.equal(unutf8(await b.d.decryptFrom("alice", ab.deviceId, w[i])), "same text");
});

test("replayed message is rejected", async () => {
  const { a, b, ab, bb } = await pair();
  const w = await send(a, { uid: "bob", id: bb.deviceId }, "once", bb);
  await b.d.decryptFrom("alice", ab.deviceId, w);
  await rejects(() => b.d.decryptFrom("alice", ab.deviceId, w), "undecryptable");
  const w2 = await send(a, { uid: "bob", id: bb.deviceId }, "twice", bb);
  await b.d.decryptFrom("alice", ab.deviceId, w2);
  await rejects(() => b.d.decryptFrom("alice", ab.deviceId, w2), "undecryptable");
});

test("modified ciphertext is rejected", async () => {
  const { a, b, ab, bb } = await pair();
  await b.d.decryptFrom("alice", ab.deviceId, await send(a, { uid: "bob", id: bb.deviceId }, "setup", bb));
  const w = await send(a, { uid: "bob", id: bb.deviceId }, "secret", bb);
  const dot = w.indexOf("."); const raw = unb64(w.slice(dot + 1));
  // Signal's outer pre-key envelope (version, registration id, ids) is not authenticated, by design; the encrypted inner message is.
  // So a flipped bit must never change the plaintext, and any change inside the authenticated part must be rejected.
  for (let i = 0; i < raw.length; i++) {
    const t = raw.slice(); t[i] ^= 1;
    try { assert.equal(unutf8(await b.d.decryptFrom("alice", ab.deviceId, `${w.slice(0, dot)}.${b64(t)}`)), "secret", `byte ${i} altered the plaintext`); assert.ok(i < 100, `byte ${i} of the authenticated part was accepted`); } catch (e) { if (!(e instanceof E2EEError)) throw e; }
  }
  // Failed attempts must not damage the session: a fresh genuine message still decrypts.
  assert.equal(unutf8(await b.d.decryptFrom("alice", ab.deviceId, await send(a, { uid: "bob", id: bb.deviceId }, "still fine", bb))), "still fine");
  await rejects(() => b.d.decryptFrom("alice", ab.deviceId, "garbage"), "bad-format");
});

test("an eavesdropper device cannot decrypt", async () => {
  const { a, ab, bb } = await pair(); const eve = await dev("eve"); const eb = await eve.d.bundle();
  await eve.d.pin("alice", ab.deviceId, ab.identityKey);
  const w = await send(a, { uid: "bob", id: bb.deviceId }, "private", bb);
  await rejects(() => eve.d.decryptFrom("alice", ab.deviceId, w));
  assert.ok(eb.deviceId !== bb.deviceId);
});

test("unverified devices are refused in both directions; a changed identity key is refused", async () => {
  const a = await dev("alice"), b = await dev("bob"); const ab = await a.d.bundle(), bb = await b.d.bundle();
  await rejects(() => send(a, { uid: "bob", id: bb.deviceId }, "x", bb), "untrusted");
  await a.d.pin("bob", bb.deviceId, bb.identityKey);
  const impostor = await (await dev("bob")).d.bundle();
  await rejects(() => send(a, { uid: "bob", id: bb.deviceId }, "x", { ...bb, identityKey: impostor.identityKey }), "untrusted"); // server swapped the key
  const w = await send(a, { uid: "bob", id: bb.deviceId }, "x", bb);
  await rejects(() => b.d.decryptFrom("alice", ab.deviceId, w), "untrusted"); // bob never verified alice
  await rejects(() => a.d.pin("bob", bb.deviceId, impostor.identityKey), "untrusted");
});

test("safety numbers match on both sides and differ for a different device", async () => {
  const { a, b, ab, bb } = await pair(); const eve = await dev("bob"); const eb = await eve.d.bundle();
  assert.equal(await a.d.safetyNumber("bob", bb.identityKey), await b.d.safetyNumber("alice", ab.identityKey));
  assert.notEqual(await a.d.safetyNumber("bob", bb.identityKey), await a.d.safetyNumber("bob", eb.identityKey));
});

test("group fan-out: every member reads it, a removed member's device cannot read later messages", async () => {
  const names = ["alice", "bob", "carol", "dave"]; const m: Record<string, Awaited<ReturnType<typeof dev>>> = {}; const bun: Record<string, DeviceBundle> = {};
  for (const n of names) { m[n] = await dev(n); bun[n] = await m[n].d.bundle(); }
  for (const x of names) for (const y of names) if (x !== y) await m[x].d.pin(y, bun[y].deviceId, bun[y].identityKey);
  const fan = async (from: string, members: string[], text: string) => {
    const out: Record<string, string> = {};
    for (const to of members) if (to !== from) out[to] = await send(m[from], { uid: to, id: bun[to].deviceId }, text, bun[to]);
    return out;
  };
  const first = await fan("alice", names, "welcome all");
  for (const n of ["bob", "carol", "dave"]) assert.equal(unutf8(await m[n].d.decryptFrom("alice", bun.alice.deviceId, first[n])), "welcome all");
  // Dave is removed: alice stops encrypting to him. He has no ciphertext, and bob's copy is useless to him.
  const second = await fan("alice", ["alice", "bob", "carol"], "dave is gone");
  assert.equal(second.dave, undefined);
  await rejects(() => m.dave.d.decryptFrom("alice", bun.alice.deviceId, second.bob));
  assert.equal(unutf8(await m.carol.d.decryptFrom("alice", bun.alice.deviceId, second.carol)), "dave is gone");
});

test("restart: sessions survive through the sealed store", async () => {
  const raw = new MemoryPersist(); const key = await newWrappingKey();
  const a = await dev("alice"); const b0 = await dev("bob", new SealedPersist(raw, key)); const ab = await a.d.bundle(), bb = await b0.d.bundle();
  await a.d.pin("bob", bb.deviceId, bb.identityKey); await b0.d.pin("alice", ab.deviceId, ab.identityKey);
  await b0.d.decryptFrom("alice", ab.deviceId, await send(a, { uid: "bob", id: bb.deviceId }, "before restart", bb));
  const b1 = await E2EEDevice.open(new SealedPersist(raw, key), "bob"); // "app restarted"
  assert.equal(b1.deviceId, bb.deviceId);
  assert.equal(unutf8(await b1.decryptFrom("alice", ab.deviceId, await send(a, { uid: "bob", id: bb.deviceId }, "after restart"))), "after restart");
  for (const k of await raw.keys("")) assert.ok(!(raw.m.get(k) ?? "").includes("priv"), "stored values are sealed");
  const other = await newWrappingKey(); await rejects(() => E2EEDevice.open(new SealedPersist(raw, other), "bob")); // a different key can't open it
  await rejects(() => E2EEDevice.open(new SealedPersist(raw, key), "mallory"), "untrusted"); // another account can't take over these keys
});

test("device replacement: a new device is untrusted until pinned; the old device keeps working", async () => {
  const { a, b, ab, bb } = await pair(); const b2 = await dev("bob"); const bb2 = await b2.d.bundle();
  await rejects(() => send(a, { uid: "bob", id: bb2.deviceId }, "x", bb2), "untrusted");
  await a.d.pin("bob", bb2.deviceId, bb2.identityKey); await b2.d.pin("alice", ab.deviceId, ab.identityKey);
  assert.equal(unutf8(await b2.d.decryptFrom("alice", ab.deviceId, await send(a, { uid: "bob", id: bb2.deviceId }, "to new", bb2))), "to new");
  assert.equal(unutf8(await b.d.decryptFrom("alice", ab.deviceId, await send(a, { uid: "bob", id: bb.deviceId }, "to old", bb))), "to old");
  await a.d.unpin("bob", bb.deviceId); // revoke the old one
  await rejects(() => send(a, { uid: "bob", id: bb.deviceId }, "x", bb), "untrusted");
});

test("attachments: round trip for image/pdf/zip/gif-like bytes; tampering and wrong key fail", async () => {
  for (const [name, head] of [["png", [0x89, 0x50, 0x4e, 0x47]], ["pdf", [0x25, 0x50, 0x44, 0x46]], ["zip", [0x50, 0x4b, 3, 4]], ["gif", [0x47, 0x49, 0x46, 0x38]]] as const) {
    const plain = new Uint8Array(200_000); for (let o = 8; o < plain.length; o += 65536) crypto.getRandomValues(plain.subarray(o, Math.min(o + 65536, plain.length))); plain.set(head);
    const e = await encryptFile(plain);
    assert.notDeepEqual(e.data.slice(12, 16), plain.slice(0, 4), name);
    assert.deepEqual(await decryptFile(e.data, e.key), plain, name);
    const t = e.data.slice(); t[500] ^= 1; await rejects(() => decryptFile(t, e.key), "undecryptable");
    const wrong = (await encryptFile(plain)).key; await rejects(() => decryptFile(e.data, wrong), "undecryptable");
  }
  assert.notEqual((await encryptFile(utf8("x"))).key, (await encryptFile(utf8("x"))).key); // unique key per file
});

test("key loss and recovery: backup restores identity and sessions; wrong passphrase and edits fail", async () => {
  const { a, b, ab, bb } = await pair();
  await b.d.decryptFrom("alice", ab.deviceId, await send(a, { uid: "bob", id: bb.deviceId }, "history", bb));
  const file = await exportBackup(b.p, "correct horse battery");
  assert.ok(!file.includes("priv") && !file.includes("alice"));
  await rejects(() => exportBackup(b.p, "short"), "bad-format");
  const fresh = new MemoryPersist(); // "phone lost, new install"
  await rejects(() => importBackup(fresh, file, "wrong passphrase!"), "undecryptable");
  const edited = JSON.parse(file); edited.ct = b64(Uint8Array.from(unb64(edited.ct), (x, i) => (i === 9 ? x ^ 1 : x)));
  await rejects(() => importBackup(fresh, JSON.stringify(edited), "correct horse battery"), "undecryptable");
  await importBackup(fresh, file, "correct horse battery");
  const restored = await E2EEDevice.open(fresh, "bob"); assert.equal(restored.deviceId, bb.deviceId);
  assert.equal(unutf8(await restored.decryptFrom("alice", ab.deviceId, await send(a, { uid: "bob", id: bb.deviceId }, "after recovery"))), "after recovery");
  // Without the backup, a fresh install is a new, untrusted device and cannot read the old session.
  const lost = await dev("bob"); assert.notEqual((await lost.d.bundle()).deviceId, bb.deviceId);
});

test("encrypted attachment flow: what is uploaded is ciphertext; the recipient fetches, decrypts and gets the exact file; a tampered upload is refused", async () => {
  const { decryptedUrl } = await import("../src/services/encfiles");
  const plain = new Uint8Array(5000); for (let i = 0; i < plain.length; i++) plain[i] = (i * 7) & 255; plain.set([0x25, 0x50, 0x44, 0x46]); // "%PDF"
  const e = await encryptFile(plain); const url = "https://res.cloudinary.com/demo/raw/upload/v1/abc.bin";
  assert.ok(!Buffer.from(e.data).includes(Buffer.from([0x25, 0x50, 0x44, 0x46, ...plain.slice(4, 24)])), "uploaded bytes don't contain the plaintext");
  const realFetch = globalThis.fetch; let served = e.data;
  globalThis.fetch = (async () => new Response(served as BlobPart, { status: 200 })) as typeof fetch;
  try {
    const u = await decryptedUrl({ kind: "file", name: "a.pdf", url, mime: "application/pdf", key: e.key });
    const back = new Uint8Array(await (await realFetch(u)).arrayBuffer());
    assert.deepEqual(back, plain);
    const bad = e.data.slice(); bad[100] ^= 1; served = bad;
    await rejects(() => decryptedUrl({ kind: "file", name: "a.pdf", url: url + "2", mime: "application/pdf", key: e.key }), "undecryptable");
    await rejects(() => decryptedUrl({ kind: "file", name: "x", url: "https://evil.example/x.bin", key: e.key })); // untrusted host
  } finally { globalThis.fetch = realFetch; }
});

test("encrypted group (service level): fan-out to every verified device, per-device decrypt, removal, late joiner, unverified member, cross-chat replay", async () => {
  const { encryptMessage, decryptMessage, _testHooks } = await import("../src/services/e2ee");
  type P = Awaited<ReturnType<typeof dev>>;
  const people: Record<string, P[]> = { alice: [await dev("alice"), await dev("alice")], bob: [await dev("bob")], carol: [await dev("carol"), await dev("carol")], dave: [await dev("dave")], erin: [await dev("erin")] };
  const bundles = new Map<string, DeviceBundle>(); for (const [u, ds] of Object.entries(people)) for (const x of ds) bundles.set(`${u}.${x.d.deviceId}`, await x.d.bundle());
  // everyone verifies everyone's devices, except: dave's device is not verified by alice's first device, and erin is nobody's verified contact
  const verify = async (me: P, uid: string, skip: (k: string) => boolean = () => false) => {
    for (const [u, ds] of Object.entries(people)) for (const x of ds) { const k = `${u}.${x.d.deviceId}`; if (u !== uid && !skip(k)) await me.d.pin(u, x.d.deviceId, bundles.get(k)!.identityKey); else if (u === uid && x !== me && !skip(k)) await me.d.pin(u, x.d.deviceId, bundles.get(k)!.identityKey); }
  };
  const a1 = people.alice[0], a2 = people.alice[1];
  await verify(a1, "alice", (k) => k.startsWith("erin"));
  await verify(a2, "alice", (k) => k.startsWith("erin"));
  for (const u of ["bob", "carol", "dave"]) for (const x of people[u]) await verify(x, u, (k) => k.startsWith("erin"));
  const lister = async (uid: string) => Promise.all(people[uid].map(async (x) => ({ ...(bundles.get(`${uid}.${x.d.deviceId}`)!), uid, platform: "web", verified: await _cur.d.isPinned(uid, x.d.deviceId) })));
  let _cur = a1; const as = (p: P, uid: string) => { _cur = p; _testHooks.setCurrent(uid, p.d, p.p); };
  _testHooks.setLister(lister as never);

  const chat = { id: "g1", memberIds: ["alice", "bob", "carol", "dave"] };
  as(a1, "alice");
  const m1 = await encryptMessage(chat, "alice", "m1", "hello group");
  assert.equal(Object.keys(m1.enc).length, 1 + 1 + 2 + 1, "alice's other device + bob + carol x2 + dave");
  assert.ok(!(`alice.${a1.d.deviceId}` in m1.enc), "not encrypted to the sending device itself");
  const read = async (p: P, uid: string, id: string, e: typeof m1, chatId = "g1") => { as(p, uid); return decryptMessage(chatId, id, "alice", e.senderDeviceId, e.enc, uid); };
  for (const [p, u] of [[a2, "alice"], [people.bob[0], "bob"], [people.carol[0], "carol"], [people.carol[1], "carol"], [people.dave[0], "dave"]] as const) {
    const r = await read(p, u, "m1", m1); assert.ok(r.ok && r.p.text === "hello group", `${u} can read`);
  }
  // the sender keeps its own copy locally
  as(a1, "alice"); const own = await decryptMessage("g1", "m1", "alice", a1.d.deviceId, undefined, "alice"); assert.ok(own.ok && own.p.text === "hello group");

  // removal: dave is no longer a member, so the next message has nothing for his device and his copy of the old key can't open it
  const m2 = await encryptMessage({ id: "g1", memberIds: ["alice", "bob", "carol"] }, "alice", "m2", "dave is gone");
  assert.ok(!Object.keys(m2.enc).some((k) => k.startsWith("dave.")));
  const rd = await read(people.dave[0], "dave", "m2", { ...m2, enc: { ...m2.enc, [`dave.${people.dave[0].d.deviceId}`]: m2.enc[`bob.${people.bob[0].d.deviceId}`] } }); assert.ok(!rd.ok, "removed member can't read, even with someone else's ciphertext");
  assert.ok((await read(people.bob[0], "bob", "m2", m2)).ok);

  // a later joiner only reads messages sent after they were added
  const late = await read(people.dave[0], "dave", "m1-old", { ...m1, enc: {} }); assert.ok(!late.ok);

  // a member with no verified device blocks the send, and says so
  as(a1, "alice");
  await rejects(() => encryptMessage({ id: "g1", memberIds: ["alice", "bob", "erin"] }, "alice", "m3", "x"));

  // moving a ciphertext into another chat or message id is detected
  const wrongChat = await read(people.bob[0], "bob", "m4", await encryptMessage(chat, "alice", "m4", "for g1 only"), "g2"); assert.ok(!wrongChat.ok, "cross-chat replay refused");
  as(a1, "alice"); const m5 = await encryptMessage(chat, "alice", "m5", "five"); const wrongId = await read(people.carol[1], "carol", "other-id", m5); assert.ok(!wrongId.ok, "message id swap refused");

  // tampered ciphertext is refused
  as(a1, "alice"); const m6 = await encryptMessage(chat, "alice", "m6", "six"); const k = `bob.${people.bob[0].d.deviceId}`; const w = m6.enc[k]; const dot = w.indexOf("."); const raw = unb64(w.slice(dot + 1)); raw[raw.length - 5] ^= 1;
  assert.ok(!(await read(people.bob[0], "bob", "m6", { ...m6, enc: { ...m6.enc, [k]: `${w.slice(0, dot)}.${b64(raw)}` } })).ok);
});

test("encrypted edits and reactions: folded into messages, forged edits ignored, latest reaction per person wins, originals untouched", async () => {
  const { applyEvents } = await import("../src/services/encevents");
  const { encryptPayload, decryptMessage, _testHooks } = await import("../src/services/e2ee");
  type Msg = import("../src/types").Message;
  const base = (id: string, senderId: string, over: Partial<Msg> = {}): Msg => ({ id, chatId: "c", senderId, text: "orig " + id, at: 1, encrypted: true, ...over });
  const ev = (id: string, s: string, p: Record<string, unknown>) => ({ m: base(id, s, { ev: true, text: "" }), p: { v: 1 as const, c: "c", id, s, t: "edit" as const, text: "", ...p } });
  const m1 = base("m1", "alice"), m2 = base("m2", "alice", { deleted: true }), m3 = base("m3", "bob", { locked: true });
  const out = applyEvents([{ m: m1 }, { m: m2 }, { m: m3 },
    ev("e1", "alice", { target: "m1", text: "edited by author" }),
    ev("e2", "bob", { target: "m1", text: "forged by bob" }),          // not the author: ignored
    ev("e3", "alice", { target: "m2", text: "edit after delete" }),     // deleted: ignored
    ev("e4", "bob", { target: "m3", text: "x" }),                       // unreadable target: ignored
    ev("e5", "bob", { t: "react", target: "m1", emoji: "❤️" }), ev("e6", "carol", { t: "react", target: "m1", emoji: "❤️" }),
    ev("e7", "bob", { t: "react", target: "m1", emoji: "😂" }),         // bob changes his reaction
    ev("e8", "carol", { t: "react", target: "m1", emoji: null }),       // carol removes hers
    ev("e9", "bob", { t: "react", target: "m1", emoji: "x".repeat(40) }), // absurd emoji: removes bob's, adds nothing
    ev("e10", "alice", { target: "nope", text: "dangling" }),
    { m: base("e11", "bob", { ev: true, text: "" }) },                  // unreadable event: dropped
  ]);
  assert.deepEqual(out.map((m) => m.id), ["m1", "m2", "m3"], "events never show up as messages");
  assert.equal(out[0].text, "edited by author"); assert.equal(out[0].edited, true);
  assert.deepEqual(out[0].reactions, {});
  assert.equal(out[1].text, "orig m2"); assert.equal(out[2].text, "orig m3");
  assert.equal(m1.text, "orig m1", "snapshot objects were not mutated"); assert.equal(m1.reactions, undefined);

  // an event really travels through the same encryption as a message
  const a = await dev("alice"), b = await dev("bob"); const ab = await a.d.bundle(), bb = await b.d.bundle();
  await a.d.pin("bob", bb.deviceId, bb.identityKey); await b.d.pin("alice", ab.deviceId, ab.identityKey);
  _testHooks.setLister((async (u: string) => [u === "bob" ? { ...bb, uid: "bob", platform: "web", verified: true } : { ...ab, uid: "alice", platform: "web", verified: true }]) as never);
  _testHooks.setCurrent("alice", a.d, a.p);
  const sent = await encryptPayload({ id: "c", memberIds: ["alice", "bob"] }, "alice", "evt1", { t: "react", text: "", target: "m1", emoji: "👍" });
  _testHooks.setCurrent("bob", b.d, b.p);
  const got = await decryptMessage("c", "evt1", "alice", sent.senderDeviceId, sent.enc, "bob");
  assert.ok(got.ok && got.p.t === "react" && got.p.target === "m1" && got.p.emoji === "👍");
  // a payload whose kind isn't one we know is refused
  _testHooks.setCurrent("alice", a.d, a.p);
  const odd = await encryptPayload({ id: "c", memberIds: ["alice", "bob"] }, "alice", "evt2", { t: "weird" as never, text: "" });
  _testHooks.setCurrent("bob", b.d, b.p);
  assert.ok(!(await decryptMessage("c", "evt2", "alice", odd.senderDeviceId, odd.enc, "bob")).ok);
});

test("review fixes: changed device keys are detected, backups skip sessions and check the owner, hostile backup settings refused, cached payloads re-checked", async () => {
  const { a, b, ab, bb } = await pair();
  // a device that republishes a different key is "changed", never "match"
  assert.equal(await a.d.pinState("bob", bb.deviceId, bb.identityKey), "match");
  const other = (await (await dev("bob")).d.bundle()).identityKey;
  assert.equal(await a.d.pinState("bob", bb.deviceId, other), "changed");
  assert.equal(await a.d.pinState("bob", 999, other), "none");

  // backups: no ratchet sessions, wrong account refused before anything is written, short passphrase refused
  await b.d.decryptFrom("alice", ab.deviceId, await send(a, { uid: "bob", id: bb.deviceId }, "x", bb));
  assert.ok((await b.p.keys("session:")).length > 0);
  const file = await exportBackup(b.p, "a passphrase of 12+");
  const fresh = new MemoryPersist();
  await rejects(() => importBackup(fresh, file, "a passphrase of 12+", "mallory"), "untrusted");
  assert.equal((await fresh.keys("")).length, 0, "nothing written for the wrong account");
  await importBackup(fresh, file, "a passphrase of 12+", "bob");
  assert.equal((await fresh.keys("session:")).length, 0, "sessions are not restored");
  assert.ok((await fresh.keys("pin:")).length > 0, "verified devices are kept");
  await rejects(() => exportBackup(b.p, "elevenchars"), "bad-format");
  const hostile = JSON.parse(file); hostile.mem = 4 * 1024 * 1024 * 1024; await rejects(() => importBackup(new MemoryPersist(), JSON.stringify(hostile), "a passphrase of 12+"), "bad-format");

  // a saved readable copy is only used if it still matches the sender/chat/message it was saved for
  const { encryptPayload, decryptMessage, _testHooks } = await import("../src/services/e2ee");
  _testHooks.setLister((async (u: string) => [u === "bob" ? { ...bb, uid: "bob", platform: "web", verified: true } : { ...ab, uid: "alice", platform: "web", verified: true }]) as never);
  _testHooks.setCurrent("alice", a.d, a.p);
  const sent = await encryptPayload({ id: "c9", memberIds: ["alice", "bob"] }, "alice", "mm1", { t: "msg", text: "attributed to alice" });
  _testHooks.setCurrent("bob", b.d, b.p);
  assert.ok((await decryptMessage("c9", "mm1", "alice", sent.senderDeviceId, sent.enc, "bob")).ok);
  await new Promise((r) => setTimeout(r, 10)); // let the in-flight de-duplication entry clear
  const relabelled = await decryptMessage("c9", "mm1", "carol", sent.senderDeviceId, sent.enc, "bob"); // server now claims carol sent it
  assert.ok(!relabelled.ok, "a relabelled sender is not served from the cache");
});

test("safety number is computed natively and equals the library's reference value", async () => {
  const { FingerprintGenerator } = await import("@privacyresearch/libsignal-protocol-typescript");
  const { a, bb } = await pair(); const key = unb64(bb.identityKey);
  const mine = (await (a.d as unknown as { store: { getIdentityKeyPair(): Promise<{ pubKey: ArrayBuffer }> } }).store.getIdentityKeyPair());
  const t0 = Date.now(); const fast = await a.d.safetyNumber("bob", bb.identityKey); const ms = Date.now() - t0;
  const ref = await new FingerprintGenerator(5200).createFor("alice", mine.pubKey, "bob", key.buffer.slice(key.byteOffset, key.byteOffset + key.byteLength) as ArrayBuffer);
  assert.equal(fast, ref); assert.equal(fast.length, 60); assert.ok(ms < 5000, "took " + ms + "ms");
});
