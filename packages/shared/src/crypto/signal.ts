/**
 * Per-device Signal-protocol sessions (X3DH + Double Ratchet) on top of the maintained TypeScript port of libsignal-protocol-javascript.
 * No cryptographic primitive or protocol is implemented here: this file only stores keys, shapes wire formats and enforces trust.
 *
 * Trust model: a remote device's identity key is accepted only after it has been explicitly pinned with `pin()` (done after a
 * safety-number check). Same email/uid alone is never enough, and a changed identity key is refused.
 */
import { Direction, FingerprintGenerator, KeyHelper, SessionBuilder, SessionCipher, SignalProtocolAddress, type KeyPairType, type StorageType } from "@privacyresearch/libsignal-protocol-typescript";
import { b64, equalBytes, toAB, unb64, unutf8, utf8 } from "./bytes";
import type { Persist } from "./persist";

/** One crypto operation at a time across tabs/windows of the same profile (ratchet state is read-modify-write). */
async function exclusive<T>(name: string, f: () => Promise<T>): Promise<T> {
  const l = (globalThis as { navigator?: { locks?: { request<R>(n: string, cb: () => Promise<R>): Promise<R> } } }).navigator?.locks;
  return l ? l.request(`kizuna-e2ee-${name}`, f) : f();
}

export class E2EEError extends Error { constructor(public code: "untrusted" | "undecryptable" | "no-session" | "bad-format", msg: string) { super(msg); } }

export interface DeviceBundle { deviceId: number; registrationId: number; identityKey: string; signedPreKey: { keyId: number; publicKey: string; signature: string; createdAt: number } }
const kp = (k: KeyPairType) => JSON.stringify({ pub: b64(k.pubKey), priv: b64(k.privKey) });
const unkp = (s: string): KeyPairType => { const o = JSON.parse(s) as { pub: string; priv: string }; return { pubKey: toAB(unb64(o.pub)), privKey: toAB(unb64(o.priv)) }; };
const addrKey = (uid: string, deviceId: number) => `${uid}.${deviceId}`;

class SignalStore implements StorageType {
  constructor(private p: Persist) {}
  async getIdentityKeyPair() { const v = await this.p.get("identity"); return v ? unkp(v) : undefined; }
  async getLocalRegistrationId() { const v = await this.p.get("regId"); return v ? Number(v) : undefined; }
  // The library asks by name only (the uid, without the device number), so accept a key only if one of that person's
  // explicitly pinned devices has exactly this identity key. E2EEDevice also checks the specific device before every use.
  async isTrustedIdentity(id: string, key: ArrayBuffer, _d: Direction) {
    for (const k of await this.p.keys(`pin:${id}.`)) { const v = await this.p.get(k); if (v !== undefined && equalBytes(unb64(v), new Uint8Array(key))) return true; }
    return false;
  }
  async saveIdentity(id: string, key: ArrayBuffer) { const prev = await this.p.get(`seen:${id}`); await this.p.set(`seen:${id}`, b64(key)); return prev !== undefined && prev !== b64(key); }
  async loadPreKey(id: string | number) { const v = await this.p.get(`prekey:${id}`); return v ? unkp(v) : undefined; }
  async storePreKey(id: string | number, k: KeyPairType) { await this.p.set(`prekey:${id}`, kp(k)); }
  async removePreKey(id: string | number) { await this.p.del(`prekey:${id}`); }
  async storeSession(id: string, rec: string) { await this.p.set(`session:${id}`, rec); }
  async loadSession(id: string) { return this.p.get(`session:${id}`); }
  async loadSignedPreKey(id: string | number) { const v = await this.p.get(`spk:${id}`); return v ? unkp(v) : undefined; }
  async storeSignedPreKey(id: string | number, k: KeyPairType) { await this.p.set(`spk:${id}`, kp(k)); }
  async removeSignedPreKey(id: string | number) { await this.p.del(`spk:${id}`); }
}

const PAD = 64;
/** ISO/IEC 7816-4 padding to a multiple of 64 bytes so ciphertext length reveals less. */
export const pad = (m: Uint8Array) => { const n = Math.ceil((m.length + 1) / PAD) * PAD; const o = new Uint8Array(n); o.set(m); o[m.length] = 0x80; return o; };
export const unpad = (m: Uint8Array) => { let i = m.length - 1; while (i >= 0 && m[i] === 0) i--; if (i < 0 || m[i] !== 0x80) throw new E2EEError("bad-format", "Bad padding"); return m.slice(0, i); };

