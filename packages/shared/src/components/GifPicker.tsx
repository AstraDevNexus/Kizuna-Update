import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useApp } from "../contexts/AppContext";
import { importGif, removeGif, watchGifs, type SavedGif } from "../services/gifs";
import { explainWrite } from "../utils";
import { toast } from "./Toast";

/** The user's own GIF collection: import from the device, tap to send, remove. Every item is a real, animated file. */
export function GifPicker({ chatId, onSent }: { chatId: string; onSent(): void }) {
  const { user } = useAuth(); const { sendGif, isLive } = useApp();
  const uid = user?.uid ?? "";
  const [gifs, setGifs] = useState<SavedGif[] | null>(null);
  const [err, setErr] = useState(""); const [pct, setPct] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!isLive || !uid) { setGifs([]); return; } return watchGifs(uid, setGifs, () => { setGifs([]); setErr("Couldn’t load your GIFs."); }); }, [uid, isLive]);

  const add = async (f?: File) => {
    if (!f) return; setErr(""); setPct(0);
    try { if (!isLive) throw new Error("Importing GIFs needs a live Kizuna account (not demo mode)."); await importGif(uid, f, setPct); toast("GIF added to your collection", "success"); }
    catch (e) { setErr(explainWrite(e, "That GIF couldn’t be imported.")); } finally { setPct(null); }
  };
  const send = (g: SavedGif) => { void sendGif(chatId, g).then(onSent).catch((e) => setErr(explainWrite(e, "That GIF couldn’t be sent."))); };
  const del = (g: SavedGif) => { void removeGif(uid, g.id).catch(() => setErr("Couldn’t remove that GIF.")); };

  return (
    <div className="w-[min(20rem,calc(100vw-2rem))]">
      <div className="mb-2 flex items-center justify-between"><b className="text-sm">Your GIFs</b>
        <button className="flex items-center gap-1 rounded-lg bg-lav-500/20 px-2.5 py-1 text-sm hover:bg-lav-500/30 disabled:opacity-50" disabled={pct !== null} onClick={() => input.current?.click()}><Plus className="h-4 w-4" />Import</button>
      </div>
      {pct !== null && <div role="progressbar" aria-valuenow={pct} aria-label="Importing GIF" className="mb-2 h-1.5 overflow-hidden rounded-full bg-night-800"><div className="h-full bg-lav-400" style={{ width: `${pct}%` }} /></div>}
      {err && <p role="alert" className="mb-2 text-xs text-busy">{err}</p>}
      {gifs === null ? <p className="py-6 text-center text-sm text-ink-soft">Loading…</p>
        : gifs.length === 0 ? <p className="py-6 text-center text-sm text-ink-soft">No GIFs yet. Import one from your device and it will be here, animated, whenever you need it.</p>
        : <ul className="grid max-h-64 grid-cols-3 gap-1.5 overflow-y-auto">{gifs.map((g) => (
            <li key={g.id} className="group relative aspect-square overflow-hidden rounded-lg bg-night-800">
              <button className="h-full w-full" aria-label={`Send GIF ${g.name}`} onClick={() => send(g)}><img src={g.url} alt={g.name} loading="lazy" className="h-full w-full object-cover" /></button>
              <button aria-label={`Remove ${g.name}`} onClick={() => del(g)} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
            </li>))}</ul>}
      <input ref={input} type="file" accept="image/gif" hidden onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
