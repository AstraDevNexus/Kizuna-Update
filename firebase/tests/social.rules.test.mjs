// Usernames, contacts, personal GIFs, scheduled messages, invite expiry. Run with the emulator:  npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, serverTimestamp, collection, writeBatch, Timestamp } from "firebase/firestore";

let env;
const avatar = { hair: "#112233", skin: "#f6d9c4", eyes: "#7c5cff", style: "short", bg: ["#111111", "#222222"] };
const as = (uid, email) => env.authenticatedContext(uid, { email: email ?? `${uid}@x.com`, email_verified: true }).firestore();
const inMinutes = (m) => Timestamp.fromMillis(Date.now() + m * 60_000);

before(async () => { env = await initializeTestEnvironment({ projectId: "kizuna-social", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 } }); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, "meta/roster"), { count: 3 });
    for (const [uid, role] of [["owner1", "owner"], ["u2", "member"], ["u3", "member"]]) await setDoc(doc(db, "members", uid), { username: uid, role, avatar, createdAt: new Date() });
    await setDoc(doc(db, "chats/dm_owner1_u2"), { kind: "direct", memberIds: ["owner1", "u2"], createdAt: new Date(), unread: {} });
  });
});

// ---- usernames
test("a member can claim a free handle and set it on their profile", async () => {
  const db = as("u2"); const b = writeBatch(db);
  b.set(doc(db, "usernames/maya"), { uid: "u2" }); b.update(doc(db, "members/u2"), { handle: "maya" });
  await assertSucceeds(b.commit());
});
test("a taken handle cannot be claimed or overwritten by someone else", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "usernames/maya"), { uid: "u2" }));
  const db = as("u3"); const b = writeBatch(db);
  b.set(doc(db, "usernames/maya"), { uid: "u3" }); b.update(doc(db, "members/u3"), { handle: "maya" });
  await assertFails(b.commit());
});
test("a handle cannot be pointed at your profile without owning its claim", async () => {
  await assertFails(updateDoc(doc(as("u3"), "members/u3"), { handle: "ghost" }));
});
test("handles with invalid characters are rejected", async () => {
  const db = as("u2"); const b = writeBatch(db);
  b.set(doc(db, "usernames/Bad Name"), { uid: "u2" }); b.update(doc(db, "members/u2"), { handle: "Bad Name" });
  await assertFails(b.commit());
});
test("handles can be looked up one at a time but never listed", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "usernames/maya"), { uid: "u2" }));
  await assertSucceeds(getDoc(doc(as("u3"), "usernames/maya")));
  await assertFails(getDocs(collection(as("u3"), "usernames")));
});
test("users who are not members cannot look up handles", async () => {
  await assertFails(getDoc(doc(as("stranger"), "usernames/maya")));
});

// ---- contacts
const pair = "u2_u3";
test("a member can send a contact request to another member", async () => {
  await assertSucceeds(setDoc(doc(as("u2"), "contacts", pair), { users: ["u2", "u3"], from: "u2", to: "u3", status: "pending", createdAt: serverTimestamp() }));
});
test("a contact request cannot be sent in someone else's name or to yourself", async () => {
  await assertFails(setDoc(doc(as("u2"), "contacts", pair), { users: ["u2", "u3"], from: "u3", to: "u2", status: "pending", createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(as("u2"), "contacts/u2_u2"), { users: ["u2", "u2"], from: "u2", to: "u2", status: "pending", createdAt: serverTimestamp() }));
});
test("only the recipient can accept; the sender cannot accept their own request", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "contacts", pair), { users: ["u2", "u3"], from: "u2", to: "u3", status: "pending", createdAt: new Date() }));
  await assertFails(updateDoc(doc(as("u2"), "contacts", pair), { status: "accepted" }));
  await assertSucceeds(updateDoc(doc(as("u3"), "contacts", pair), { status: "accepted" }));
});
test("a third member cannot read or alter a request", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "contacts", pair), { users: ["u2", "u3"], from: "u2", to: "u3", status: "pending", createdAt: new Date() }));
  await assertFails(getDoc(doc(as("owner1"), "contacts", pair)));
  await assertFails(deleteDoc(doc(as("owner1"), "contacts", pair)));
});

// ---- personal GIFs
const gif = () => ({ name: "wave.gif", url: "https://res.cloudinary.com/demo/image/upload/wave.gif", size: 1000, createdAt: serverTimestamp() });
test("a member can add a GIF to their own collection but not someone else's", async () => {
  await assertSucceeds(setDoc(doc(as("u2"), "members/u2/gifs/g1"), gif()));
  await assertFails(setDoc(doc(as("u3"), "members/u2/gifs/g2"), gif()));
});
test("GIF collections are private and must point at the upload host", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "members/u2/gifs/g1"), { ...gif(), createdAt: new Date() }));
  await assertFails(getDoc(doc(as("u3"), "members/u2/gifs/g1")));
  await assertSucceeds(getDoc(doc(as("u2"), "members/u2/gifs/g1")));
  await assertFails(setDoc(doc(as("u2"), "members/u2/gifs/g3"), { ...gif(), url: "https://evil.example/x.gif" }));
});

