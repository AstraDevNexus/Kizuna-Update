import { randomBytes, b64, unb64, utf8, unutf8, toAB } from "./bytes";

/** A tiny async key-value interface. Values are strings. */
export interface Persist { get(k: string): Promise<string | undefined>; set(k: string, v: string): Promise<void>; del(k: string): Promise<void>; keys(prefix: string): Promise<string[]> }

export class MemoryPersist implements Persist {
  m = new Map<string, string>();
  async get(k: string) { return this.m.get(k); }
  async set(k: string, v: string) { this.m.set(k, v); }
  async del(k: string) { this.m.delete(k); }
  async keys(p: string) { return [...this.m.keys()].filter((k) => k.startsWith(p)); }
}

/**
 * Wraps any Persist so values are AES-256-GCM encrypted at rest with a key the app can use but not read out
 * (a non-extractable CryptoKey). The record name is bound in as additional data so values can't be swapped between names.
 * Where the platform offers a hardware/OS key store (Android Keystore, Windows DPAPI), that is the better home for the key;
 * see docs/E2EE.md for what is and isn't wired up.
 */
export class SealedPersist implements Persist {
  constructor(private inner: Persist, private key: CryptoKey) {}
  async get(k: string) {
    const v = await this.inner.get(k); if (v === undefined) return undefined;
    const raw = unb64(v); const iv = raw.slice(0, 12); const ct = raw.slice(12);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: toAB(iv), additionalData: toAB(utf8(k)) }, this.key, toAB(ct));
    return unutf8(pt);
  }
  async set(k: string, v: string) {
    const iv = randomBytes(12);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: toAB(iv), additionalData: toAB(utf8(k)) }, this.key, toAB(utf8(v))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); await this.inner.set(k, b64(out));
  }
  del(k: string) { return this.inner.del(k); }
  keys(p: string) { return this.inner.keys(p); }
}

/** A non-extractable AES-GCM key built from 32 bytes handed over by the OS key store. The bytes are wiped after import. */
export async function keyFromBytes(b64Key: string): Promise<CryptoKey> {
  const raw = unb64(b64Key); if (raw.length !== 32) throw new Error("The secure key store returned an unusable key.");
  try { return await crypto.subtle.importKey("raw", toAB(raw), "AES-GCM", false, ["encrypt", "decrypt"]); } finally { raw.fill(0); }
}

export const newWrappingKey = () => crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);

/** Browser/WebView persistence in IndexedDB, plus a non-extractable wrapping key kept in the same database. */
export function indexedDbPersist(dbName = "kizuna-e2ee") {
  const open = () => new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(dbName, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("keys"); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async <T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => {
    const db = await open();
    return new Promise<T>((res, rej) => { const r = f(db.transaction(store, mode).objectStore(store)); r.onsuccess = () => { db.close(); res(r.result); }; r.onerror = () => { db.close(); rej(r.error); }; });
  };
  const raw: Persist = {
    get: (k) => tx<string | undefined>("kv", "readonly", (s) => s.get(k)),
    set: async (k, v) => { await tx("kv", "readwrite", (s) => s.put(v, k)); },
    del: async (k) => { await tx("kv", "readwrite", (s) => s.delete(k)); },
    keys: async (p) => ((await tx<IDBValidKey[]>("kv", "readonly", (s) => s.getAllKeys())) as string[]).filter((k) => k.startsWith(p)),
  };
  const hasWrappingKey = async () => !!(await tx<CryptoKey | undefined>("keys", "readonly", (s) => s.get("wrap")));
  const dropWrappingKey = async () => { await tx("keys", "readwrite", (s) => s.delete("wrap")); };
  const destroy = () => new Promise<void>((res) => { const r = indexedDB.deleteDatabase(dbName); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  const wrappingKey = async () => {
    const have = await tx<CryptoKey | undefined>("keys", "readonly", (s) => s.get("wrap"));
    if (have) return have; const k = await newWrappingKey();
    // add() fails if another tab got there first; then use theirs so every tab seals with the same key
    try { await tx("keys", "readwrite", (s) => s.add(k, "wrap")); return k; } catch { return (await tx<CryptoKey | undefined>("keys", "readonly", (s) => s.get("wrap")))!; }
  };
  return { raw, wrappingKey, hasWrappingKey, dropWrappingKey, destroy };
}
