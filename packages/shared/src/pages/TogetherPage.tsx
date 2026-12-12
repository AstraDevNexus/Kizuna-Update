import { CalendarDays, Hourglass } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "../components/Avatar";
import { useApp } from "../contexts/AppContext";
import { useCalendar } from "../contexts/CalendarContext";
import { isOnline, statusLabel, timeAgo } from "../utils";
import { DAY, fmtClock, fmtDay, kindEmoji, occurrencesBetween } from "../utils/calendar";
import { focusLine } from "./FocusPage";
import { PageFrame } from "./Pages";

export function TogetherPage() {
  const { members, me, isLive, presenceOk, now } = useApp();
  const { events, activity } = useCalendar();
  const nav = useNavigate();
  const online = members.filter((m) => isOnline(m.status)).length;
  const inFocus = members.filter((m) => m.focus).length;
  const upcoming = occurrencesBetween(events, now, now + 30 * DAY).slice(0, 5);
  const nameOf = (id: string) => (id === me.id ? "You" : members.find((m) => m.id === id)?.name ?? "Someone");

  return (
    <PageFrame title="Together">
      <p className="mb-5 text-ink-soft">{online} of {members.length} around right now.</p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-label="Members">
          <h2 className="mb-3 font-medium text-lav-300">Who’s around</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {members.map((m) => (
              <li key={m.id} className="glass flex items-center gap-4 rounded-card p-4">
                <Avatar size={56} spec={m.avatar} status={m.status} />
                <div className="min-w-0">
                  <p className="font-semibold">{m.id === me.id ? `${m.name} (you)` : m.name}</p>
                  <p className="text-sm text-ink-soft">{statusLabel[m.status]}{m.status === "offline" && m.lastSeen ? ` · last seen ${timeAgo(m.lastSeen)}` : ""}</p>
                  {m.focus && <p className="truncate text-sm text-lav-300">{focusLine(m, now)}</p>}
                  {m.customStatus && <p className="truncate text-sm text-ink-soft">{m.customStatus}</p>}
                </div>
              </li>
            ))}
          </ul>
          {isLive && !presenceOk && <p className="mt-3 text-sm text-warn">Live presence isn’t available — check the Realtime Database setup in the README.</p>}
          <button onClick={() => nav("/focus")} className="glass mt-4 flex w-full items-center gap-3 rounded-card p-4 text-left">
            <Hourglass className="h-6 w-6 text-lav-400" aria-hidden /><span className="flex-1"><b className="block font-medium">Focus Room</b><span className="text-sm text-ink-soft">{inFocus ? `${inFocus} in a session` : "Nobody’s in a session — start one"}</span></span>
          </button>
        </section>

        <div className="space-y-6">
          <section aria-label="Upcoming plans">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-medium text-lav-300">Upcoming plans</h2>
              <button className="flex items-center gap-1 text-sm text-lav-300" onClick={() => nav("/calendar")}><CalendarDays className="h-4 w-4" />Calendar</button></div>
            {upcoming.length === 0 ? <p className="text-sm text-ink-mute">Nothing planned yet.</p> : (
              <ul className="space-y-2">{upcoming.map((o) => (
                <li key={o.key}><button onClick={() => nav("/calendar")} className="glass-soft flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-lav-500/10">
                  <span className="text-xl" aria-hidden>{kindEmoji[o.event.kind]}</span>
                  <span className="min-w-0"><span className="block truncate font-medium">{o.event.title}</span><span className="text-xs text-ink-soft">{fmtDay(o.start)}{o.event.allDay ? "" : ` · ${fmtClock(o.start)}`}</span></span></button></li>))}</ul>)}
          </section>
          <section aria-label="Recent activity">
            <h2 className="mb-3 font-medium text-lav-300">Recent activity</h2>
            {activity.length === 0 ? <p className="text-sm text-ink-mute">Nothing yet.</p> : (
              <ul className="space-y-3">{activity.map((a) => (
                <li key={a.id} className="flex items-center gap-3 text-sm"><Avatar size={32} spec={members.find((m) => m.id === a.actorId)?.avatar} />
                  <span className="flex-1"><b className="font-medium">{nameOf(a.actorId)}</b> {a.text}</span><span className="shrink-0 text-xs text-ink-mute">{timeAgo(a.at)}</span></li>))}</ul>)}
          </section>
        </div>
      </div>
    </PageFrame>
  );
}
