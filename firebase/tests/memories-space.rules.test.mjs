// Run with the emulator:  npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, arrayUnion, arrayRemove, deleteField } from "firebase/firestore";

let env;
const avatar = { hair: "#112233", skin: "#f6d9c4", eyes: "#7c5cff", style: "short", bg: ["#111111", "#222222"] };
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@x.com`, email_verified: true }).firestore();
const IMG = "https://res.cloudinary.com/demo/image/upload/g.jpg";

before(async () => { env = await initializeTestEnvironment({ projectId: "kizuna-7", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 } }); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, "meta/roster"), { count: 4 });
    for (const [uid, role] of [["owner1", "owner"], ["adm", "admin"], ["u2", "member"], ["u3", "member"]]) await setDoc(doc(db, "members", uid), { username: uid, role, avatar, createdAt: new Date() });
    await setDoc(doc(db, "chats/squad"), { kind: "group", title: "Our Squad", description: "hi", all: true, createdAt: new Date(), unread: {} });
    await setDoc(doc(db, "chats/dm_u2_u3"), { kind: "direct", memberIds: ["u2", "u3"], createdAt: new Date(), unread: {} });
  });
});

test("roles: only the owner changes others' roles, only member<->admin, never the owner", async () => {
  await assertSucceeds(updateDoc(doc(as("owner1"), "members/u2"), { role: "admin" }));
  await assertSucceeds(updateDoc(doc(as("owner1"), "members/adm"), { role: "member" }));
  await assertFails(updateDoc(doc(as("owner1"), "members/u2"), { role: "owner" }));      // can't mint a second owner
  await assertFails(updateDoc(doc(as("adm"), "members/u2"), { role: "admin" }));        // admins can't promote
  await assertFails(updateDoc(doc(as("u2"), "members/u2"), { role: "admin" }));          // can't self-promote
  await assertFails(updateDoc(doc(as("u2"), "members/owner1"), { role: "member" }));     // can't touch the owner
  await assertFails(updateDoc(doc(as("owner1"), "members/owner1"), { role: "member" })); // owner can't demote themselves here
  await assertFails(updateDoc(doc(as("owner1"), "members/u2"), { role: "admin", username: "x1" })); // role change only
});
test("group settings: owner/admin edit name, description, Cloudinary photo; members cannot", async () => {
  await assertSucceeds(updateDoc(doc(as("owner1"), "chats/squad"), { title: "Sakura Squad", description: "Our space", photoUrl: IMG }));
  await assertSucceeds(updateDoc(doc(as("adm"), "chats/squad"), { description: deleteField() }));
  await assertFails(updateDoc(doc(as("u2"), "chats/squad"), { title: "Nope" }));
  await assertFails(updateDoc(doc(as("adm"), "chats/squad"), { photoUrl: "https://evil.example/a.png" }));
  await assertFails(updateDoc(doc(as("adm"), "chats/squad"), { title: "" }));
  await assertFails(updateDoc(doc(as("adm"), "chats/squad"), { title: "x".repeat(61) }));
  await assertFails(updateDoc(doc(as("adm"), "chats/squad"), { description: "x".repeat(201) }));
});
test("pins: any participant, max three, ids only", async () => {
  const ref = (uid, id = "squad") => doc(as(uid), `chats/${id}`);
  await assertSucceeds(updateDoc(ref("u2"), { pins: arrayUnion("m1") }));
  await assertSucceeds(updateDoc(ref("u3"), { pins: arrayUnion("m2", "m3") }));
  await assertFails(updateDoc(ref("u3"), { pins: arrayUnion("m4") }));                   // a fourth
  await assertSucceeds(updateDoc(ref("u2"), { pins: arrayRemove("m1") }));
  await assertFails(updateDoc(ref("owner1", "dm_u2_u3"), { pins: arrayUnion("x") }));    // not a participant
  await assertFails(updateDoc(ref("u2"), { pins: "not-a-list" }));
});