export class E2EEDevice {
  private store: SignalStore;
  private constructor(private p: Persist, public readonly uid: string, public readonly deviceId: number) { this.store = new SignalStore(p); }

  /** Load this install's identity, or create a fresh one. Private keys exist only inside `persist`. */
  static async open(persist: Persist, uid: string): Promise<E2EEDevice> {
    const saved = await persist.get("owner");
    if (saved && saved !== uid) throw new E2EEError("untrusted", "This device’s keys belong to a different account.");
    let id = await persist.get("deviceId");
    if (!id) {
      const identity = await KeyHelper.generateIdentityKeyPair();
      const deviceId = 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 0x7ffffffe);
      const spk = await KeyHelper.generateSignedPreKey(identity, 1);
      await persist.set("identity", kp(identity)); await persist.set("regId", String(KeyHelper.generateRegistrationId()));
      await persist.set("spk:1", kp(spk.keyPair)); await persist.set("spk:1:sig", b64(spk.signature)); await persist.set("spk:1:at", String(Date.now()));
      await persist.set("owner", uid); await persist.set("deviceId", String(deviceId)); id = String(deviceId);
    }
    return new E2EEDevice(persist, uid, Number(id));
  }

  /** Public material to publish. Contains no private key. */
  async bundle(): Promise<DeviceBundle> {
    const idk = (await this.store.getIdentityKeyPair())!; const spk = (await this.store.loadSignedPreKey(1))!;
    return { deviceId: this.deviceId, registrationId: (await this.store.getLocalRegistrationId())!, identityKey: b64(idk.pubKey),
      signedPreKey: { keyId: 1, publicKey: b64(spk.pubKey), signature: (await this.p.get("spk:1:sig"))!, createdAt: Number(await this.p.get("spk:1:at")) } };
  }

  /** Accept a remote device's identity after the person has verified it. Refuses to silently replace a different pinned key. */
  async pin(uid: string, deviceId: number, identityKeyB64: string) {
    const k = `pin:${addrKey(uid, deviceId)}`; const have = await this.p.get(k);
    if (have !== undefined && have !== identityKeyB64) throw new E2EEError("untrusted", "That device’s identity changed. Verify it again before trusting it.");
    await this.p.set(k, identityKeyB64);
  }
  async unpin(uid: string, deviceId: number) { await this.p.del(`pin:${addrKey(uid, deviceId)}`); await this.p.del(`session:${addrKey(uid, deviceId)}`); }
  /** none: never verified. match: verified and the key is still the one you verified. changed: verified earlier, but the published key is different now. */
  async pinState(uid: string, deviceId: number, publishedKeyB64: string): Promise<"none" | "match" | "changed"> {
    const v = await this.p.get(`pin:${addrKey(uid, deviceId)}`); return v === undefined ? "none" : v === publishedKeyB64 ? "match" : "changed";
  }
  isPinned(uid: string, deviceId: number) { return this.p.get(`pin:${addrKey(uid, deviceId)}`).then((v) => v !== undefined); }

  /** Numeric safety number two people can compare out loud or by QR. Symmetric: both sides compute the same digits. */
  async safetyNumber(remoteUid: string, remoteIdentityKeyB64: string): Promise<string> {
    const mine = (await this.store.getIdentityKeyPair())!;
    return numericFingerprint(this.uid, mine.pubKey, remoteUid, toAB(unb64(remoteIdentityKeyB64)));
  }

  /** Encrypt for one remote device. Pass its bundle when no session exists yet. Returns "<type>.<base64>". */
  encryptTo(uid: string, deviceId: number, plaintext: Uint8Array, remote?: DeviceBundle): Promise<string> { return exclusive(this.uid, () => this.encryptToUnlocked(uid, deviceId, plaintext, remote)); }
  private async encryptToUnlocked(uid: string, deviceId: number, plaintext: Uint8Array, remote?: DeviceBundle): Promise<string> {
    const addr = new SignalProtocolAddress(uid, deviceId); const key = addrKey(uid, deviceId);
    if (!(await this.isPinned(uid, deviceId))) throw new E2EEError("untrusted", "That device hasn’t been verified.");
    if (!(await this.store.loadSession(addr.toString()))) {
      if (!remote) throw new E2EEError("no-session", "No session with that device yet.");
      if (remote.identityKey !== (await this.p.get(`pin:${key}`))) throw new E2EEError("untrusted", "That device’s identity key doesn’t match the one you verified.");
      await new SessionBuilder(this.store, addr).processPreKey({ registrationId: remote.registrationId, identityKey: toAB(unb64(remote.identityKey)),
        signedPreKey: { keyId: remote.signedPreKey.keyId, publicKey: toAB(unb64(remote.signedPreKey.publicKey)), signature: toAB(unb64(remote.signedPreKey.signature)) } });
    }
    const m = await new SessionCipher(this.store, addr).encrypt(toAB(pad(plaintext)));
    return `${m.type}.${btoa(m.body ?? "")}`;
  }

  /** Decrypt a message from a remote device. Tampered, replayed or unverified-sender messages throw. */
  decryptFrom(uid: string, deviceId: number, wire: string): Promise<Uint8Array> { return exclusive(this.uid, () => this.decryptFromUnlocked(uid, deviceId, wire)); }
  private async decryptFromUnlocked(uid: string, deviceId: number, wire: string): Promise<Uint8Array> {
    const dot = wire.indexOf("."); const type = wire.slice(0, dot); if (dot < 1 || (type !== "1" && type !== "3")) throw new E2EEError("bad-format", "Unrecognised message format.");
    if (!(await this.isPinned(uid, deviceId))) throw new E2EEError("untrusted", "Sent from a device you haven’t verified.");
    const cipher = new SessionCipher(this.store, new SignalProtocolAddress(uid, deviceId));
    let body: string; try { body = atob(wire.slice(dot + 1)); } catch { throw new E2EEError("bad-format", "Unrecognised message format."); }
    try {
      const pt = type === "3" ? await cipher.decryptPreKeyWhisperMessage(body, "binary") : await cipher.decryptWhisperMessage(body, "binary");
      return unpad(new Uint8Array(pt));
    } catch (e) { if (e instanceof E2EEError) throw e; throw new E2EEError("undecryptable", "Couldn’t be decrypted."); }
  }
}