// ---- time-locked scheduled messages
const dm = "chats/dm_owner1_u2";
const lock = async (db, id, mins, uid = "u2") => { const b = writeBatch(db); b.set(doc(db, dm, "scheduled", id), { senderId: uid, unlockAt: inMinutes(mins), createdAt: serverTimestamp() }); b.set(doc(db, dm, "scheduledText", id), { text: "surprise" }); return b.commit(); };
test("a chat participant can lock a message until a future time", async () => { await assertSucceeds(lock(as("u2"), "s1", 30)); });
test("a lock in the past, in someone else's name, or in a chat you are not in is rejected", async () => {
  await assertFails(lock(as("u2"), "s1", -5));
  await assertFails(lock(as("u2"), "s2", 30, "owner1"));
  await assertFails(lock(as("u3"), "s3", 30, "u3"));
});
test("text without its matching lock record cannot be created", async () => { await assertFails(setDoc(doc(as("u2"), dm, "scheduledText", "x"), { text: "hi" })); });
test("the recipient cannot read the text before the unlock time, but the sender can", async () => {
  await env.withSecurityRulesDisabled(async (c) => { const d = c.firestore(); await setDoc(doc(d, dm, "scheduled", "s1"), { senderId: "u2", unlockAt: inMinutes(30), createdAt: new Date() }); await setDoc(doc(d, dm, "scheduledText", "s1"), { text: "surprise" }); });
  await assertFails(getDoc(doc(as("owner1"), dm, "scheduledText", "s1")));
  await assertSucceeds(getDoc(doc(as("u2"), dm, "scheduledText", "s1")));
  await assertSucceeds(getDoc(doc(as("owner1"), dm, "scheduled", "s1"))); // they can see that something is waiting
});
test("the recipient can read the text once the unlock time has passed", async () => {
  await env.withSecurityRulesDisabled(async (c) => { const d = c.firestore(); await setDoc(doc(d, dm, "scheduled", "s1"), { senderId: "u2", unlockAt: inMinutes(-5), createdAt: new Date() }); await setDoc(doc(d, dm, "scheduledText", "s1"), { text: "surprise" }); });
  await assertSucceeds(getDoc(doc(as("owner1"), dm, "scheduledText", "s1")));
});
test("texts can't be listed, and outsiders and non-senders can't cancel", async () => {
  await env.withSecurityRulesDisabled(async (c) => { const d = c.firestore(); await setDoc(doc(d, dm, "scheduled", "s1"), { senderId: "u2", unlockAt: inMinutes(-5), createdAt: new Date() }); await setDoc(doc(d, dm, "scheduledText", "s1"), { text: "surprise" }); });
  await assertFails(getDocs(collection(as("owner1"), dm, "scheduledText")));
  await assertFails(getDoc(doc(as("u3"), dm, "scheduledText", "s1")));
  await assertFails(deleteDoc(doc(as("owner1"), dm, "scheduled", "s1")));
  await assertSucceeds(deleteDoc(doc(as("u2"), dm, "scheduledText", "s1")));
});

// ---- invite expiry
test("an invitation older than 30 days can no longer be used to join", async () => {
  await env.withSecurityRulesDisabled(async (c) => { const d = c.firestore(); await setDoc(doc(d, "meta/roster"), { count: 1 }); await setDoc(doc(d, "invites/old@x.com"), { role: "member", createdAt: Timestamp.fromMillis(Date.now() - 40 * 86_400_000), createdBy: "owner1" }); });
  const db = as("newbie", "old@x.com"); const b = writeBatch(db);
  b.set(doc(db, "members/newbie"), { username: "newbie", role: "member", avatar, createdAt: serverTimestamp() });
  b.set(doc(db, "private/newbie"), { email: "old@x.com" }); b.update(doc(db, "meta/roster"), { count: 2 });
  await assertFails(b.commit());
});

// ---- notification preferences and device tokens
const prefs = (o = {}) => ({ enabled: true, messages: true, groups: true, contacts: true, preview: "hidden", muted: {}, ...o });
test("a member can save their own notification preferences but not someone else's", async () => {
  await assertSucceeds(setDoc(doc(as("u2"), "notifPrefs/u2"), prefs({ muted: { dm_owner1_u2: true } })));
  await assertFails(setDoc(doc(as("u3"), "notifPrefs/u2"), prefs()));
  await assertFails(getDoc(doc(as("u3"), "notifPrefs/u2")));
});
test("notification preferences reject unknown values", async () => {
  await assertFails(setDoc(doc(as("u2"), "notifPrefs/u2"), prefs({ preview: "everything" })));
  await assertFails(setDoc(doc(as("u2"), "notifPrefs/u2"), { ...prefs(), extra: 1 }));
});
test("device tokens are private to their owner", async () => {
  const tok = () => ({ token: "x".repeat(60), platform: "android", updatedAt: serverTimestamp() });
  await assertSucceeds(setDoc(doc(as("u2"), "pushTokens/u2/devices/d1"), tok()));
  await assertFails(setDoc(doc(as("u3"), "pushTokens/u2/devices/d2"), tok()));
  await assertFails(getDoc(doc(as("u3"), "pushTokens/u2/devices/d1")));
  await assertFails(setDoc(doc(as("u2"), "pushTokens/u2/devices/d3"), { ...tok(), platform: "ios" }));
});

// ---- the older shared chat can be removed by the owner only
test("only the circle owner can delete the older shared chat", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "chats/squad"), { kind: "group", all: true, title: "Our Squad", createdAt: new Date(), unread: {} }));
  await assertFails(deleteDoc(doc(as("u2"), "chats/squad")));
  await assertSucceeds(deleteDoc(doc(as("owner1"), "chats/squad")));
});
