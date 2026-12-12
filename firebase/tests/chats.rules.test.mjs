// Run with the emulator:  npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, deleteField, serverTimestamp, collection, addDoc, query, where, Timestamp } from "firebase/firestore";

let env;
const avatar = { hair: "#112233", skin: "#f6d9c4", eyes: "#7c5cff", style: "short", bg: ["#111111", "#222222"] };
const as = (uid, email) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
const msg = (extra = {}) => ({ senderId: "u2", text: "hi", createdAt: serverTimestamp(), ...extra });

before(async () => {
  env = await initializeTestEnvironment({ projectId: "kizuna-chats", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, "meta/roster"), { count: 3 });
    for (const [uid, role] of [["owner1", "owner"], ["u2", "member"], ["u3", "member"]]) await setDoc(doc(db, "members", uid), { username: uid, role, avatar, createdAt: new Date() });
    await setDoc(doc(db, "chats/squad"), { kind: "group", title: "Our Squad", all: true, createdAt: new Date(), unread: {} });
    await setDoc(doc(db, "chats/dm_owner1_u2"), { kind: "direct", memberIds: ["owner1", "u2"], createdAt: new Date(), unread: {} });
    await setDoc(doc(db, "chats/dm_owner1_u2/messages/m1"), { senderId: "owner1", text: "secret", createdAt: new Date() });
    await setDoc(doc(db, "chats/squad/messages/s1"), { senderId: "u2", text: "hello all", createdAt: new Date() });
  });
});

