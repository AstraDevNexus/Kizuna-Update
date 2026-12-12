import { useEffect, useState, type FormEvent } from "react";
import { Trash2, X } from "lucide-react";
import { useCalendar } from "../contexts/CalendarContext";
import type { CalEvent, EventKind } from "../types";
import { cx } from "../utils";
import { REMIND_OPTIONS, defaultRemind, fromInputs, kindEmoji, kindLabel, remindLabel, toDateInput, toTimeInput } from "../utils/calendar";

interface Props { event?: CalEvent; day: number; readOnly?: boolean; onClose(): void }

export function EventDialog({ event, day, readOnly, onClose }: Props) {
  const { save, remove } = useCalendar();
  const [title, setTitle] = useState(event?.title ?? "");
  const [kind, setKind] = useState<EventKind>(event?.kind ?? "plan");
  const [date, setDate] = useState(toDateInput(event?.startsAt ?? day));
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [start, setStart] = useState(event && !event.allDay ? toTimeInput(event.startsAt) : "18:00");
  const [end, setEnd] = useState(event?.endsAt && !event.allDay ? toTimeInput(event.endsAt) : "");
  const [yearly, setYearly] = useState(event?.yearly ?? false);
  const [remind, setRemind] = useState(event?.remindBefore ?? defaultRemind.plan);
  const [notes, setNotes] = useState(event?.notes ?? "");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);

  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);

  const pickKind = (k: EventKind) => {
    setKind(k);
    if (!event) setRemind(defaultRemind[k]);
    if (k === "birthday") { setAllDay(true); setYearly(true); } else setYearly(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    if (!title.trim()) return setErr("Give it a title.");
    const startsAt = fromInputs(date, allDay ? "00:00" : start);
    const endsAt = !allDay && end ? fromInputs(date, end) : undefined;
    if (Number.isNaN(startsAt)) return setErr("Pick a valid date.");
    if (endsAt !== undefined && endsAt < startsAt) return setErr("The end time is before the start time.");
    setBusy(true);
    try { await save({ title, kind, startsAt, endsAt, allDay, yearly: kind === "birthday" && yearly, remindBefore: remind, notes: notes.trim() || undefined }, event?.id); onClose(); }
    catch { setErr("Couldn’t save that. Check your connection and try again."); setBusy(false); }
  };
  const del = async () => {
    if (!event || !confirm(`Delete “${event.title}” for everyone?`)) return;
    setBusy(true); try { await remove(event.id); onClose(); } catch { setErr("Couldn’t delete that."); setBusy(false); }
  };
  const field = "glass-soft h-11 w-full rounded-xl px-3 text-[15px] outline-none disabled:opacity-60";

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4" onClick={onClose}>
      <form role="dialog" aria-modal="true" aria-label={event ? (readOnly ? "Event details" : "Edit event") : "New event"} onSubmit={submit} onClick={(e) => e.stopPropagation()}
        className="glass my-auto w-full max-w-md space-y-4 rounded-[1.5rem] bg-night-900 p-5 shadow-2xl">
        <div className="flex items-center gap-2"><h2 className="flex-1 text-lg font-semibold">{event ? (readOnly ? "Event" : "Edit event") : "New event"}</h2>
          <button type="button" className="btn-icon h-8 w-8" aria-label="Close" onClick={onClose}><X className="h-4 w-4" /></button></div>
        <fieldset disabled={readOnly || busy} className="space-y-4">
          <label className="block text-sm"><span className="mb-1 block text-ink-soft">Title</span>
            <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Movie night" className={field} autoFocus={!event} /></label>
          <div role="radiogroup" aria-label="Type" className="grid grid-cols-3 gap-2">
            {(["plan", "event", "birthday"] as EventKind[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => pickKind(k)}
                className={cx("rounded-xl border px-2 py-2 text-sm", kind === k ? "border-lav-400 bg-lav-500/20" : "border-lav-400/15")}>{kindEmoji[k]} {kindLabel[k]}</button>
            ))}
          </div>
          <label className="block text-sm"><span className="mb-1 block text-ink-soft">Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} required /></label>
          {kind !== "birthday" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--lav-500))]" />All day</label>}
          {!allDay && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm"><span className="mb-1 block text-ink-soft">Starts</span><input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={field} required /></label>
              <label className="block text-sm"><span className="mb-1 block text-ink-soft">Ends (optional)</span><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={field} /></label>
            </div>
          )}
          {kind === "birthday" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--lav-500))]" />Repeats every year</label>}
          <label className="block text-sm"><span className="mb-1 block text-ink-soft">Reminder</span>
            <select value={remind} onChange={(e) => setRemind(Number(e.target.value))} className={field}>{REMIND_OPTIONS.map((m) => <option key={m} value={m}>{remindLabel(m)}</option>)}</select></label>
          <label className="block text-sm"><span className="mb-1 block text-ink-soft">Notes (optional)</span>
            <textarea value={notes} maxLength={500} rows={2} onChange={(e) => setNotes(e.target.value)} className="glass-soft w-full resize-none rounded-xl px-3 py-2 text-[15px] outline-none" /></label>
        </fieldset>
        {err && <p role="alert" className="rounded-lg bg-busy/15 px-3 py-2 text-sm text-busy">{err}</p>}
        <p className="text-xs text-ink-mute">Everyone in Kizuna can see this event{event ? "" : ", and gets the reminder"}.</p>
        {!readOnly && (
          <div className="flex gap-2">
            <button disabled={busy} className="h-11 flex-1 rounded-xl bg-lav-500 font-medium text-white disabled:opacity-60">{busy ? "Saving…" : "Save"}</button>
            {event && <button type="button" disabled={busy} onClick={() => void del()} aria-label="Delete event" className="grid h-11 w-11 place-items-center rounded-xl border border-busy/40 text-busy"><Trash2 className="h-4 w-4" /></button>}
          </div>
        )}
      </form>
    </div>
  );
}
