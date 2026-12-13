import { useEffect, useState } from "react";
import type { Attachment } from "../types";
import { decryptedUrl } from "../services/encfiles";

/** Image from an encrypted chat: fetched as ciphertext, decrypted locally, then shown. */
export function EncryptedImage({ a, className }: { a: Attachment; className?: string }) {
  const [src, setSrc] = useState(""); const [err, setErr] = useState("");
  useEffect(() => { let off = false; decryptedUrl(a).then((u) => !off && setSrc(u)).catch((e) => !off && setErr(e instanceof Error ? e.message : "Couldn’t open this image.")); return () => { off = true; }; }, [a.url, a.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <span className="block rounded-xl bg-black/20 px-3 py-6 text-center text-xs">{err}</span>;
  if (!src) return <span className="block animate-pulse rounded-xl bg-black/20 px-3 py-10 text-center text-xs text-ink-mute">Decrypting…</span>;
  return <img src={src} alt={a.name} className={className} />;
}