test("non-participant cannot read a DM or its messages", async () => {
  await assertFails(getDoc(doc(as("u3", "u3@x.com"), "chats/dm_owner1_u2")));
  await assertFails(getDoc(doc(as("u3", "u3@x.com"), "chats/dm_owner1_u2/messages/m1")));
  await assertSucceeds(getDoc(doc(as("u2", "u2@x.com"), "chats/dm_owner1_u2/messages/m1")));
});
test("every member can read the squad; strangers cannot", async () => {
  await assertSucceeds(getDoc(doc(as("u3", "u3@x.com"), "chats/squad/messages/s1")));
  await assertFails(getDoc(doc(as("stranger", "s@x.com"), "chats/squad")));
});
test("a member can get a not-yet-created chat (empty snapshot), a stranger cannot", async () => {
  await assertSucceeds(getDoc(doc(as("u2", "u2@x.com"), "chats/dm_u2_u3")));
  await assertFails(getDoc(doc(as("stranger", "s@x.com"), "chats/dm_u2_u3")));
});
test("DM creation: correct sorted id between two members only", async () => {
  const db = as("u2", "u2@x.com");
  await assertSucceeds(setDoc(doc(db, "chats/dm_u2_u3"), { kind: "direct", memberIds: ["u2", "u3"], createdAt: serverTimestamp(), unread: {} }));
  await assertFails(setDoc(doc(db, "chats/dm_u3_u2"), { kind: "direct", memberIds: ["u3", "u2"], createdAt: serverTimestamp(), unread: {} })); // unsorted
  await assertFails(setDoc(doc(db, "chats/dm_owner1_u3"), { kind: "direct", memberIds: ["owner1", "u3"], createdAt: serverTimestamp(), unread: {} })); // not me
  await assertFails(setDoc(doc(db, "chats/dm_u2_zzz"), { kind: "direct", memberIds: ["u2", "zzz"], createdAt: serverTimestamp(), unread: {} })); // zzz isn't a member
});
test("the shared squad is never created from the app any more", async () => {
  await env.withSecurityRulesDisabled(async (c) => deleteDoc(doc(c.firestore(), "chats/squad")));
  const data = { kind: "group", title: "Our Squad", all: true, createdAt: serverTimestamp(), unread: {} };
  await assertFails(setDoc(doc(as("owner1", "o@x.com"), "chats/squad"), data));
  await assertFails(setDoc(doc(as("u2", "u2@x.com"), "chats/squad"), data));
});
const grp = (extra = {}) => ({ kind: "group", title: "Weekend", ownerId: "u2", memberIds: ["u2", "u3"], createdAt: serverTimestamp(), unread: {}, ...extra });
test("custom groups: any member can create one they own, with real members only", async () => {
  const db = as("u2", "u2@x.com");
  await assertSucceeds(setDoc(doc(db, "chats/g1"), grp()));
  await assertFails(setDoc(doc(db, "chats/g2"), grp({ ownerId: "u3" })));                // can't make someone else the owner
  await assertFails(setDoc(doc(db, "chats/g3"), grp({ memberIds: ["u2", "ghost"] })));   // ghost isn't a member
  await assertFails(setDoc(doc(db, "chats/g4"), grp({ memberIds: ["u2", "u2"] })));      // duplicates
  await assertFails(setDoc(doc(db, "chats/g5"), grp({ memberIds: ["u3", "owner1"] })));  // creator must be in it
  await assertFails(setDoc(doc(db, "chats/g6"), grp({ title: "" })));
  await assertFails(setDoc(doc(db, "chats/g7"), grp({ photoUrl: "https://evil.example/x.png" })));
  await assertFails(setDoc(doc(as("stranger", "s@x.com"), "chats/g8"), grp({ ownerId: "stranger", memberIds: ["stranger", "u2"] })));
});
test("custom groups: only members read; only the owner edits, adds/removes people and deletes", async () => {
  await env.withSecurityRulesDisabled(async (c) => { const d = c.firestore(); await setDoc(doc(d, "chats/g1"), { ...grp(), createdAt: new Date() }); await setDoc(doc(d, "chats/g1/messages/a"), { senderId: "u3", text: "yo", createdAt: new Date() }); });
  await assertSucceeds(getDoc(doc(as("u3", "u3@x.com"), "chats/g1/messages/a")));
  await assertFails(getDoc(doc(as("owner1", "o@x.com"), "chats/g1")));                    // a member of Kizuna but not of this group
  await assertFails(getDoc(doc(as("owner1", "o@x.com"), "chats/g1/messages/a")));
  await assertSucceeds(updateDoc(doc(as("u2", "u2@x.com"), "chats/g1"), { title: "Weekend plans", description: "hi" }));
  await assertFails(updateDoc(doc(as("u3", "u3@x.com"), "chats/g1"), { title: "Hijack" }));
  await assertSucceeds(updateDoc(doc(as("u2", "u2@x.com"), "chats/g1"), { memberIds: ["u2", "u3", "owner1"] }));
  await assertFails(updateDoc(doc(as("u3", "u3@x.com"), "chats/g1"), { memberIds: ["u3", "u2", "owner1", "x"] }));
  await assertFails(updateDoc(doc(as("u2", "u2@x.com"), "chats/g1"), { ownerId: "u3" }));  // ownership can't be reassigned
  await assertFails(deleteDoc(doc(as("u3", "u3@x.com"), "chats/g1")));
  await assertFails(deleteDoc(doc(as("u3", "u3@x.com"), "chats/g1/messages/a")));
  await assertSucceeds(deleteDoc(doc(as("u2", "u2@x.com"), "chats/g1/messages/a")));
  await assertSucceeds(deleteDoc(doc(as("u2", "u2@x.com"), "chats/g1")));
});
test("custom groups: a member can leave but can't remove anyone else", async () => {
  await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), "chats/g1"), { ...grp({ memberIds: ["u2", "u3", "owner1"] }), createdAt: new Date() }));
  await assertFails(updateDoc(doc(as("u3", "u3@x.com"), "chats/g1"), { memberIds: ["u2", "u3"] }));   // tries to remove owner1
  await assertSucceeds(updateDoc(doc(as("u3", "u3@x.com"), "chats/g1"), { memberIds: ["u2", "owner1"] })); // removes self
});
test("send: must be me, valid size and attachment host", async () => {
  const db = as("u2", "u2@x.com"); const col = collection(db, "chats/squad/messages");
  await assertSucceeds(addDoc(col, msg()));
  await assertFails(addDoc(col, msg({ senderId: "u3" })));
  await assertFails(addDoc(col, msg({ text: "x".repeat(4001) })));
  await assertFails(addDoc(col, msg({ text: "" })));
  await assertSucceeds(addDoc(col, msg({ text: "", attachment: { kind: "image", name: "a.jpg", url: "https://res.cloudinary.com/demo/image/upload/a.jpg", size: 1000 } })));
  await assertFails(addDoc(col, msg({ attachment: { kind: "image", name: "a.jpg", url: "https://evil.example/a.jpg", size: 1000 } })));
  await assertFails(addDoc(col, msg({ attachment: { kind: "image", name: "a.jpg", url: "https://res.cloudinary.com/demo/a.jpg", size: 99999999 } })));
  await assertFails(addDoc(col, msg({ reactions: { u2: "❤️" } }))); // can't pre-seed fields
  await assertFails(addDoc(collection(as("u3", "u3@x.com"), "chats/dm_owner1_u2/messages"), msg({ senderId: "u3" }))); // outsider
});
test("edit/delete: own only; hard delete never", async () => {
  const mine = doc(as("u2", "u2@x.com"), "chats/squad/messages/s1");
  await assertSucceeds(updateDoc(mine, { text: "edited", edited: true, editedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(as("u3", "u3@x.com"), "chats/squad/messages/s1"), { text: "hijack", edited: true, editedAt: serverTimestamp() }));
  await assertFails(updateDoc(mine, { senderId: "u3" }));
  await assertSucceeds(updateDoc(mine, { deleted: true, text: "", attachment: deleteField() }));
  await assertFails(deleteDoc(mine));
});
test("reactions: anyone in chat, but only their own entry", async () => {
  const other = doc(as("u3", "u3@x.com"), "chats/squad/messages/s1");
  await assertSucceeds(updateDoc(other, { "reactions.u3": "🌸" }));
  await assertFails(updateDoc(other, { "reactions.u2": "💀" }));
  await assertFails(updateDoc(doc(as("stranger", "s@x.com"), "chats/squad/messages/s1"), { "reactions.stranger": "👍" }));
  await assertSucceeds(updateDoc(other, { "reactions.u3": deleteField() }));
});
test("chat summary/unread updates by participants only", async () => {
  const lm = { lastMessage: { id: "x", text: "hi", senderId: "u2", at: 1 }, lastAt: serverTimestamp(), "unread.owner1": 1 };
  await assertSucceeds(updateDoc(doc(as("u2", "u2@x.com"), "chats/dm_owner1_u2"), lm));
  await assertFails(updateDoc(doc(as("u3", "u3@x.com"), "chats/dm_owner1_u2"), lm));
  await assertFails(updateDoc(doc(as("u2", "u2@x.com"), "chats/dm_owner1_u2"), { memberIds: ["u2", "u3"] }));
});
test("squad rename: owner/admin only", async () => {
  await assertSucceeds(updateDoc(doc(as("owner1", "o@x.com"), "chats/squad"), { title: "New name" }));
  await assertFails(updateDoc(doc(as("u2", "u2@x.com"), "chats/squad"), { title: "Nope" }));
});
test("private email record: self-create only with own email; owner can read", async () => {
  await assertSucceeds(setDoc(doc(as("u2", "u2@x.com"), "private/u2"), { email: "u2@x.com" }));
  await assertFails(setDoc(doc(as("u3", "u3@x.com"), "private/u3"), { email: "someone@else.com" }));
  await assertSucceeds(getDoc(doc(as("owner1", "o@x.com"), "private/u2")));
  await assertFails(getDoc(doc(as("u3", "u3@x.com"), "private/u2")));
});

// ---------------- disappearing messages & saved messages ----------------
const future = (sec) => Timestamp.fromMillis(Date.now() + sec * 1000);
const past = (sec) => Timestamp.fromMillis(Date.now() - sec * 1000);
const setTtl = (chat, sec) => env.withSecurityRulesDisabled(async (c) => updateDoc(doc(c.firestore(), chat), { disappearAfter: sec }));
const seed = (path, data) => env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), path), { senderId: "u2", text: "x", createdAt: new Date(), ...data }));

