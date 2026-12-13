import { b64, randomBytes, toAB, unb64, utf8 } from "./bytes";
import { E2EEError } from "./signal";

const AAD = utf8("kizuna-file-v1");
export interface EncryptedFile { data: Uint8Array; key: string; size: number }

/** Encrypt a file with a fresh random AES-256-GCM key. Upload `data`; send `key` only inside an end-to-end encrypted message. */
export async function encryptFile(plain: Uint8Array): Promise<EncryptedFile> {
  const raw = randomBytes(32); const iv = randomBytes(12);
  const key = await crypto.subtle.importKey("raw", toAB(raw), "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: toAB(iv), additionalData: toAB(AAD) }, key, toAB(plain)));
  const data = new Uint8Array(12 + ct.length); data.set(iv); data.set(ct, 12);
  return { data, key: b64(raw), size: plain.length };
}

/** Decrypt on this device. Any modification of the downloaded bytes fails authentication. */
export async function decryptFile(data: Uint8Array, keyB64: string): Promise<Uint8Array> {
  if (data.length < 29) throw new E2EEError("bad-format", "File is too short.");
  try {
    const key = await crypto.subtle.importKey("raw", toAB(unb64(keyB64)), "AES-GCM", false, ["decrypt"]);
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: toAB(data.slice(0, 12)), additionalData: toAB(AAD) }, key, toAB(data.slice(12))));
  } catch { throw new E2EEError("undecryptable", "That file couldn’t be decrypted or has been changed."); }
}
