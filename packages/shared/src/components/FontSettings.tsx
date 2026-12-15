import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Trash2, Type, Upload } from "lucide-react";
import { getScales, importFont, listFonts, loadAllFonts, removeFont, restoreDefaultFonts, SCALE_MAX, SCALE_MIN, selected, setFont, setScale, type StoredFont } from "../services/fonts";
import { toast } from "./Toast";

const SAMPLE = "Kizuna ✨ Hello · नमस्कार · मराठी मजकूर";

/** Settings → Appearance → Custom fonts. Fonts stay on this device. */
export function FontSettings() {
  const [fonts, setFonts] = useState<StoredFont[]>([]); const [sel, setSel] = useState(selected()); const [scale, setScaleState] = useState(getScales()); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const refresh = useCallback(async () => { try { await loadAllFonts(); setFonts(await listFonts()); setSel(selected()); } catch { setErr("Couldn’t read the fonts stored on this device."); } }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const pick = async (f: File | undefined) => {
    if (!f) return; setBusy(true); setErr("");
    try { const font = await importFont(f); await refresh(); toast(`Imported “${font.name}”. Preview it below, then apply.`, "success"); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn’t import that font."); } finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  const apply = (scope: "app" | "chat", f: StoredFont) => { setFont(scope, f.id, f.family); setTimeout(() => { setSel(selected()); setScaleState(getScales()); }, 0); };
  const size = (scope: "app" | "chat", v: number) => { setScale(scope, v); setScaleState(getScales()); };
  const del = async (f: StoredFont) => { if (!confirm(`Remove “${f.name}” from this device?`)) return; await removeFont(f.id).catch(() => setErr("Couldn’t remove it.")); await refresh(); };
  const usingAny = !!(sel.app || sel.chat);
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-1 flex items-center gap-2 font-medium text-lav-300"><Type className="h-4 w-4" />Custom fonts</h2>
      <p className="mb-3 text-xs text-ink-mute">Import your own .ttf, .otf or .woff2 font. Fonts stay on this device and are never uploaded. Marathi and Hindi letters a font doesn’t include use a standard font automatically.</p>
      <input ref={input} type="file" accept=".ttf,.otf,.woff2,font/ttf,font/otf,font/woff2" className="sr-only" aria-label="Choose a font file" onChange={(e) => void pick(e.target.files?.[0])} />
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => input.current?.click()} className="flex items-center gap-2 rounded-xl bg-lav-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"><Upload className="h-4 w-4" />{busy ? "Checking…" : "Import font"}</button>
        <button disabled={!usingAny} onClick={() => { restoreDefaultFonts(); setTimeout(() => { setSel(selected()); setScaleState(getScales()); }, 0); }} className="rounded-xl border border-lav-400/30 px-4 py-2 text-sm disabled:opacity-40">Restore default font</button>
      </div>
      {(sel.app || sel.chat) && (
        <div className="mt-4 space-y-3 rounded-xl border border-lav-400/15 p-3">
          <p className="text-sm font-medium">Text size</p>
          <p className="text-xs text-ink-mute">Decorative and script fonts often have small letters. Make them bigger here (a good starting size was chosen when you applied the font).</p>
          {([["app", "Whole app"], ["chat", "Chat messages"]] as const).filter(([k]) => sel[k]).map(([k, label]) => (
            <label key={k} className="block text-sm"><span className="mb-1 flex justify-between"><span>{label}</span><span className="tabular-nums text-xs text-ink-mute">{Math.round(scale[k] * 100)}%</span></span>
              <input type="range" min={SCALE_MIN} max={SCALE_MAX} step={0.05} value={scale[k]} onChange={(e) => size(k, Number(e.target.value))} aria-label={`${label} text size`} className="block h-6 w-full accent-lav-500" /></label>
          ))}
        </div>
      )}
      {err && <p role="alert" className="mt-3 rounded-lg bg-busy/15 px-3 py-2 text-sm text-busy">{err}</p>}
      <ul className="mt-4 space-y-3">
        {fonts.length === 0 && <li className="text-sm text-ink-mute">No custom fonts yet. The default font is in use.</li>}
        {fonts.map((f) => (
          <li key={f.id} className="rounded-xl border border-lav-400/15 p-3">
            <div className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
              <span className="text-xs text-ink-mute">{f.format.toUpperCase()} · {(f.size / 1024).toFixed(0)} KB</span></div>
            <p className="my-2 break-words rounded-lg bg-black/20 p-2 text-lg" style={{ fontFamily: `"${f.family}", "Noto Sans Devanagari","Nirmala UI","Mangal",system-ui,sans-serif` }} aria-label="Font preview">{SAMPLE}</p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button onClick={() => apply("app", f)} className="rounded-lg border border-lav-400/30 px-3 py-1.5">{sel.app === f.id ? <span className="flex items-center gap-1 text-ok"><Check className="h-3.5 w-3.5" />Whole app</span> : "Use for whole app"}</button>
              <button onClick={() => apply("chat", f)} className="rounded-lg border border-lav-400/30 px-3 py-1.5">{sel.chat === f.id ? <span className="flex items-center gap-1 text-ok"><Check className="h-3.5 w-3.5" />Chat messages</span> : "Use for chat messages only"}</button>
              <button onClick={() => void del(f)} className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1.5 text-busy hover:bg-busy/10" aria-label={`Remove ${f.name}`}><Trash2 className="h-3.5 w-3.5" />Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
