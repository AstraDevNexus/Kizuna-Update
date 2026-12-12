// Run with the emulator:  npm run test:rules
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, deleteField, serverTimestamp, collection, addDoc, writeBatch, Timestamp } from "firebase/firestore";

let env;
const avatar = { hair: "#112233", skin: "#f6d9c4", eyes: "#7c5cff", style: "short", bg: ["#111111", "#222222"] };
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@x.com`, email_verified: true }).firestore();
const IMG = "https://res.cloudinary.com/demo/image/upload/a.jpg";
const future = (s) => Timestamp.fromMillis(Date.now() + s * 1000);
const past = (s) => Timestamp.fromMillis(Date.now() - s * 1000);

before(async () => { env = await initializeTestEnvironment({ projectId: "kizuna-6b", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 } }); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, "meta/roster"), { count: 3 });
    for (const [uid, role] of [["owner1", "owner"], ["u2", "member"], ["u3", "member"]]) await setDoc(doc(db, "members", uid), { username: uid, role, avatar, createdAt: new Date() });
  });
});
const seed = (path, data) => env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), path), data));

// ---------- memories ----------
const photo = (extra = {}) => ({ type: "photo", imageUrl: IMG, caption: "Sakura day", takenAt: Timestamp.now(), createdBy: "u2", createdAt: serverTimestamp(), ...extra });
test("memories: photos need a Cloudinary URL; messages need a valid snapshot; strangers see nothing", async () => {
  const col = collection(as("u2"), "memories");
  await assertSucceeds(addDoc(col, photo()));
  await assertFails(addDoc(col, photo({ imageUrl: "https://evil.example/a.jpg" })));
  await assertFails(addDoc(col, photo({ createdBy: "u3" })));
  await assertFails(addDoc(col, photo({ caption: "x".repeat(501) })));
  await assertSucceeds(addDoc(col, { type: "message", message: { text: "remember this", senderId: "u3", at: Date.now() }, takenAt: Timestamp.now(), createdBy: "u2", createdAt: serverTimestamp() }));
  await assertFails(addDoc(col, { type: "message", message: { text: "", senderId: "u3", at: 1 }, takenAt: Timestamp.now(), createdBy: "u2", createdAt: serverTimestamp() }));
  await assertFails(getDocs(collection(as("stranger"), "memories")));
});
test("memories: only creator or owner/admin edits or deletes; only caption/collection/date change", async () => {
  await seed("memories/m1", { ...photo(), createdAt: new Date() });
  await assertSucceeds(updateDoc(doc(as("u2"), "memories/m1"), { caption: "new" }));
  await assertFails(updateDoc(doc(as("u2"), "memories/m1"), { imageUrl: IMG + "x" }));
  await assertFails(updateDoc(doc(as("u3"), "memories/m1"), { caption: "hijack" }));
  await assertFails(deleteDoc(doc(as("u3"), "memories/m1")));
  await assertSucceeds(deleteDoc(doc(as("owner1"), "memories/m1")));
});
test("collections: create/rename/delete rules", async () => {
  const col = collection(as("u2"), "collections");
  await assertSucceeds(addDoc(col, { name: "Sakura trip", createdBy: "u2", createdAt: serverTimestamp() }));
  await assertFails(addDoc(col, { name: "", createdBy: "u2", createdAt: serverTimestamp() }));
  await seed("collections/c1", { name: "A", createdBy: "u2", createdAt: new Date() });
  await assertFails(updateDoc(doc(as("u3"), "collections/c1"), { name: "B" }));
  await assertSucceeds(updateDoc(doc(as("u2"), "collections/c1"), { name: "B" }));
});

// ---------- shared space ----------
const note = (extra = {}) => ({ kind: "note", title: "Trip plan", body: "Book hotel", createdBy: "u2", createdAt: serverTimestamp(), ...extra });
test("space: validation per kind", async () => {
  const col = collection(as("u2"), "space");
  await assertSucceeds(addDoc(col, note()));
  await assertFails(addDoc(col, { kind: "note", title: "x", createdBy: "u2", createdAt: serverTimestamp() })); // a note needs a body
  await assertSucceeds(addDoc(col, { kind: "link", title: "Map", url: "https://maps.example.com/x", createdBy: "u2", createdAt: serverTimestamp() }));
  await assertFails(addDoc(col, { kind: "link", title: "Bad", url: "javascript:alert(1)", createdBy: "u2", createdAt: serverTimestamp() }));
  await assertSucceeds(addDoc(col, { kind: "todo", title: "Groceries", items: {}, createdBy: "u2", createdAt: serverTimestamp() }));
  await assertSucceeds(addDoc(col, { kind: "file", title: "Tickets", fileUrl: IMG, name: "tickets.pdf", size: 1234, createdBy: "u2", createdAt: serverTimestamp() }));
  await assertFails(addDoc(col, { kind: "file", title: "Tickets", fileUrl: "https://evil.example/x.pdf", name: "x.pdf", createdBy: "u2", createdAt: serverTimestamp() }));
  await assertFails(addDoc(col, note({ createdBy: "u3" })));
  await assertFails(getDocs(collection(as("stranger"), "space")));
});
test("space: any member can tick a to-do or edit a note; kind/creator are fixed; delete is creator/admin", async () => {
  await seed("space/t1", { kind: "todo", title: "Groceries", items: { a: { text: "milk", done: false, at: 1 } }, createdBy: "u2", createdAt: new Date() });
  await assertSucceeds(updateDoc(doc(as("u3"), "space/t1"), { "items.a.done": true, updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(as("u3"), "space/t1"), { "items.b": { text: "eggs", done: false, at: 2 }, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(as("u3"), "space/t1"), { kind: "note", updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(as("u3"), "space/t1"), { createdBy: "u3", updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(as("u3"), "space/t1"), { "items.a.done": false }));                       // must stamp updatedAt
  await assertFails(deleteDoc(doc(as("u3"), "space/t1")));
  await assertSucceeds(deleteDoc(doc(as("u2"), "space/t1")));
});

// ---------- time capsules ----------
const capsuleBatch = (db, id, { to = "everyone", unlock = future(3600), body = "Hello future", uid = "u2" } = {}) => {
  const b = writeBatch(db);
  b.set(doc(db, "capsuleContent", id), { body });
  b.set(doc(db, "capsules", id), { title: "For later", to, unlockAt: unlock, createdBy: uid, createdAt: serverTimestamp() });
  return b.commit();
};
test("capsule: create needs a future unlock (>=5 min), sealed content in the same batch, a real recipient", async () => {
  const db = as("u2");
  await assertSucceeds(capsuleBatch(db, "c1"));
  await assertFails(capsuleBatch(db, "c2", { unlock: past(60) }));                       // already unlocked
  await assertFails(capsuleBatch(db, "c3", { unlock: future(60) }));                     // < 5 min
  await assertFails(capsuleBatch(db, "c4", { unlock: future(86400 * 4000) }));           // > 10 years
  await assertFails(capsuleBatch(db, "c5", { to: "ghost" }));                            // not a member
  await assertSucceeds(capsuleBatch(db, "c6", { to: "u3" }));
  await assertFails(capsuleBatch(db, "c7", { uid: "u3" }));                              // forged creator
  const lone = writeBatch(db); lone.set(doc(db, "capsules", "c8"), { title: "empty", to: "everyone", unlockAt: future(3600), createdBy: "u2", createdAt: serverTimestamp() });
  await assertFails(lone.commit());                                                      // stub without content
});
test("capsule: content is unreadable before unlock — for everyone except the author", async () => {
  await seed("capsules/locked", { title: "t", to: "everyone", unlockAt: future(3600), createdBy: "u2", createdAt: new Date() });
  await seed("capsuleContent/locked", { body: "secret" });
  await assertFails(getDoc(doc(as("u3"), "capsuleContent/locked")));
  await assertFails(getDoc(doc(as("owner1"), "capsuleContent/locked")));
  await assertFails(getDoc(doc(as("stranger"), "capsuleContent/locked")));
  await assertSucceeds(getDoc(doc(as("u2"), "capsuleContent/locked")));                  // the author may re-read it
  await assertSucceeds(getDoc(doc(as("u3"), "capsules/locked")));                        // the stub is visible
  await assertFails(getDocs(collection(as("u3"), "capsuleContent")));                    // no listing
});
test("capsule: after unlock the right people can read it", async () => {
  await seed("capsules/open", { title: "t", to: "everyone", unlockAt: past(10), createdBy: "u2", createdAt: new Date() });
  await seed("capsuleContent/open", { body: "hello" });
  await seed("capsules/private", { title: "t", to: "u3", unlockAt: past(10), createdBy: "u2", createdAt: new Date() });
  await seed("capsuleContent/private", { body: "just for u3" });
  await assertSucceeds(getDoc(doc(as("u3"), "capsuleContent/open")));
  await assertFails(getDoc(doc(as("stranger"), "capsuleContent/open")));
  await assertSucceeds(getDoc(doc(as("u3"), "capsuleContent/private")));
  await assertFails(getDoc(doc(as("owner1"), "capsuleContent/private")));                // addressed to u3 only
});
test("capsule: immutable; only the author deletes, and both docs together", async () => {
  await seed("capsules/c", { title: "t", to: "everyone", unlockAt: future(3600), createdBy: "u2", createdAt: new Date() });
  await seed("capsuleContent/c", { body: "x" });
  await assertFails(updateDoc(doc(as("u2"), "capsules/c"), { unlockAt: past(10) }));    // can't edit the date
  await assertFails(updateDoc(doc(as("u2"), "capsuleContent/c"), { body: "changed" }));
  await assertFails(deleteDoc(doc(as("u2"), "capsules/c")));                             // stub alone
  const bad = writeBatch(as("u3")); bad.delete(doc(as("u3"), "capsules/c")); bad.delete(doc(as("u3"), "capsuleContent/c"));
  await assertFails(bad.commit());                                                       // not the author
  const db = as("u2"); const ok = writeBatch(db); ok.delete(doc(db, "capsules/c")); ok.delete(doc(db, "capsuleContent/c"));
  await assertSucceeds(ok.commit());
});
