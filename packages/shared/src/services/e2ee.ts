/**
 * End-to-end encryption glue: this device's keys, the public device registry, verification, and encrypting/decrypting chat messages.
 * Private keys live only in the sealed local store. Firestore receives public keys and ciphertext.
 */
import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { fb } from "./firebase";
import { E2EEDevice, E2EEError, SealedPersist, indexedDbPersist, keyFromBytes, openJson, sealJson, exportBackup, importBackup, type DeviceBundle, type Persist } from "../crypto";
import { getPlatform } from "./platform";

export interface RemoteDevice extends DeviceBundle { uid: string; platform: string; name?: string; verified: boolean; /** verified once, but the device now publishes a different key: not trusted until you review it */ keyChanged?: boolean }
export interface EncAttachment { kind: "image" | "file"; name: string; url: string; size: number; mime?: string; key: string }
export interface Payload { v: 1; c: string; id: string; s: string; t: "msg" | "edit" | "react"; text: string; target?: string; emoji?: string | null; replyTo?: { id: string; senderId: string; text: string }; attachment?: EncAttachment }
export const LOCKED_SNIPPET = "🔒 Encrypted message";

let openingFor = "";
let protection = "";
/** How this device’s keys are protected, for display. Empty until encryption has been set up. */
export const keyProtection = () => protection;
let cur: { uid: string; device: E2EEDevice; store: Persist } | null = null;
let opening: Promise<{ uid: string; device: E2EEDevice; store: Persist }> | null = null;

const platformName = (): "web" | "android" | "windows" => { const p = getPlatform().name; return p === "android" ? "android" : p === "desktop" ? "windows" : "web"; };
const label = () => { const p = platformName(); return p === "android" ? "Android" : p === "windows" ? "Windows" : "Web browser"; };

/** Open (or create) this install's identity for the signed-in account and publish its public keys. */
export function initE2EE(uid: string): Promise<{ uid: string; device: E2EEDevice; store: Persist }> {
  if (cur?.uid === uid) return Promise.resolve(cur);
  if (opening && openingFor === uid) return opening;
  openingFor = uid;
  opening = (async () => {
    const idb = indexedDbPersist(`kizuna-e2ee-${uid}`);
    const vault = getPlatform().keyVault;
    let store: Persist;
    if (vault) {
      // Keys are sealed with a key the OS protects. If this install previously used the weaker browser key, move everything over once.
      const sealKey = await keyFromBytes(await vault.getKey()); store = new SealedPersist(idb.raw, sealKey);
      if (await idb.hasWrappingKey()) {
        const old = new SealedPersist(idb.raw, await idb.wrappingKey());
        // Safe to repeat after an interruption: a record already re-sealed under the new key is left alone.
        for (const k of await idb.raw.keys("")) {
          try { await store.get(k); continue; } catch { /* not re-sealed yet */ }
          const v = await old.get(k); if (v !== undefined) await store.set(k, v);
        }
        await idb.dropWrappingKey();
      }
      protection = vault.label;
    } else { store = new SealedPersist(idb.raw, await idb.wrappingKey()); protection = "Browser storage (weaker: any script running on this page could use it)"; }
    const device = await E2EEDevice.open(store, uid);
    cur = { uid, device, store };
    await publishDevice();
    return cur;
  })();
  return opening;
}
export const e2eeReady = () => cur;
// Test hooks: let automated tests act as different people on different devices without Firebase.
let lister: (uid: string) => Promise<RemoteDevice[]> = (uid) => listDevices(uid);
export const _testHooks = { setCurrent(uid: string, device: E2EEDevice, store: Persist) { cur = { uid, device, store }; }, setLister(f: typeof lister) { lister = f; } };
export const myDeviceId = () => cur?.device.deviceId;
export const closeE2EE = () => { cur = null; opening = null; };

