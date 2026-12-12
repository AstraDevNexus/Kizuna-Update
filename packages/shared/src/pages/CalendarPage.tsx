import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { EventDialog } from "../components/EventDialog";
import { useApp } from "../contexts/AppContext";
import { useCalendar } from "../contexts/CalendarContext";
import type { CalEvent } from "../types";
import { cx } from "../utils";
import { DAY, fmtClock, fmtDay, kindDot, kindEmoji, monthGrid, occurrencesBetween, occurrencesOnDay, startOfDay, type Occurrence } from "../utils/calendar";
import { PageFrame } from "./Pages";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Row({ o, onOpen }: { o: Occurrence; onOpen(e: CalEvent): void }) {
  const { memberById } = useApp();
  return (
    <li><button onClick={() => onOpen(o.event)} className="glass-soft flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-lav-500/10">
      <span className="text-xl" aria-hidden>{kindEmoji[o.event.kind]}</span>
      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{o.event.title}</span>
        <span className="block text-xs text-ink-soft">{fmtDay(o.start)} · {o.event.allDay ? "All day" : `${fmtClock(o.start)}${o.end ? ` – ${fmtClock(o.end)}` : ""}`} · {memberById(o.event.createdBy)?.name ?? "Someone"}</span></span>
    </button></li>
  );
}

export function CalendarPage() {
  const { events, canEdit } = useCalendar();
  const { now } = useApp();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selected, setSelected] = useState(() => startOfDay(Date.now()));
  const [dialog, setDialog] = useState<null | { event?: CalEvent }>(null);

  const grid = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const monthOcc = useMemo(() => occurrencesBetween(events, grid[0], grid[41] + DAY), [events, grid]);
  const forDay = (t: number) => monthOcc.filter((o) => o.start < t + DAY && (o.end ?? o.start) >= t);
  const dayList = useMemo(() => occurrencesOnDay(events, selected), [events, selected]);
  const upcoming = useMemo(() => occurrencesBetween(events, now, now + 60 * DAY).slice(0, 6), [events, now]);
  const today = startOfDay(now);
  const move = (n: number) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1));

  return (
    <PageFrame title="Calendar" actions={
      <button onClick={() => setDialog({})} className="flex h-11 items-center gap-2 rounded-xl bg-lav-500 px-4 text-sm font-medium text-white"><Plus className="h-4 w-4" />Add</button>}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-label="Month">
          <div className="mb-3 flex items-center gap-2">
            <button className="btn-icon" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft className="h-5 w-5" /></button>
            <h2 className="flex-1 text-center text-lg font-semibold" aria-live="polite">{cursor.toLocaleDateString([], { month: "long", year: "numeric" })}</h2>
            <button className="btn-icon" aria-label="Next month" onClick={() => move(1)}><ChevronRight className="h-5 w-5" /></button>
            <button className="rounded-full border border-lav-400/30 px-3 py-1.5 text-sm" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); setSelected(today); }}>Today</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-mute">{WEEK.map((d) => <span key={d} className="py-1">{d}</span>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {grid.map((t) => {
              const occ = forDay(t); const inMonth = new Date(t).getMonth() === cursor.getMonth();
              return (
                <button key={t} onClick={() => setSelected(t)} aria-label={`${new Date(t).toLocaleDateString([], { day: "numeric", month: "long" })}${occ.length ? `, ${occ.length} event${occ.length > 1 ? "s" : ""}` : ""}`} aria-pressed={t === selected}
                  className={cx("flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border text-sm transition-colors",
                    t === selected ? "border-lav-400 bg-lav-500/25" : "border-transparent hover:bg-lav-500/10", !inMonth && "opacity-40", t === today && "ring-1 ring-lav-300")}>
                  <span className={cx(t === today && "font-semibold text-lav-300")}>{new Date(t).getDate()}</span>
                  <span className="flex h-1.5 gap-0.5">{occ.slice(0, 3).map((o) => <span key={o.key} className={cx("h-1.5 w-1.5 rounded-full", kindDot[o.event.kind])} />)}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 flex gap-3 text-xs text-ink-mute"><span>🌸 Plan</span><span>📅 Event</span><span>🎂 Birthday</span></p>
        </section>

        <div className="space-y-6">
          <section aria-label="Selected day">
            <div className="mb-2 flex items-center justify-between"><h2 className="font-medium text-lav-300">{fmtDay(selected)}</h2>
              <button className="text-sm text-lav-300 underline-offset-2 hover:underline" onClick={() => setDialog({})}>+ Add here</button></div>
            {dayList.length === 0 ? <p className="text-sm text-ink-mute">Nothing planned.</p> : <ul className="space-y-2">{dayList.map((o) => <Row key={o.key} o={o} onOpen={(e) => setDialog({ event: e })} />)}</ul>}
          </section>
          <section aria-label="Coming up">
            <h2 className="mb-2 font-medium text-lav-300">Coming up</h2>
            {upcoming.length === 0 ? <p className="text-sm text-ink-mute">No upcoming plans in the next two months.</p> : <ul className="space-y-2">{upcoming.map((o) => <Row key={o.key} o={o} onOpen={(e) => setDialog({ event: e })} />)}</ul>}
          </section>
        </div>
      </div>
      {dialog && <EventDialog key={dialog.event?.id ?? "new"} event={dialog.event} day={selected} readOnly={dialog.event ? !canEdit(dialog.event) : false} onClose={() => setDialog(null)} />}
    </PageFrame>
  );
}
