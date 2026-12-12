import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Lock, LockOpen, Trash2 } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useShared } from "../contexts/SharedContext";
import type { Capsule, CapsuleContent } from "../types";
import { fmtDay, fmtClock, toDateInput } from "../utils/calendar";
import { untilLabel } from "../utils";
import { Modal } from "./Modal";

const field = "glass-soft h-11 w-full rounded-xl px-3 text-[15px] outline-none disabled:opacity-60";

export function CapsuleDialog({ onClose }: { onClose(): void }) {
  const { createCapsule } = useShared();
  const { members, me, now } = useApp();
  const [title, setTitle] = useState(""); const [to, setTo] = useState("everyone"); const [body, setBody] = useState("");
  const [date, setDate] = useState(() => toDateInput(Date.now() + 30 * 86400000)); const [time, setTime] = useState("09:00");
  const [file, setFile] = useState<File | null>(null); const [err, setErr] = useState(""); const [pct, setPct] = useState<number | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    const unlockAt = new Date(`${date}T${time}`).getTime();
    if (!title.trim() || !body.trim()) return setErr("Add a title and a message.");
    if (Number.isNaN(unlockAt) || unlockAt < now + 60 * 60_000) return setErr("Pick an unlock time at least an hour from now.");
    if (unlockAt > now + 3650 * 86400000) return setErr("The latest unlock date is ten years away.");
    setPct(0);
    try { await createCapsule({ title, to, unlockAt, body, file: file ?? undefined }, setPct); onClose(); }
    catch (x) { setErr(x instanceof Error && !("code" in x) ? x.message : "Couldn’t seal the capsule. Check your connection and try again."); setPct(null); }
  };
  return (
    <Modal title="New time capsule" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-soft">Write something now that opens on a day you choose. Until then, nobody else can read it — the lock is enforced by the server’s clock, not by the app.</p>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Title (everyone sees this, so keep it a teaser)</span><input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Open when exams are over" className={field} /></label>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">For</span>
          <select value={to} onChange={(e) => setTo(e.target.value)} className={field}><option value="everyone">Everyone</option>{members.filter((m) => m.id !== me.id).map((m) => <option key={m.id} value={m.id}>{m.name} only</option>)}</select></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm"><span className="mb-1 block text-ink-soft">Opens on</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} required /></label>
          <label className="block text-sm"><span className="mb-1 block text-ink-soft">At</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} required /></label>
        </div>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Message</span><textarea value={body} maxLength={3000} rows={5} onChange={(e) => setBody(e.target.value)} className="glass-soft w-full resize-none rounded-xl px-3 py-2 outline-none" /></label>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Photo (optional)</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></label>
        {pct !== null && <div role="progressbar" aria-valuenow={pct} aria-label="Sealing" className="h-1.5 overflow-hidden rounded-full bg-night-800"><div className="h-full bg-lav-400 transition-all" style={{ width: `${pct}%` }} /></div>}
        {err && <p role="alert" className="rounded-lg bg-busy/15 px-3 py-2 text-sm text-busy">{err}</p>}
        <p className="text-xs text-ink-mute">You can re-read your own capsule any time. A sealed capsule can’t be edited — only deleted by you.</p>
        <button disabled={pct !== null} className="h-11 w-full rounded-xl bg-lav-500 font-medium text-white disabled:opacity-60">{pct !== null ? "Sealing…" : "Seal capsule"}</button>
      </form>
    </Modal>
  );
}

export function CapsuleCard({ c }: { c: Capsule }) {
  const { openCapsule, deleteCapsule } = useShared();
  const { memberById, me, now } = useApp();
  const [content, setContent] = useState<CapsuleContent | null>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const mine = c.createdBy === me.id; const forMe = c.to === "everyone" || c.to === me.id;
  const open = now >= c.unlockAt;
  const who = c.to === "everyone" ? "everyone" : c.to === me.id ? "you" : memberById(c.to)?.name ?? "someone";
  useEffect(() => { setContent(null); }, [c.id]);
  const read = async () => {
    setBusy(true); setErr("");
    try { setContent(await openCapsule(c.id)); }
    catch (x) { setErr((x as { code?: string }).code === "permission-denied" ? "The server says this isn’t open yet. Check your device’s date and time." : "Couldn’t open it. Check your connection."); }
    finally { setBusy(false); }
  };
  const del = async () => { if (confirm("Delete this capsule? Its message will be gone for good.")) { try { await deleteCapsule(c.id); } catch { setErr("Couldn’t delete it."); } } };
  const canRead = (open && forMe) || mine;
  return (
    <li className="glass rounded-card p-4">
      <div className="flex items-start gap-3">
        {open ? <LockOpen className="mt-0.5 h-5 w-5 shrink-0 text-ok" aria-hidden /> : <Lock className="mt-0.5 h-5 w-5 shrink-0 text-lav-300" aria-hidden />}
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{c.title}</p>
          <p className="text-sm text-ink-soft">From {c.createdBy === me.id ? "you" : memberById(c.createdBy)?.name ?? "someone"} to {who} · {open ? `opened ${fmtDay(c.unlockAt)}` : `opens ${fmtDay(c.unlockAt)}, ${fmtClock(c.unlockAt)} (in ${untilLabel(c.unlockAt - now)})`}</p>
        </div>
        {mine && <button aria-label={`Delete capsule ${c.title}`} className="btn-icon h-8 w-8 hover:!bg-busy/20" onClick={() => void del()}><Trash2 className="h-4 w-4" /></button>}
      </div>
      {!content && canRead && <button onClick={() => void read()} disabled={busy} className="mt-3 rounded-xl bg-lav-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{open ? "Open capsule" : "Peek at my capsule"}</button>}
      {!canRead && open && !forMe && <p className="mt-2 text-sm text-ink-mute">Addressed to {who} — only they can open it.</p>}
      {content && <div className="mt-3 space-y-3 rounded-xl bg-lav-500/10 p-4"><p className="whitespace-pre-wrap">{content.body}</p>
        {content.imageUrl && <img src={content.imageUrl} alt="Attached to the capsule" loading="lazy" className="max-h-72 rounded-xl object-contain" />}</div>}
      {err && <p role="alert" className="mt-2 text-sm text-busy">{err}</p>}
    </li>
  );
}

export function useSortedCapsules(capsules: Capsule[], now: number) {
  return useMemo(() => ({ locked: capsules.filter((c) => c.unlockAt > now).sort((a, b) => a.unlockAt - b.unlockAt), opened: capsules.filter((c) => c.unlockAt <= now).sort((a, b) => b.unlockAt - a.unlockAt) }), [capsules, now]);
}
