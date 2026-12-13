import { decryptFile } from "../crypto/files";
import type { Attachment } from "../types";
import { fetchFile } from "./files";

// The sender chooses the declared type, so only plain, non-scriptable types are honoured.
const SAFE_MIME = /^(image\/(png|jpeg|gif|webp|avif)|application\/(pdf|zip))$/;
const cache = new Map<string, Promise<string>>();
/** Downloads an encrypted file, decrypts it on this device and returns a local blob: URL. Nothing readable ever leaves the device. */
export function decryptedUrl(a: Attachment, onProgress?: (pct: number) => void): Promise<string> {
  if (!a.url || !a.key) return Promise.reject(new Error("This file can’t be opened."));
  const cloud = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  if (cloud && !a.url.startsWith(`https://res.cloudinary.com/${cloud}/`)) return Promise.reject(new Error("This file isn’t stored in Kizuna’s file storage, so it won’t be opened."));
  const k = `${a.url}|${a.key}`; const hit = cache.get(k); if (hit) return hit;
  const key = a.key;
  const p = (async () => {
    const enc = new Uint8Array(await (await fetchFile(a.url!, onProgress)).arrayBuffer());
    const plain = await decryptFile(enc, key);
    return URL.createObjectURL(new Blob([plain as BlobPart], { type: SAFE_MIME.test(a.mime ?? "") ? a.mime! : "application/octet-stream" }));
  })();
  cache.set(k, p); p.catch(() => cache.delete(k));
  return p;
}
