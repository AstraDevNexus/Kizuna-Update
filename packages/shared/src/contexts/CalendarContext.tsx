import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Activity, CalEvent } from "../types";
import { useApp } from "./AppContext";
import { deleteEvent, saveEvent, watchActivity, watchEvents, type EventInput } from "../services/events";
import { getPlatform } from "../services/platform";
import { DAY, reminderBody, reminderTimes } from "../utils/calendar";

export interface DueReminder { key: string; text: string }
interface CalendarState {
  events: CalEvent[]; activity: Activity[];
  save(input: EventInput, id?: string): Promise<void>;
  remove(id: string): Promise<void>;
  canEdit(e: CalEvent): boolean;
  due: DueReminder[]; dismissDue(key: string): void;
}
const Ctx = createContext<CalendarState | null>(null);
export const useCalendar = () => { const c = useContext(Ctx); if (!c) throw new Error("CalendarProvider missing"); return c; };

const at = (days: number, h: number, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.getTime(); };
const demoEvents = (): CalEvent[] => [
  { id: "d1", title: "Group study", kind: "event", startsAt: at(1, 17), endsAt: at(1, 19), allDay: false, yearly: false, remindBefore: 30, createdBy: "maya" },
  { id: "d2", title: "Movie night", kind: "plan", notes: "Bring snacks 🍿", startsAt: at(3, 20), allDay: false, yearly: false, remindBefore: 60, createdBy: "rohan" },
  { id: "d3", title: "Zen’s birthday", kind: "birthday", startsAt: at(12, 0), allDay: true, yearly: true, remindBefore: 1440, createdBy: "zen" },
];
const demoActivity = (): Activity[] => [
  { id: "a1", type: "event", actorId: "rohan", text: "added “Movie night”", at: Date.now() - 2 * 3600_000 },
  { id: "a2", type: "event", actorId: "maya", text: "added “Group study”", at: Date.now() - 26 * 3600_000 },
];

export function CalendarProvider({ children }: { children: ReactNode }) {
  const { isLive, me, now, notifyPreview } = useApp();
  const [events, setEvents] = useState<CalEvent[]>(() => (isLive ? [] : demoEvents()));
  const [activity, setActivity] = useState<Activity[]>(() => (isLive ? [] : demoActivity()));
  const [due, setDue] = useState<DueReminder[]>([]);
  const fired = useRef<Set<string>>(new Set(JSON.parse(localStorage.getItem("kizuna.fired") ?? "[]")));

  useEffect(() => {
    if (!isLive) return;
    const a = watchEvents(setEvents, () => {}); const b = watchActivity(setActivity, () => {});
    return () => { a(); b(); };
  }, [isLive]);

  const save = useCallback<CalendarState["save"]>(async (input, id) => {
    if (isLive) return saveEvent(me.id, input, id);
    if (id) setEvents((es) => es.map((e) => (e.id === id ? { ...e, ...input } : e)));
    else {
      const nid = crypto.randomUUID();
      setEvents((es) => [...es, { ...input, id: nid, createdBy: me.id }].sort((x, y) => x.startsAt - y.startsAt));
      setActivity((as) => [{ id: nid, type: "event", actorId: me.id, text: `added “${input.title.trim()}”`, at: Date.now() }, ...as].slice(0, 10));
    }
  }, [isLive, me.id]);
  const remove = useCallback<CalendarState["remove"]>(async (id) => { if (isLive) return deleteEvent(id); setEvents((es) => es.filter((e) => e.id !== id)); }, [isLive]);
  const canEdit = useCallback((e: CalEvent) => !isLive || e.createdBy === me.id || me.role === "owner" || me.role === "admin", [isLive, me.id, me.role]);

  const text = (title: string, remind: number) => (notifyPreview === "hidden" ? "You have an upcoming plan" : reminderBody(title, remind));

  // 1) Phones: hand the next two weeks of reminders to the OS alarm service so they fire even if Kizuna is closed.
  const upcoming = useMemo(() => reminderTimes(events, now, now + 14 * DAY), [events, now]);
  const sig = upcoming.map((r) => `${r.id}:${r.at}`).join(",") + notifyPreview;
  const upcomingRef = useRef(upcoming); upcomingRef.current = upcoming;
  useEffect(() => {
    getPlatform().scheduleReminders?.("calendar", upcomingRef.current.map((r) => ({ id: r.id, title: "Kizuna", body: text(r.event.title, r.event.remindBefore), at: r.at })));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  // 2) While the app is open: show a banner (and a native notification on desktop) when a reminder time passes.
  useEffect(() => {
    const fresh = reminderTimes(events, now - 10 * 60_000, now).filter((r) => !fired.current.has(r.key));
    if (!fresh.length) return;
    const p = getPlatform();
    for (const r of fresh) {
      fired.current.add(r.key);
      // The in-app banner is already inside Kizuna, so it names the event; OS notifications follow the privacy setting.
      setDue((d) => [...d, { key: r.key, text: reminderBody(r.event.title, r.event.remindBefore) }]);
      if (p.notify && !p.scheduleReminders && document.hidden) p.notify("Kizuna", text(r.event.title, r.event.remindBefore), { path: "/calendar" });
    }
    try { localStorage.setItem("kizuna.fired", JSON.stringify([...fired.current].slice(-200))); } catch { /* ignore */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, now]);

  const value = useMemo(() => ({ events, activity, save, remove, canEdit, due, dismissDue: (k: string) => setDue((d) => d.filter((x) => x.key !== k)) }), [events, activity, save, remove, canEdit, due]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