async function publishDevice() {
  if (!cur) return; const b = await cur.device.bundle(); const { db } = fb(); const ref = doc(db, "e2eeDevices", cur.uid, "list", String(b.deviceId));
  const known = await getDocs(collection(db, "e2eeDevices", cur.uid, "list"));
  const exists = known.docs.some((d) => d.id === String(b.deviceId));
  const data = { deviceId: b.deviceId, registrationId: b.registrationId, identityKey: b.identityKey, signedPreKey: b.signedPreKey, platform: platformName(), name: label(), updatedAt: serverTimestamp() };
  if (!exists) await setDoc(ref, { ...data, createdAt: serverTimestamp() });
  else await setDoc(ref, { ...data, createdAt: known.docs.find((d) => d.id === String(b.deviceId))!.data().createdAt }); // identity key is immutable in the rules
}

export async function listDevices(uid: string): Promise<RemoteDevice[]> {
  const c = await need(); const s = await getDocs(collection(fb().db, "e2eeDevices", uid, "list")); const out: RemoteDevice[] = [];
  for (const d of s.docs) {
    const x = d.data(); const id = Number(x.deviceId);
    const st = await c.device.pinState(uid, id, x.identityKey);
    out.push({ uid, deviceId: id, registrationId: x.registrationId, identityKey: x.identityKey, signedPreKey: x.signedPreKey, platform: x.platform, name: x.name, verified: st === "match", keyChanged: st === "changed" });
  }
  return out.sort((a, b) => a.deviceId - b.deviceId);
}
const need = async () => { if (!cur) throw new E2EEError("no-session", "Encryption isn’t ready on this device yet."); return cur; };

export async function safetyNumber(d: RemoteDevice) { return (await need()).device.safetyNumber(d.uid, d.identityKey); }
/** Trust exactly the key that was shown. A device whose key changed must first be un-trusted, then reviewed and verified again. */
export async function verifyDevice(d: RemoteDevice) { const c = await need(); if (d.keyChanged) await c.device.unpin(d.uid, d.deviceId); await c.device.pin(d.uid, d.deviceId, d.identityKey); }
export async function untrustDevice(d: RemoteDevice) { await (await need()).device.unpin(d.uid, d.deviceId); }
/** Remove this device from the registry (e.g. before uninstalling). Others stop encrypting to it. */
export async function removeMyDevice(deviceId: number) { const c = await need(); await deleteDoc(doc(fb().db, "e2eeDevices", c.uid, "list", String(deviceId))); }

/** Which members still have no verified device? An encrypted chat needs at least one for each person. */
export async function unverifiedMembers(memberIds: string[], me: string) {
  const out: string[] = [];
  for (const u of memberIds) { if (u === me) continue; const ds = await lister(u); if (!ds.some((d) => d.verified)) out.push(u); }
  return out;
}

const plainKey = (chatId: string, msgId: string) => `plain:${chatId}:${msgId}`;

/** Encrypt one message for every verified device of every member (except this device, which keeps its own copy). */
export const encryptMessage = (chat: { id: string; memberIds: string[] }, me: string, msgId: string, text: string, replyTo?: Payload["replyTo"], attachment?: EncAttachment) =>
  encryptPayload(chat, me, msgId, { t: "msg", text, ...(replyTo ? { replyTo } : {}), ...(attachment ? { attachment } : {}) });

/** Encrypt any payload (a message, or an edit/reaction event) for every verified device in the chat. */
export async function encryptPayload(chat: { id: string; memberIds: string[] }, me: string, msgId: string, body: Omit<Payload, "v" | "c" | "id" | "s">) {
  const c = await need(); const payload: Payload = { v: 1, c: chat.id, id: msgId, s: me, ...body };
  const bytes = sealJson(payload); const enc: Record<string, string> = {}; const skipped: string[] = []; const noDevice: string[] = [];
  for (const uid of chat.memberIds) {
    const ds = await lister(uid); let n = 0;
    for (const d of ds) {
      if (uid === me && d.deviceId === c.device.deviceId) continue;
      if (!d.verified) { skipped.push(`${uid}.${d.deviceId}`); continue; }
      enc[`${uid}.${d.deviceId}`] = await c.device.encryptTo(uid, d.deviceId, bytes, d); n++;
    }
    if (uid !== me && n === 0) noDevice.push(uid);
  }
  if (noDevice.length) throw new Error(noDevice.length === 1 && chat.memberIds.length === 2 ? "You haven’t verified any of this person’s devices yet, so the message wasn’t sent. Open Settings → Encryption & devices to verify." : `You haven’t verified a device for ${noDevice.length} ${noDevice.length === 1 ? "person" : "people"} in this chat, so the message wasn’t sent. Open Settings → Encryption & devices to verify, or remove them from the group.`);
  await c.store.set(plainKey(chat.id, msgId), JSON.stringify(payload));
  return { enc, senderDeviceId: c.device.deviceId, skipped };
}