export const sealJson = (o: unknown) => utf8(JSON.stringify(o));
export const openJson = <T>(u: Uint8Array): T => JSON.parse(unutf8(u)) as T;


/**
 * Same digits as the library's FingerprintGenerator(5200), but hashed with the platform's native SHA-512.
 * The library's bundled pure-JS hash needs ~10,000 rounds and took tens of seconds in a browser (the screen looked stuck).
 */
async function numericFingerprint(localId: string, localKey: ArrayBuffer, remoteId: string, remoteKey: ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return new FingerprintGenerator(5200).createFor(localId, localKey, remoteId, remoteKey);
  const one = async (id: string, key: ArrayBuffer) => {
    const k = new Uint8Array(key), idb = new Uint8Array(id.length); for (let i = 0; i < id.length; i++) idb[i] = id.charCodeAt(i) & 0xff; // library uses a binary string
    const first = new Uint8Array(2 + k.length + idb.length); first.set(k, 2); first.set(idb, 2 + k.length); // version 0 (uint16 LE) + key + id
    let h = new Uint8Array(await subtle.digest("SHA-512", concat(first, k)));
    for (let i = 1; i < 5200; i++) h = new Uint8Array(await subtle.digest("SHA-512", concat(h, k)));
    let out = ""; for (const o of [0, 5, 10, 15, 20, 25]) out += String((((h[o] * 2 ** 32) + h[o + 1] * 2 ** 24 + h[o + 2] * 2 ** 16 + h[o + 3] * 2 ** 8 + h[o + 4]) % 100000)).padStart(5, "0");
    return out;
  };
  return [await one(localId, localKey), await one(remoteId, remoteKey)].sort().join("");
}
const concat = (a: Uint8Array, b: Uint8Array) => { const r = new Uint8Array(a.length + b.length); r.set(a, 0); r.set(b, a.length); return r; };
