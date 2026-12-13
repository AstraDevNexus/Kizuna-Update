// Run:  npm run test:rules   (needs Java + Firebase emulators; see README)
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, increment, serverTimestamp } from "firebase/firestore";

let env;
const avatar = { hair: "#112233", skin: "#f6d9c4", eyes: "#7c5cff", style: "short", bg: ["#111111", "#222222"] };
const ctx = (uid, email, verified = true) => env.authenticatedContext(uid, { email, email_verified: verified }).firestore();

before(async () => {
  env = await initializeTestEnvironment({ projectId: "kizuna-rules", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, "meta/roster"), { count: 1 });
    await setDoc(doc(db, "members/owner1"), { username: "Owner", role: "owner", avatar, createdAt: new Date() });
    await setDoc(doc(db, "invites/new@x.com"), { role: "member", invitedBy: "owner1", createdAt: new Date() });
  });
});

async function join(db, uid, email = "new@x.com", username = "Newbie") {
  const b = writeBatch(db);
  b.set(doc(db, "members", uid), { username, role: "member", avatar, createdAt: serverTimestamp() });
  b.update(doc(db, "meta/roster"), { count: increment(1) });
  b.delete(doc(db, `invites/${email}`));
  return b.commit();
}

test("unauthenticated users can read nothing", async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "members/owner1")));
});
test("invited + verified user can join", async () => { await assertSucceeds(join(ctx("u2", "new@x.com"), "u2")); });
test("unverified email cannot join", async () => { await assertFails(join(ctx("u2", "new@x.com", false), "u2")); });
test("uninvited email cannot join", async () => { await assertFails(join(ctx("u3", "stranger@x.com"), "u3", "stranger@x.com")); });
test("cannot claim someone else's uid", async () => { await assertFails(join(ctx("u2", "new@x.com"), "owner1")); });
test("cannot self-assign owner role", async () => {
  const db = ctx("u2", "new@x.com"); const b = writeBatch(db);
  b.set(doc(db, "members/u2"), { username: "Evil", role: "owner", avatar, createdAt: serverTimestamp() });
  b.update(doc(db, "meta/roster"), { count: increment(1) }); b.delete(doc(db, "invites/new@x.com"));
  await assertFails(b.commit());
});
test("cannot skip the roster counter", async () => {
  const db = ctx("u2", "new@x.com"); const b = writeBatch(db);
  b.set(doc(db, "members/u2"), { username: "Sneaky", role: "member", avatar, createdAt: serverTimestamp() });
  b.delete(doc(db, "invites/new@x.com")); await assertFails(b.commit());
});
test("a member beyond the 20-seat cap is rejected", async () => {
  await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), "meta/roster"), { count: 20 }));
  await assertFails(join(ctx("u5", "new@x.com"), "u5"));
});
test("the 20th seat can still be taken", async () => {
  await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), "meta/roster"), { count: 19 }));
  await assertSucceeds(join(ctx("u5", "new@x.com"), "u5"));
});
test("non-member cannot read members or roster", async () => {
  const db = ctx("u9", "nobody@x.com");
  await assertFails(getDoc(doc(db, "members/owner1"))); await assertFails(getDoc(doc(db, "meta/roster")));
});
test("member can read members; can edit own profile but not role", async () => {
  await assertSucceeds(join(ctx("u2", "new@x.com"), "u2"));
  const db = ctx("u2", "new@x.com");
  await assertSucceeds(getDoc(doc(db, "members/owner1")));
  await assertSucceeds(updateDoc(doc(db, "members/u2"), { username: "Renamed" }));
  await assertFails(updateDoc(doc(db, "members/u2"), { role: "owner" }));
  await assertFails(updateDoc(doc(db, "members/owner1"), { username: "Hacked" }));
});
test("only owner manages invites", async () => {
  const owner = ctx("owner1", "o@x.com");
  await assertSucceeds(setDoc(doc(owner, "invites/friend@x.com"), { role: "member", invitedBy: "owner1", createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(owner, "invites/Friend2@x.com"), { role: "member", invitedBy: "owner1", createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(owner, "invites/boss@x.com"), { role: "owner", invitedBy: "owner1", createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(ctx("u9", "nobody@x.com"), "invites/x@x.com"), { role: "member", invitedBy: "u9", createdAt: serverTimestamp() }));
});
test("invitee can read only their own invite", async () => {
  await assertSucceeds(getDoc(doc(ctx("u2", "new@x.com"), "invites/new@x.com")));
  await assertFails(getDoc(doc(ctx("u2", "new@x.com"), "invites/other@x.com")));
});
test("owner can remove a member and roster drops; members cannot", async () => {
  await assertSucceeds(join(ctx("u2", "new@x.com"), "u2"));
  const m = ctx("u2", "new@x.com");
  await assertFails(deleteDoc(doc(m, "members/owner1")));
  const o = ctx("owner1", "o@x.com"); const b = writeBatch(o);
  b.delete(doc(o, "members/u2")); b.update(doc(o, "meta/roster"), { count: increment(-1) });
  await assertSucceeds(b.commit());
});