const inflight = new Map<string, Promise<{ ok: true; p: Payload } | { ok: false; reason: string }>>();
/** Decrypt a received message once, then keep the plaintext locally (a ratchet key can't be used twice, so a re-read must come from the cache). */
export function decryptMessage(chatId: string, msgId: string, senderId: string, senderDeviceId: number, enc: Record<string, string> | undefined, me: string) {
  const key = plainKey(chatId, msgId); const flight = `${cur?.uid}.${cur?.device.deviceId}|${key}`; const hit = inflight.get(flight); if (hit) return hit;
  const run = (async () => {
    const c = await need();
    const cached = await c.store.get(key);
    if (cached) { const p = JSON.parse(cached) as Payload; if (p.c === chatId && p.id === msgId && p.s === senderId) return { ok: true as const, p }; await c.store.del(key); } // a changed sender label means the record isn't what we stored
    const wire = enc?.[`${me}.${c.device.deviceId}`];
    if (!wire) return { ok: false as const, reason: senderId === me ? "Sent from another device; this device wasn’t verified when it was sent." : "This message wasn’t encrypted for this device." };
    try {
      const p = openJson<Payload>(await c.device.decryptFrom(senderId, senderDeviceId, wire));
      if (p.v !== 1 || p.c !== chatId || p.id !== msgId || p.s !== senderId || !["msg", "edit", "react"].includes(p.t)) return { ok: false as const, reason: "This message didn’t match where it was delivered, so it was discarded." };
      await c.store.set(key, JSON.stringify(p)); return { ok: true as const, p };
    } catch (e) { return { ok: false as const, reason: e instanceof E2EEError && e.code === "untrusted" ? "Sent from a device you haven’t verified." : "Couldn’t be decrypted on this device." }; }
  })();
  inflight.set(flight, run); void run.finally(() => setTimeout(() => inflight.delete(flight), 0));
  return run;
}

export const backupKeys = async (passphrase: string) => exportBackup((await need()).store, passphrase);
export const restoreKeys = async (file: string, passphrase: string) => { const c = await need(); await importBackup(c.store, file, passphrase, c.uid); closeE2EE(); await initE2EE(c.uid); };

/** Last resort when this device's keys can't be opened: forget them. Old encrypted messages stay unreadable here unless restored from a backup. */
export async function resetThisDevice(uid: string) {
  // Take this device out of the registry first so people stop encrypting to keys that no longer exist.
  try { const id = myDeviceId(); if (id) await removeMyDevice(id); } catch { /* offline or already gone: still reset locally */ }
  closeE2EE(); await getPlatform().keyVault?.reset();
  await indexedDbPersist(`kizuna-e2ee-${uid}`).destroy();
}

/** Remember that this chat has used encryption, so a server that flips the switch off can't quietly downgrade it. */
export async function markChatEncrypted(chatId: string) { const c = cur; if (c && (await c.store.get(`chat:${chatId}`)) === undefined) await c.store.set(`chat:${chatId}`, "1"); }
export async function chatWasEncrypted(chatId: string) { const c = cur; return !!c && (await c.store.get(`chat:${chatId}`)) !== undefined; }
/** Drop the saved readable copy of a message (deleted or expired). */
export async function forgetMessage(chatId: string, msgId: string) { const c = cur; if (c) await c.store.del(plainKey(chatId, msgId)); }
