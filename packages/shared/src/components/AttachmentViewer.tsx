import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileArchive, FileText, Minus, Plus, RotateCcw, X } from "lucide-react";
import type { Attachment } from "../types";
import { fetchFile, fileKind, FileUnavailableError, isTrustedFileUrl, prettySize, safeName, saveToDevice } from "../services/files";
import { toast } from "./Toast";
import { decryptedUrl } from "../services/encfiles";

let open: ((a: Attachment | null) => void) | null = null;
/** Opens the in-app viewer (PDF, image/GIF, archive info). Never navigates away from Kizuna. */
export const openAttachment = (a: Attachment) => open?.(a);

export function AttachmentViewerHost() {
  const [att, setAtt] = useState<Attachment | null>(null);
  const [ready, setReady] = useState<Attachment | null>(null); const [err, setErr] = useState("");
  useEffect(() => { open = setAtt; return () => { open = null; }; }, []);
  // Encrypted files are downloaded as ciphertext and decrypted here, then previewed from a local blob: URL.
  useEffect(() => {
    setReady(null); setErr(""); if (!att) return; if (!att.key) { setReady(att); return; }
    let off = false; decryptedUrl(att).then((u) => !off && setReady({ ...att, url: u, key: undefined })).catch((e) => !off && setErr(e instanceof Error ? e.message : "Couldn’t open this file."));
    return () => { off = true; };
  }, [att]);
  if (!att) return null;
  if (ready) return <Viewer att={ready} onClose={() => setAtt(null)} />;
  return (
    <div className="fixed inset-0 z-[1050] grid place-items-center bg-night-950/95 p-6 text-center" role="dialog" aria-modal="true" aria-label="Opening encrypted file">
      <div><p className={err ? "text-busy" : "text-ink-soft"}>{err || "Decrypting on this device…"}</p><button className="mt-4 rounded-lg border border-lav-400/30 px-3 py-1.5 text-sm" onClick={() => setAtt(null)}>Close</button></div>
    </div>
  );
}

function Viewer({ att, onClose }: { att: Attachment; onClose(): void }) {
  const kind = fileKind(att.name, att.mime, att.kind);
  const [dl, setDl] = useState<number | null>(null); // download progress; -1 = unknown size
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); closeRef.current?.focus();
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [onClose]);

  const download = useCallback(async () => {
    if (!att.url || dl !== null) return; setDl(0);
    try {
      const blob = await fetchFile(att.url, setDl); const r = await saveToDevice(att.name, blob);
      if (r.ok) toast(r.where ? `Saved to ${r.where}` : "Download ready", "success"); else if (!("cancelled" in r && r.cancelled)) toast(r.message, "error");
    } catch (e) { toast(e instanceof FileUnavailableError ? e.message : "The download failed. Try again.", "error"); } finally { setDl(null); }
  }, [att.url, att.name, dl]);

  const canGet = !!att.url && isTrustedFileUrl(att.url) || att.url?.startsWith("blob:"); // blob: = demo mode previews
  return (
    <div className="fixed inset-0 z-[1050] flex flex-col bg-night-950/95 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Preview of ${att.name}`}>
      <header className="flex items-center gap-3 border-b border-lav-400/15 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1"><p className="truncate font-medium">{safeName(att.name)}</p><p className="text-xs text-ink-soft">{[kind === "pdf" ? "PDF document" : kind === "image" ? "Image" : kind === "zip" ? "ZIP archive" : "File", prettySize(att.size)].filter(Boolean).join(" · ")}</p></div>
        <button onClick={() => void download()} disabled={!canGet || dl !== null} className="flex items-center gap-2 rounded-xl bg-lav-500 px-3.5 py-2 text-sm font-medium text-white disabled:opacity-60"><Download className="h-4 w-4" />{dl === null ? "Download" : dl < 0 ? "Downloading…" : `${dl}%`}</button>
        <button ref={closeRef} onClick={onClose} aria-label="Close preview" className="btn-icon h-10 w-10"><X className="h-5 w-5" /></button>
      </header>
      {dl !== null && dl >= 0 && <div role="progressbar" aria-valuenow={dl} aria-label="Download progress" className="h-0.5 bg-night-800"><div className="h-full bg-lav-300 transition-all" style={{ width: `${dl}%` }} /></div>}
      <div className="min-h-0 flex-1">
        {!att.url ? <Msg>This file isn’t available.</Msg> : kind === "image" ? <ImageView url={att.url} name={att.name} /> : kind === "pdf" ? <PdfView url={att.url} onDownload={() => void download()} /> : <InfoView att={att} kind={kind} onDownload={() => void download()} busy={dl !== null} />}
      </div>
    </div>
  );
}
const Msg = ({ children }: { children: React.ReactNode }) => <div className="grid h-full place-items-center p-6 text-center text-ink-soft">{children}</div>;

