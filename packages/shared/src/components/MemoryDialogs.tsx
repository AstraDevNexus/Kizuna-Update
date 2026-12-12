import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useShared } from "../contexts/SharedContext";
import type { Memory } from "../types";
import { fmtDay, toDateInput } from "../utils/calendar";
import { Modal } from "./Modal";

const field = "glass-soft h-11 w-full rounded-xl px-3 text-[15px] outline-none disabled:opacity-60";
const dateMs = (v: string) => new Date(`${v}T12:00`).getTime();

export function AddMemoryDialog({ collectionId, onClose }: { collectionId?: string; onClose(): void }) {
  const { addPhotoMemory, collections } = useShared();
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState(""); const [date, setDate] = useState(toDateInput(Date.now())); const [col, setCol] = useState(collectionId ?? "");
  const [err, setErr] = useState(""); const [pct, setPct] = useState<number | null>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!file) return setErr("Choose a photo first."); setErr(""); setPct(0);
    try { await addPhotoMemory(file, { caption, collectionId: col || undefined, takenAt: dateMs(date) }, setPct); onClose(); }
    catch (x) { setErr(x instanceof Error ? x.message : "Couldn’t save that memory."); setPct(null); }
  };
  return (
    <Modal title="Add a memory" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="grid aspect-video cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-lav-400/40 text-sm text-ink-soft hover:bg-lav-500/10">
          {preview ? <img src={preview} alt="Selected photo preview" className="h-full w-full object-cover" /> : "Tap to choose a photo"}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" aria-label="Photo" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setErr(""); }} />
        </label>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Caption (optional)</span><textarea value={caption} maxLength={500} rows={2} onChange={(e) => setCaption(e.target.value)} className="glass-soft w-full resize-none rounded-xl px-3 py-2 outline-none" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm"><span className="mb-1 block text-ink-soft">When was it?</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} required /></label>
          <label className="block text-sm"><span className="mb-1 block text-ink-soft">Collection</span>
            <select value={col} onChange={(e) => setCol(e.target.value)} className={field}><option value="">None</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        </div>
        {pct !== null && <div role="progressbar" aria-valuenow={pct} aria-label="Uploading" className="h-1.5 overflow-hidden rounded-full bg-night-800"><div className="h-full bg-lav-400 transition-all" style={{ width: `${pct}%` }} /></div>}
        {err && <p role="alert" className="rounded-lg bg-busy/15 px-3 py-2 text-sm text-busy">{err}</p>}
        <p className="text-xs text-ink-mute">Memories are visible to everyone in Kizuna.</p>
        <button disabled={pct !== null} className="h-11 w-full rounded-xl bg-lav-500 font-medium text-white disabled:opacity-60">{pct !== null ? "Saving…" : "Save memory"}</button>
      </form>
    </Modal>
  );
}

export function MemoryViewer({ memory, onClose }: { memory: Memory; onClose(): void }) {
  const { updateMemory, deleteMemory, canEdit, collections } = useShared();
  const { memberById } = useApp();
  const editable = canEdit(memory.createdBy);
  const [caption, setCaption] = useState(memory.caption ?? ""); const [col, setCol] = useState(memory.collectionId ?? ""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); setErr(""); try { await updateMemory(memory.id, { caption, collectionId: col }); onClose(); } catch { setErr("Couldn’t save changes."); setBusy(false); } };
  const del = async () => { if (!confirm("Delete this memory for everyone?")) return; setBusy(true); try { await deleteMemory(memory.id); onClose(); } catch { setErr("Couldn’t delete it."); setBusy(false); } };
  return (
    <Modal title="Memory" onClose={onClose} wide>
      {memory.type === "photo" && memory.imageUrl && <a href={memory.imageUrl} target="_blank" rel="noopener noreferrer" aria-label="Open full-size photo"><img src={memory.imageUrl} alt={memory.caption || "Memory photo"} className="max-h-[55vh] w-full rounded-xl object-contain" /></a>}
      {memory.type === "message" && memory.message && (
        <blockquote className="rounded-xl border-l-4 border-lav-400 bg-lav-500/10 p-4 text-lg"><p className="whitespace-pre-wrap">{memory.message.text}</p>
          <footer className="mt-2 text-sm text-ink-soft">— {memberById(memory.message.senderId)?.name ?? "Someone"}, {fmtDay(memory.message.at)}</footer></blockquote>
      )}
      <p className="text-sm text-ink-soft">{fmtDay(memory.takenAt)} · added by {memberById(memory.createdBy)?.name ?? "Someone"}</p>
      <fieldset disabled={!editable || busy} className="space-y-3">
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Caption</span><textarea value={caption} maxLength={500} rows={2} onChange={(e) => setCaption(e.target.value)} className="glass-soft w-full resize-none rounded-xl px-3 py-2 outline-none disabled:opacity-60" /></label>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Collection</span>
          <select value={col} onChange={(e) => setCol(e.target.value)} className={field}><option value="">None</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      </fieldset>
      {err && <p role="alert" className="text-sm text-busy">{err}</p>}
      {editable && <div className="flex gap-2"><button onClick={() => void save()} disabled={busy} className="h-11 flex-1 rounded-xl bg-lav-500 font-medium text-white disabled:opacity-60">Save changes</button>
        <button onClick={() => void del()} disabled={busy} aria-label="Delete memory" className="grid h-11 w-11 place-items-center rounded-xl border border-busy/40 text-busy"><Trash2 className="h-4 w-4" /></button></div>}
    </Modal>
  );
}
