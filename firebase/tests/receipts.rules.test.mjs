// Delivery receipts and notification settings. Run with the emulator:  npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";

let env;
const avatar = { hair: "#112233", skin: "#f6d9c4", eyes: "#7c5cff", style: "short", bg: ["#111111", "#222222"] };
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@x.com`, email_verified: true }).firestore();
before(async () => { env = await initializeTestEnvironment({ projectId: "kizuna-receipts", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } }); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore(); await setDoc(doc(db, "meta/roster"), { count: 3 });
    for (const [uid, role] of [["owner1", "owner"], ["u2", "member"], ["u3", "member"]]) await setDoc(doc(db, "members", uid), { username: uid, role, avatar, createdAt: new Date() });
    await setDoc(doc(db, "chats/dm"), { kind: "direct", memberIds: ["owner1", "u2"], createdAt: new Date(), unread: {} });
  });
});
const sound = (over = {}) => ({ on: true, vib: true, direct: "chime", group: "pop", request: "bell", mention: "drop", ...over });
const prefs = (over = {}) => ({ enabled: true, messages: true, groups: true, contacts: true, mentions: true, preview: "hidden", muted: {}, ...over });

test("a member can record only their own delivery time", async () => {
  await assertSucceeds(updateDoc(doc(as("u2"), "chats/dm"), { "delivered.u2": Date.now() }));
  await assertFails(updateDoc(doc(as("u2"), "chats/dm"), { "delivered.owner1": Date.now() })); // not someone else's
  await assertFails(updateDoc(doc(as("u3"), "chats/dm"), { "delivered.u3": Date.now() })); // not a member
});
test("a delivery time must be a number and can't be far in the future", async () => {
  await assertFails(updateDoc(doc(as("u2"), "chats/dm"), { "delivered.u2": "tomorrow" }));
  await assertFails(updateDoc(doc(as("u2"), "chats/dm"), { "delivered.u2": Date.now() + 86400000 }));
});
test("a delivery receipt can't be bundled with other chat changes", async () => {
  await assertFails(updateDoc(doc(as("u2"), "chats/dm"), { "delivered.u2": Date.now(), pinned: true }));
});
test("notification settings accept the sound choices and mentions, and nothing else", async () => {
  await assertSucceeds(setDoc(doc(as("u2"), "notifPrefs/u2"), prefs({ sound: sound() })));
  await assertFails(setDoc(doc(as("u2"), "notifPrefs/u2"), prefs({ sound: sound({ direct: "evil.mp3" }) })));
  await assertFails(setDoc(doc(as("u2"), "notifPrefs/u2"), prefs({ sound: { ...sound(), extra: 1 } })));
  await assertFails(setDoc(doc(as("u2"), "notifPrefs/u2"), prefs({ mentions: "yes" })));
  await assertFails(setDoc(doc(as("u3"), "notifPrefs/u2"), prefs())); // only your own
});
test("clients can't touch the push log", async () => {
  await assertFails(setDoc(doc(as("u2"), "pushLog/dm_m1"), { at: 1 }));
});

test("joining records the accepted terms version, and nothing can be forged", async () => {
  await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); await setDoc(doc(db, "invites/new@x.com"), { role: "member", createdAt: new Date() }); await setDoc(doc(db, "meta/roster"), { count: 3 }); });
  const ctx = env.authenticatedContext("newbie", { email: "new@x.com", email_verified: true }).firestore();
  await assertFails(setDoc(doc(ctx, "members/newbie"), { username: "newbie", role: "member", avatar, createdAt: serverTimestamp(), termsVersion: 1, termsAt: new Date(2020, 1, 1) }));
  await assertSucceeds(setDoc(doc(ctx, "members/newbie"), { username: "newbie", role: "member", avatar, createdAt: serverTimestamp(), termsVersion: 1, termsAt: serverTimestamp() }));
});