function ImageView({ url, name }: { url: string; name: string }) {
  const [z, setZ] = useState(1); const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const box = useRef<HTMLDivElement>(null);
  const zoom = (d: number) => setZ((v) => Math.min(5, Math.max(0.5, +(v + d).toFixed(2))));
  return (
    <div className="relative h-full">
      <div ref={box} className="h-full overflow-auto p-4" onWheel={(e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 0.2 : -0.2); } }}>
        {state === "loading" && <Msg>Loading…</Msg>}
        {state === "error" && <Msg>This image couldn’t be loaded. It may have been removed, or its link has expired.</Msg>}
        <img src={url} alt={name} draggable={false} onLoad={() => setState("ok")} onError={() => setState("error")} onDoubleClick={() => setZ((v) => (v > 1 ? 1 : 2.5))}
          className={`mx-auto select-none rounded-lg object-contain ${state === "ok" ? "" : "hidden"}`} style={{ width: `${z * 100}%`, maxWidth: z <= 1 ? "100%" : "none", maxHeight: z <= 1 ? "100%" : "none", touchAction: "pan-x pan-y pinch-zoom" }} />
      </div>
      <ZoomBar z={z} onZoom={zoom} onReset={() => setZ(1)} />
    </div>
  );
}
function ZoomBar({ z, onZoom, onReset }: { z: number; onZoom(d: number): void; onReset(): void }) {
  return (
    <div className="glass absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1.5" role="group" aria-label="Zoom">
      <button className="btn-icon h-9 w-9" aria-label="Zoom out" onClick={() => onZoom(-0.25)}><Minus className="h-4 w-4" /></button>
      <button className="min-w-12 text-sm tabular-nums" aria-label="Reset zoom" onClick={onReset}>{Math.round(z * 100)}%</button>
      <button className="btn-icon h-9 w-9" aria-label="Zoom in" onClick={() => onZoom(0.25)}><Plus className="h-4 w-4" /></button>
      <button className="btn-icon h-9 w-9" aria-label="Fit to screen" onClick={onReset}><RotateCcw className="h-4 w-4" /></button>
    </div>
  );
}

/** PDF rendering with pdf.js (loaded on demand). The file is fetched into memory and drawn page by page — never handed to an external tab. */
function PdfView({ url, onDownload }: { url: string; onDownload(): void }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ s: "loading"; pct: number } | { s: "ready"; pages: number } | { s: "error"; msg: string }>({ s: "loading", pct: 0 });
  const [z, setZ] = useState(1); const [tries, setTries] = useState(0);
  const doc = useRef<import("pdfjs-dist").PDFDocumentProxy | null>(null);

  useEffect(() => {
    const ctl = new AbortController(); let dead = false; setState({ s: "loading", pct: 0 });
    (async () => {
      try {
        const blob = await fetchFile(url, (pct) => !dead && setState({ s: "loading", pct }), ctl.signal);
        const [pdfjs, worker] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.mjs?url")]);
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const d = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false, enableXfa: false }).promise;
        if (dead) { void d.destroy(); return; }
        doc.current = d; setState({ s: "ready", pages: d.numPages });
      } catch (e) {
        if (dead || (e as Error).name === "AbortError") return;
        setState({ s: "error", msg: e instanceof FileUnavailableError ? e.message : /password/i.test(String((e as Error).message)) ? "This PDF is password-protected, so it can’t be previewed. Download it to open it elsewhere." : "This PDF couldn’t be displayed. You can still download it." });
      }
    })();
    return () => { dead = true; ctl.abort(); void doc.current?.destroy(); doc.current = null; };
  }, [url, tries]);

  const zoom = (d: number) => setZ((v) => Math.min(3, Math.max(0.5, +(v + d).toFixed(2))));
  if (state.s === "loading") return <Msg><div><div className="mx-auto mb-3 h-1.5 w-48 overflow-hidden rounded-full bg-night-800"><div className="h-full bg-lav-400 transition-all" style={{ width: `${state.pct < 0 ? 40 : Math.max(8, state.pct)}%` }} /></div>Loading PDF{state.pct > 0 ? ` · ${state.pct}%` : "…"}</div></Msg>;
  if (state.s === "error") return <Msg><div className="max-w-sm"><FileText className="mx-auto mb-3 h-10 w-10 text-lav-300" /><p className="mb-4">{state.msg}</p><div className="flex justify-center gap-2"><button className="rounded-xl border border-lav-400/30 px-4 py-2 text-sm" onClick={() => setTries((t) => t + 1)}>Try again</button><button className="rounded-xl bg-lav-500 px-4 py-2 text-sm font-medium text-white" onClick={onDownload}>Download</button></div></div></Msg>;
  return (
    <div className="relative h-full">
      <div ref={host} className="h-full overflow-auto bg-night-900/60 px-3 py-4" style={{ touchAction: "pan-x pan-y pinch-zoom" }}>
        <div className="mx-auto flex w-fit flex-col items-center gap-4">{Array.from({ length: state.pages }, (_, i) => <PdfPage key={i} doc={doc} n={i + 1} scale={z} root={host} />)}</div>
      </div>
      <ZoomBar z={z} onZoom={zoom} onReset={() => setZ(1)} />
    </div>
  );
}