test("timer: DM participants set it, valid values only; the group needs owner/admin", async () => {
  await assertSucceeds(updateDoc(doc(as("u2", "u2@x.com"), "chats/dm_owner1_u2"), { disappearAfter: 86400 }));
  await assertFails(updateDoc(doc(as("u2", "u2@x.com"), "chats/dm_owner1_u2"), { disappearAfter: 12345 }));
  await assertFails(updateDoc(doc(as("u3", "u3@x.com"), "chats/dm_owner1_u2"), { disappearAfter: 3600 }));
  await assertFails(updateDoc(doc(as("u2", "u2@x.com"), "chats/squad"), { disappearAfter: 3600 }));
  await assertSucceeds(updateDoc(doc(as("owner1", "o@x.com"), "chats/squad"), { disappearAfter: 3600 }));
});
test("timer on: every new message must carry a matching expiry", async () => {
  await setTtl("chats/squad", 3600);
  const col = collection(as("u2", "u2@x.com"), "chats/squad/messages");
  await assertSucceeds(addDoc(col, msg({ expiresAt: future(3600) })));
  await assertFails(addDoc(col, msg()));                                  // can't dodge the timer
  await assertFails(addDoc(col, msg({ expiresAt: future(86400 * 30) }))); // can't extend it
  await assertFails(addDoc(col, msg({ expiresAt: future(10) })));         // can't shorten it
});
test("timer off: messages must not carry an expiry", async () => {
  await assertFails(addDoc(collection(as("u2", "u2@x.com"), "chats/squad/messages"), msg({ expiresAt: future(3600) })));
});
test("save: any participant, before expiry, only as themselves; unsave only by the saver", async () => {
  await setTtl("chats/squad", 3600);
  await seed("chats/squad/messages/e1", { expiresAt: future(3000) });
  const u3 = doc(as("u3", "u3@x.com"), "chats/squad/messages/e1");
  await assertFails(updateDoc(u3, { kept: true, keptBy: "u2", expiresAt: deleteField() }));   // wrong keptBy
  await assertFails(updateDoc(u3, { kept: true, keptBy: "u3" }));                              // must drop the expiry
  await assertSucceeds(updateDoc(u3, { kept: true, keptBy: "u3", expiresAt: deleteField() }));
  await assertFails(updateDoc(doc(as("u2", "u2@x.com"), "chats/squad/messages/e1"), { kept: deleteField(), keptBy: deleteField(), expiresAt: future(3600) }));
  await assertSucceeds(updateDoc(u3, { kept: deleteField(), keptBy: deleteField(), expiresAt: future(3600) }));
});
test("an already-expired message cannot be rescued", async () => {
  await seed("chats/squad/messages/e2", { expiresAt: past(300) });
  await assertFails(updateDoc(doc(as("u3", "u3@x.com"), "chats/squad/messages/e2"), { kept: true, keptBy: "u3", expiresAt: deleteField() }));
});
test("hard delete only after expiry; never for saved or timer-less messages", async () => {
  await seed("chats/squad/messages/live", { expiresAt: future(3000) });
  await seed("chats/squad/messages/old", { expiresAt: past(300) });
  await seed("chats/squad/messages/saved", { kept: true, keptBy: "u2" });
  const d = (id, uid = "u3") => doc(as(uid, uid + "@x.com"), `chats/squad/messages/${id}`);
  await assertFails(deleteDoc(d("live")));
  await assertFails(deleteDoc(d("saved")));
  await assertFails(deleteDoc(d("s1")));
  await assertFails(deleteDoc(doc(as("stranger", "s@x.com"), "chats/squad/messages/old")));
  await assertSucceeds(deleteDoc(d("old")));
});
test("the expiry sweep query is allowed for participants", async () => {
  await seed("chats/squad/messages/old2", { expiresAt: past(300) });
  await assertSucceeds(getDocs(query(collection(as("u3", "u3@x.com"), "chats/squad/messages"), where("expiresAt", "<=", Timestamp.now()))));
  await assertFails(getDocs(query(collection(as("stranger", "s@x.com"), "chats/squad/messages"), where("expiresAt", "<=", Timestamp.now()))));
});

