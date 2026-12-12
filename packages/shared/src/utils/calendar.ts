import type { CalEvent, EventKind } from "../types";

export const DAY = 86_400_000;
export interface Occurrence { event: CalEvent; start: number; end?: number; key: string }
export interface ReminderTime { id: number; key: string; event: CalEvent; start: number; at: number }

export const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Every occurrence of every event that overlaps [from, to). Birthdays repeat yearly (Feb 29 → Feb 28 in other years). */
export function occurrencesBetween(events: CalEvent[], from: number, to: number): Occurrence[] {
  const out: Occurrence[] = [];
  for (const ev of events) {
    const span = ev.endsAt ? ev.endsAt - ev.startsAt : 0;
    if (!ev.yearly) {
      if (ev.startsAt < to && ev.startsAt + span >= from) out.push({ event: ev, start: ev.startsAt, end: ev.endsAt, key: `${ev.id}:${ev.startsAt}` });
      continue;
    }
    const base = new Date(ev.startsAt);
    for (let y = new Date(from).getFullYear() - 1; y <= new Date(to).getFullYear() + 1; y++) {
      if (y < base.getFullYear()) continue;
      const day = base.getMonth() === 1 && base.getDate() === 29 && !isLeap(y) ? 28 : base.getDate();
      const start = new Date(y, base.getMonth(), day, base.getHours(), base.getMinutes()).getTime();
      if (start < to && start + span >= from) out.push({ event: ev, start, end: ev.endsAt ? start + span : undefined, key: `${ev.id}:${start}` });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
export const occurrencesOnDay = (events: CalEvent[], day: number) => { const s = startOfDay(day); return occurrencesBetween(events, s, s + DAY); };

/** 42 cells (6 weeks, Monday first) covering the month. */
export function monthGrid(year: number, month: number): number[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - offset + i).getTime());
}

export const hash32 = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return Math.abs(h) % 2_000_000_000 + 1; };

/** Reminders whose fire time falls inside [from, to]. */
export function reminderTimes(events: CalEvent[], from: number, to: number): ReminderTime[] {
  const out: ReminderTime[] = [];
  for (const o of occurrencesBetween(events.filter((e) => e.remindBefore > 0), from, to + DAY + 1)) {
    const at = o.start - o.event.remindBefore * 60_000;
    if (at >= from && at <= to) out.push({ id: hash32(o.key), key: o.key, event: o.event, start: o.start, at });
  }
  return out.sort((a, b) => a.at - b.at);
}

export const kindLabel: Record<EventKind, string> = { event: "Event", plan: "Plan", birthday: "Birthday" };
export const kindEmoji: Record<EventKind, string> = { event: "📅", plan: "🌸", birthday: "🎂" };
export const kindDot: Record<EventKind, string> = { event: "bg-lav-400", plan: "bg-ok", birthday: "bg-pink-400" };
export const REMIND_OPTIONS = [0, 5, 15, 30, 60, 1440];
export const remindLabel = (m: number) => (m === 0 ? "No reminder" : m === 60 ? "1 hour before" : m === 1440 ? "1 day before" : `${m} minutes before`);
export const defaultRemind: Record<EventKind, number> = { event: 30, plan: 60, birthday: 1440 };
export const reminderBody = (title: string, remindBefore: number) =>
  remindBefore >= 1440 ? `${title} — tomorrow` : remindBefore >= 60 ? `${title} — in ${remindBefore / 60} hour` : `${title} — in ${remindBefore} min`;

export const toDateInput = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const toTimeInput = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
export const fromInputs = (date: string, time: string) => new Date(`${date}T${time || "00:00"}`).getTime();
export const fmtDay = (t: number) => new Date(t).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
export const fmtClock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