function PdfPage({ doc, n, scale, root }: { doc: React.MutableRefObject<import("pdfjs-dist").PDFDocumentProxy | null>; n: number; scale: number; root: React.RefObject<HTMLDivElement> }) {
  const cv = useRef<HTMLCanvasElement>(null); const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(n <= 2); const [size, setSize] = useState<{ w: number; h: number }>({ w: 600, h: 800 });
  useEffect(() => { const el = wrap.current; if (!el) return; const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { root: root.current, rootMargin: "800px 0px" }); io.observe(el); return () => io.disconnect(); }, [root]);
  useEffect(() => {
    const d = doc.current, canvas = cv.current; if (!d || !canvas || !visible) return; let task: { cancel(): void } | null = null; let dead = false;
    void d.getPage(n).then((page) => {
      if (dead) return;
      const avail = Math.max(280, (root.current?.clientWidth ?? 700) - 24);
      const base = page.getViewport({ scale: 1 }); const fit = Math.min(avail / base.width, 2) * scale;
      const vp = page.getViewport({ scale: fit * Math.min(window.devicePixelRatio || 1, 2) });
      canvas.width = vp.width; canvas.height = vp.height; canvas.style.width = `${vp.width / Math.min(window.devicePixelRatio || 1, 2)}px`; canvas.style.height = `${vp.height / Math.min(window.devicePixelRatio || 1, 2)}px`;
      setSize({ w: parseFloat(canvas.style.width), h: parseFloat(canvas.style.height) });
      const t = page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp }); task = t; t.promise.catch(() => {});
    }).catch(() => {});
    return () => { dead = true; task?.cancel(); };
  }, [doc, n, scale, visible, root]);
  return <div ref={wrap} className="rounded bg-white shadow-lg shadow-black/40" style={{ minWidth: size.w, minHeight: size.h }}><canvas ref={cv} aria-label={`Page ${n}`} className="block" /></div>;
}

function InfoView({ att, kind, onDownload, busy }: { att: Attachment; kind: string; onDownload(): void; busy: boolean }) {
  const Icon = kind === "zip" ? FileArchive : FileText;
  const ext = att.name.includes(".") ? att.name.split(".").pop()!.toUpperCase() : "";
  return (
    <Msg><div className="glass w-full max-w-sm rounded-2xl p-6">
      <Icon className="mx-auto mb-3 h-14 w-14 text-lav-300" />
      <p className="break-all text-lg font-semibold">{safeName(att.name)}</p>
      <dl className="my-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-left text-sm"><dt className="text-ink-mute">Type</dt><dd>{kind === "zip" ? "ZIP archive" : ext ? `${ext} file` : "File"}{att.mime ? ` (${att.mime})` : ""}</dd><dt className="text-ink-mute">Size</dt><dd>{prettySize(att.size) || "Unknown"}</dd></dl>
      <button onClick={onDownload} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-lav-500 py-2.5 font-medium text-white disabled:opacity-60"><Download className="h-4 w-4" />Download</button>
      <p className="mt-3 text-xs text-ink-mute">Kizuna never opens, extracts or runs downloaded files. Only open files from people you trust.</p>
    </div></Msg>
  );
}