// ---------------- calendar events & activity ----------------
const evt = (extra = {}) => ({ title: "Movie night", kind: "plan", startsAt: Timestamp.fromMillis(Date.now() + 86400000), allDay: false, yearly: false, remindBefore: 60, createdBy: "u2", createdAt: serverTimestamp(), ...extra });

test("events: members create their own; strangers and forged creators are rejected", async () => {
  const col = collection(as("u2", "u2@x.com"), "events");
  await assertSucceeds(addDoc(col, evt()));
  await assertFails(addDoc(col, evt({ createdBy: "u3" })));
  await assertFails(addDoc(collection(as("stranger", "s@x.com"), "events"), evt({ createdBy: "stranger" })));
  await assertFails(getDocs(collection(as("stranger", "s@x.com"), "events")));
});
test("events: field validation", async () => {
  const col = collection(as("u2", "u2@x.com"), "events");
  await assertFails(addDoc(col, evt({ title: "" })));
  await assertFails(addDoc(col, evt({ title: "x".repeat(81) })));
  await assertFails(addDoc(col, evt({ kind: "party" })));
  await assertFails(addDoc(col, evt({ remindBefore: 7 })));
  await assertFails(addDoc(col, evt({ yearly: true })));                       // only birthdays repeat
  await assertSucceeds(addDoc(col, evt({ kind: "birthday", yearly: true, allDay: true })));
  await assertFails(addDoc(col, evt({ endsAt: Timestamp.fromMillis(Date.now() - 1000) }))); // ends before it starts
  await assertFails(addDoc(col, evt({ extra: "nope" })));
});
test("events: only the creator or owner/admin can edit or delete", async () => {
  await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), "events/e1"), { ...evt(), createdAt: new Date() }));
  await assertFails(updateDoc(doc(as("u3", "u3@x.com"), "events/e1"), { title: "Hijacked" }));
  await assertFails(deleteDoc(doc(as("u3", "u3@x.com"), "events/e1")));
  await assertSucceeds(updateDoc(doc(as("u2", "u2@x.com"), "events/e1"), { title: "Renamed" }));
  await assertFails(updateDoc(doc(as("u2", "u2@x.com"), "events/e1"), { createdBy: "u3" }));
  await assertSucceeds(updateDoc(doc(as("owner1", "o@x.com"), "events/e1"), { notes: "bring snacks" }));
  await assertSucceeds(deleteDoc(doc(as("owner1", "o@x.com"), "events/e1")));
});
test("activity: append-only, as yourself", async () => {
  const col = collection(as("u2", "u2@x.com"), "activity");
  await assertSucceeds(addDoc(col, { type: "event", actorId: "u2", text: "added Movie night", createdAt: serverTimestamp() }));
  await assertFails(addDoc(col, { type: "event", actorId: "u3", text: "forged", createdAt: serverTimestamp() }));
  await assertFails(addDoc(col, { type: "event", actorId: "u2", text: "x".repeat(141), createdAt: serverTimestamp() }));
  await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), "activity/a1"), { type: "event", actorId: "u2", text: "t", createdAt: new Date() }));
  await assertFails(updateDoc(doc(as("u2", "u2@x.com"), "activity/a1"), { text: "edited" }));
  await assertFails(deleteDoc(doc(as("u2", "u2@x.com"), "activity/a1")));
  await assertSucceeds(deleteDoc(doc(as("owner1", "o@x.com"), "activity/a1")));
  await assertFails(getDocs(collection(as("stranger", "s@x.com"), "activity")));
});
