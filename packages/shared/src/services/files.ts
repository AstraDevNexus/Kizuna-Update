import { getPlatform } from "./platform";

export type FileKind = "pdf" | "image" | "zip" | "other";
export function fileKind(name: string, mime?: string, kindHint?: string): FileKind {
  const n = name.toLowerCase();
  if (mime === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (kindHint === "image" || /^image\/(png|jpe?g|webp|gif)$/.test(mime ?? "") || /\.(png|jpe?g|webp|gif)$/.test(n)) return "image";
  if (/zip/.test(mime ?? "") || /\.(zip|7z|rar)$/.test(n)) return "zip";
  return "other";
}
export const prettySize = (b?: number) => (b == null ? "" : b < 1024 ? `${b} B` : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);

export class FileUnavailableError extends Error {}

/** Only fetch files that live on our own upload host. */
export const isTrustedFileUrl = (u: string) => /^https:\/\/res\.cloudinary\.com\//.test(u) || u.startsWith("blob:");

/** Downloads a file into memory with progress (0–100, or -1 if the size is unknown). */
export async function fetchFile(url: string, onProgress?: (pct: number) => void, signal?: AbortSignal): Promise<Blob> {
  if (!isTrustedFileUrl(url)) throw new FileUnavailableError("This link isn’t from Kizuna’s file storage, so it won’t be opened.");
  let res: Response;
  try { res = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" }); }
  catch (e) { if ((e as Error).name === "AbortError") throw e; throw new FileUnavailableError("Couldn’t reach the file. Check your connection and try again."); }
  if (res.status === 404 || res.status === 410) throw new FileUnavailableError("This file is no longer available.");
  if (res.status === 401 || res.status === 403) throw new FileUnavailableError("This file can’t be opened. Its link may have expired, or file delivery is turned off for the storage account.");
  if (!res.ok) throw new FileUnavailableError(`The file couldn’t be loaded (error ${res.status}).`);
  const total = Number(res.headers.get("content-length")) || 0;
  if (!res.body || !total) { onProgress?.(-1); return res.blob(); }
  const reader = res.body.getReader(); const parts: Uint8Array[] = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress?.(Math.min(99, Math.round((got / total) * 100))); }
  onProgress?.(100);
  return new Blob(parts as BlobPart[], { type: res.headers.get("content-type") ?? "application/octet-stream" });
}

/** Filenames are shown and saved as sent, minus anything that could path-traverse or confuse the OS. */
export const safeName = (n: string) => n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "").slice(0, 150) || "file";

export async function saveToDevice(name: string, blob: Blob) { return getPlatform().saveFile?.(safeName(name), blob) ?? { ok: false as const, message: "Saving files isn’t supported here." }; }
