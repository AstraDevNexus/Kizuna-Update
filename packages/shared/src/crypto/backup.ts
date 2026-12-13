/** Passphrase-protected backup of this device's key store (Argon2id + XChaCha20-Poly1305 from libsodium). Firebase never sees the passphrase. */
import sodium from "libsodium-wrappers-sumo";
import type { Persist } from "./persist";
import { b64, unb64 } from "./bytes";
import { E2EEError } from "./signal";

export const MIN_PASSPHRASE = 12;
const FORMAT = "kizuna-backup-v1";

export async function exportBackup(p: Persist, passphrase: string): Promise<string> {
  if (passphrase.length < MIN_PASSPHRASE) throw new E2EEError("bad-format", `Use at least ${MIN_PASSPHRASE} characters.`);
  await sodium.ready;
  const entries: Record<string, string> = {}; // Ratchet sessions are deliberately left out: restoring an old copy would rewind them and reuse message keys. After a restore the next message starts fresh sessions.
  for (const k of await p.keys("")) { if (k.startsWith("session:")) continue; const v = await p.get(k); if (v !== undefined) entries[k] = v; }
  const salt = sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES); const ops = sodium.crypto_pwhash_OPSLIMIT_MODERATE; const mem = sodium.crypto_pwhash_MEMLIMIT_MODERATE;
  const key = sodium.crypto_pwhash(32, passphrase, salt, ops, mem, sodium.crypto_pwhash_ALG_ARGON2ID13);
  const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
  const header = { f: FORMAT, salt: b64(salt), ops, mem, nonce: b64(nonce) };
  const ct = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(JSON.stringify(entries), JSON.stringify(header), null, nonce, key);
  sodium.memzero(key);
  return JSON.stringify({ ...header, ct: b64(ct) });
}

export async function importBackup(p: Persist, file: string, passphrase: string, expectOwner?: string): Promise<void> {
  await sodium.ready;
  let o: { f: string; salt: string; ops: number; mem: number; nonce: string; ct: string };
  try { o = JSON.parse(file); } catch { throw new E2EEError("bad-format", "That isn’t a Kizuna backup."); }
  if (o.f !== FORMAT || !o.salt || !o.nonce || !o.ct) throw new E2EEError("bad-format", "That isn’t a Kizuna backup.");
  // The file is untrusted until it authenticates, so only the parameters this app writes are accepted (no huge allocations).
  if (o.ops !== sodium.crypto_pwhash_OPSLIMIT_MODERATE || o.mem !== sodium.crypto_pwhash_MEMLIMIT_MODERATE) throw new E2EEError("bad-format", "That backup uses settings this version doesn’t accept.");
  const header = { f: o.f, salt: o.salt, ops: o.ops, mem: o.mem, nonce: o.nonce };
  const key = sodium.crypto_pwhash(32, passphrase, unb64(o.salt), o.ops, o.mem, sodium.crypto_pwhash_ALG_ARGON2ID13);
  let pt: string;
  try { pt = sodium.to_string(sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, unb64(o.ct), JSON.stringify(header), unb64(o.nonce), key)); }
  catch { throw new E2EEError("undecryptable", "Wrong passphrase, or the backup was changed."); }
  finally { sodium.memzero(key); }
  const entries = JSON.parse(pt) as Record<string, string>;
  if (expectOwner && entries.owner !== expectOwner) throw new E2EEError("untrusted", "That backup belongs to a different account.");
  for (const [k, v] of Object.entries(entries)) if (!k.startsWith("session:")) await p.set(k, v);
}
