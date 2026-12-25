// Call invitations: members may read, nobody may write from the app. Run with the emulator:  npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where } from "firebase/firestore";

let env;
const avatar = { hair: "#112233", skin: "#f6d9c4", eyes: "#7c5cff", style: "short", bg: ["#111111", "#222222"] };
const as = (uid, verified = true) => env.authenticatedContext(uid, { email: `${uid}@x.com`, email_verified: verified }).firestore();
before(async () => { env = await initializeTestEnvironment({ projectId: "kizuna-calls", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } }); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore(); await setDoc(doc(db, "meta/roster"), { count: 3 });
    for (const [uid, role] of [["owner1", "owner"], ["u2", "member"], ["u3", "member"]]) await setDoc(doc(db, "members", uid), { username: uid, role, avatar, createdAt: new Date() });
    await setDoc(doc(db, "calls/c1"), { chatId: "dm", createdBy: "owner1", callType: "voice", callScope: "direct", status: "ringing", dailyRoomName: "kabc", memberIds: ["owner1", "u2"], open: true });
    await setDoc(doc(db, "calls/c1/participants/owner1"), { uid: "owner1", status: "joined" });
    await setDoc(doc(db, "callInvites/u2/items/c1"), { callId: "c1", open: true, status: "ringing" });
    await setDoc(doc(db, "callUsage/2026-12"), { audioMinutes: 5 });
  });
});
test("invited members can read the call and who is in it; others can't", async () => {
  await assertSucceeds(getDoc(doc(as("u2"), "calls/c1"))); await assertSucceeds(getDoc(doc(as("u2"), "calls/c1/participants/owner1")));
  await assertFails(getDoc(doc(as("u3"), "calls/c1"))); await assertFails(getDoc(doc(as("u3"), "calls/c1/participants/owner1")));
  await assertFails(getDoc(doc(as("u2", false), "calls/c1")));
});
test("the incoming-call listener (memberIds array-contains me) works for members only", async () => {
  await assertSucceeds(getDocs(query(collection(as("u2"), "calls"), where("memberIds", "array-contains", "u2"))));
  await assertFails(getDocs(collection(as("u2"), "calls"))); // can't list everyone's calls
});
test("nobody can create, change, join or delete calls from the app, not even the caller or the owner", async () => {
  for (const uid of ["owner1", "u2", "u3"]) {
    const db = as(uid);
    await assertFails(setDoc(doc(db, "calls/new"), { chatId: "dm", createdBy: uid, memberIds: [uid], status: "ringing" }));
    await assertFails(updateDoc(doc(db, "calls/c1"), { status: "ended" }));
    await assertFails(updateDoc(doc(db, "calls/c1"), { dailyRoomName: "other" }));
    await assertFails(setDoc(doc(db, `calls/c1/participants/${uid}`), { uid, status: "joined" }));
    await assertFails(updateDoc(doc(db, "calls/c1/participants/owner1"), { status: "left" }));
    await assertFails(deleteDoc(doc(db, "calls/c1")));
  }
});
test("a person reads only their own invitations and can't write any", async () => {
  await assertSucceeds(getDocs(query(collection(as("u2"), "callInvites/u2/items"), where("open", "==", true))));
  await assertFails(getDoc(doc(as("u3"), "callInvites/u2/items/c1"))); await assertFails(getDocs(collection(as("owner1"), "callInvites/u2/items")));
  await assertFails(setDoc(doc(as("u2"), "callInvites/u2/items/fake"), { callId: "fake", open: true })); await assertFails(updateDoc(doc(as("u2"), "callInvites/u2/items/c1"), { open: false }));
});
test("the usage ledger is not readable or writable from the app", async () => {
  await assertFails(getDoc(doc(as("owner1"), "callUsage/2026-12"))); await assertFails(setDoc(doc(as("owner1"), "callUsage/2026-12"), { audioMinutes: 0 }));
});
