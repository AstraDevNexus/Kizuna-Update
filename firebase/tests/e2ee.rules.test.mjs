// Device registry and encrypted-chat rules. Run with the emulator:  npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, getDoc, serverTimestamp } from "firebase/firestore";

let env;
const avatar = { hair: "#112233", skin: "#f6d9c4", eyes: "#7c5cff", style: "short", bg: ["#111111", "#222222"] };
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@x.com`, email_verified: true }).firestore();
const key = "A".repeat(44);
const device = (id, over = {}) => ({ deviceId: id, registrationId: 123, identityKey: key, signedPreKey: { keyId: 1, publicKey: key, signature: "B".repeat(86), createdAt: 1 }, platform: "web", name: "Web browser", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over });
const enc = (over = {}) => ({ senderId: "u2", senderDeviceId: 7, enc: { "owner1.9": "3.AAAA" }, createdAt: serverTimestamp(), ...over });

before(async () => { env = await initializeTestEnvironment({ projectId: "kizuna-e2ee", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } }); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore(); await setDoc(doc(db, "meta/roster"), { count: 3 });
    for (const [uid, role] of [["owner1", "owner"], ["u2", "member"], ["u3", "member"]]) await setDoc(doc(db, "members", uid), { username: uid, role, avatar, createdAt: new Date() });
    await setDoc(doc(db, "chats/dm_owner1_u2"), { kind: "direct", memberIds: ["owner1", "u2"], createdAt: new Date(), unread: {} });
    await setDoc(doc(db, "chats/dm_owner1_u2_enc"), { kind: "direct", memberIds: ["owner1", "u2"], createdAt: new Date(), unread: {}, e2ee: true });
  });
});

test("a member publishes their own device; nobody else can publish for them", async () => {
  await assertSucceeds(setDoc(doc(as("u2"), "e2eeDevices/u2/list/7"), device(7)));
  await assertFails(setDoc(doc(as("u3"), "e2eeDevices/u2/list/7"), device(7)));
  await assertFails(setDoc(doc(as("u2"), "e2eeDevices/u2/list/8"), device(7))); // id must match
});
test("other members can read a device; an outsider cannot", async () => {
  await assertSucceeds(setDoc(doc(as("u2"), "e2eeDevices/u2/list/7"), device(7)));
  await assertSucceeds(getDoc(doc(as("owner1"), "e2eeDevices/u2/list/7")));
  await assertFails(getDoc(doc(env.authenticatedContext("stranger", { email: "s@x.com", email_verified: true }).firestore(), "e2eeDevices/u2/list/7")));
});
test("a device's identity key can never be replaced", async () => {
  const db = as("u2"); const ref = doc(db, "e2eeDevices/u2/list/7"); await setDoc(ref, device(7));
  await assertSucceeds(updateDoc(ref, { updatedAt: serverTimestamp(), name: "Renamed" }));
  await assertFails(updateDoc(ref, { updatedAt: serverTimestamp(), identityKey: "C".repeat(44) }));
});
test("direct chats can switch encryption on, but never off, and groups can't", async () => {
  const db = as("u2");
  await assertSucceeds(updateDoc(doc(db, "chats/dm_owner1_u2"), { e2ee: true }));
  await assertFails(updateDoc(doc(db, "chats/dm_owner1_u2_enc"), { e2ee: false }));
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "chats/g1"), { kind: "group", memberIds: ["owner1", "u2"], ownerId: "owner1", title: "G", createdAt: new Date(), unread: {} }));
  await assertFails(updateDoc(doc(db, "chats/g1"), { e2ee: true }));
});
test("encrypted chats accept ciphertext only; plain chats refuse it", async () => {
  const db = as("u2");
  await assertSucceeds(setDoc(doc(db, "chats/dm_owner1_u2_enc/messages/a"), enc()));
  await assertFails(setDoc(doc(db, "chats/dm_owner1_u2_enc/messages/b"), { senderId: "u2", text: "plaintext", createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(db, "chats/dm_owner1_u2_enc/messages/c"), enc({ text: "leak" })));
  await assertFails(setDoc(doc(db, "chats/dm_owner1_u2_enc/messages/d"), enc({ enc: {} })));
  await assertFails(setDoc(doc(db, "chats/dm_owner1_u2/messages/e"), enc()));
  await assertFails(setDoc(doc(db, "chats/dm_owner1_u2_enc/messages/f"), enc({ senderId: "owner1" })));
});
test("encrypted messages can't be edited or reacted to; the sender can delete (ciphertext removed)", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "chats/dm_owner1_u2_enc/messages/a"), { senderId: "u2", senderDeviceId: 7, enc: { "owner1.9": "3.AAAA" }, createdAt: new Date() }));
  const db = as("u2"); const ref = doc(db, "chats/dm_owner1_u2_enc/messages/a");
  await assertFails(updateDoc(ref, { text: "edited", edited: true, editedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(as("owner1"), "chats/dm_owner1_u2_enc/messages/a"), { "reactions.owner1": "❤️" }));
  const { deleteField } = await import("firebase/firestore");
  await assertSucceeds(updateDoc(ref, { deleted: true, text: "", enc: deleteField() }));
});

test("group encryption: only the group's owner can turn it on; older shared chat cannot; sends need ciphertext", async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, "chats/g1"), { kind: "group", memberIds: ["owner1", "u2", "u3"], ownerId: "owner1", title: "G", createdAt: new Date(), unread: {} });
    await setDoc(doc(db, "chats/squad"), { kind: "group", all: true, memberIds: ["owner1", "u2", "u3"], title: "All", createdAt: new Date(), unread: {} });
  });
  await assertFails(updateDoc(doc(as("u2"), "chats/g1"), { e2ee: true }));
  await assertFails(updateDoc(doc(as("owner1"), "chats/squad"), { e2ee: true }));
  await assertSucceeds(updateDoc(doc(as("owner1"), "chats/g1"), { e2ee: true }));
  await assertSucceeds(setDoc(doc(as("u3"), "chats/g1/messages/a"), enc({ senderId: "u3" })));
  await assertFails(setDoc(doc(as("u3"), "chats/g1/messages/b"), { senderId: "u3", text: "plain", createdAt: serverTimestamp() }));
});

test("encrypted edit/reaction events: same shape as ciphertext messages, flag must be true, no plaintext", async () => {
  const db = as("u2");
  await assertSucceeds(setDoc(doc(db, "chats/dm_owner1_u2_enc/messages/ev1"), enc({ ev: true })));
  await assertFails(setDoc(doc(db, "chats/dm_owner1_u2_enc/messages/ev2"), enc({ ev: false })));
  await assertFails(setDoc(doc(db, "chats/dm_owner1_u2_enc/messages/ev3"), enc({ ev: true, text: "leak" })));
  await assertFails(setDoc(doc(db, "chats/dm_owner1_u2/messages/ev4"), enc({ ev: true }))); // not allowed in an unencrypted chat
});

test("chat preview can't be forged by another member; others may only touch its timer; scheduling is refused in encrypted chats", async () => {
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), "chats/dm_owner1_u2"), { lastMessage: { id: "m1", text: "hi", senderId: "owner1", at: 1 }, lastAt: new Date() }));
  const u2 = doc(as("u2"), "chats/dm_owner1_u2");
  await assertFails(updateDoc(u2, { lastMessage: { id: "m9", text: "forged", senderId: "owner1", at: 2 } }));
  await assertSucceeds(updateDoc(u2, { lastMessage: { id: "m9", text: "mine", senderId: "u2", at: 2 }, lastAt: new Date() }));
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), "chats/dm_owner1_u2"), { lastMessage: { id: "m1", text: "hi", senderId: "owner1", at: 1 } }));
  await assertSucceeds(updateDoc(u2, { "lastMessage.expiresAt": Date.now() + 1000 })); // e.g. keeping a message
  await assertFails(updateDoc(u2, { "lastMessage.text": "rewritten" }));
  await assertFails(setDoc(doc(as("u2"), "chats/dm_owner1_u2_enc/scheduled/s1"), { senderId: "u2", unlockAt: new Date(Date.now() + 3600_000), createdAt: serverTimestamp() }));
});
