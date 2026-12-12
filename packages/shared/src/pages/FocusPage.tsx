import { useState } from "react";
import { Ghost } from "lucide-react";
import { Avatar } from "../components/Avatar";
import { useApp } from "../contexts/AppContext";
import type { FocusMode, Member } from "../types";
import { cx, durationLabel, focusMeta, leftLabel } from "../utils";
import { PageFrame } from "./Pages";

const MODES = Object.keys(focusMeta) as FocusMode[];
const TIMERS = [{ m: 0, l: "No timer" }, { m: 25, l: "25 min" }, { m: 50, l: "50 min" }, { m: 90, l: "90 min" }];

export const focusLine = (m: Member, now: number) => {
  const f = m.focus; if (!f) return "";
  return `${focusMeta[f.mode].emoji} ${focusMeta[f.mode].label}${f.label ? ` · ${f.label}` : ""} · ${f.until ? `${leftLabel(f.until, now)} left` : `${durationLabel(now - f.startedAt)}`}`;
};

export function FocusPage() {
  const { members, me, focus, startFocus, endFocus, now, ghost, isLive, presenceOk } = useApp();
  const [label, setLabel] = useState(""); const [minutes, setMinutes] = useState(0);
  const inRoom = members.filter((m) => m.focus);
  const others = members.filter((m) => !m.focus);
  return (
    <PageFrame title="Focus Room">
      <p className="mb-5 max-w-xl text-ink-soft">Let everyone know what you’re up to. Starting a session also updates your status, and ending it sets you back to Available.</p>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="glass rounded-card p-5" aria-label="My focus">
          <h2 className="mb-3 font-medium text-lav-300">{focus ? "You’re in a session" : "Start a session"}</h2>
          {focus && (
            <div className="mb-4 flex items-center gap-3 rounded-xl bg-lav-500/15 p-3">
              <span className="text-2xl" aria-hidden>{focusMeta[focus.mode].emoji}</span>
              <div className="min-w-0 flex-1"><p className="font-medium">{focusMeta[focus.mode].label}{focus.label ? ` · ${focus.label}` : ""}</p>
                <p className="text-sm text-ink-soft" aria-live="polite">{focus.until ? `${leftLabel(focus.until, now)} left` : `${durationLabel(now - focus.startedAt)} so far`}</p></div>
              <button onClick={endFocus} className="rounded-xl border border-lav-400/40 px-3 py-2 text-sm">End</button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Focus mode">
            {MODES.map((m) => (
              <button key={m} onClick={() => startFocus(m, { label, minutes: minutes || undefined })} aria-pressed={focus?.mode === m}
                className={cx("flex items-center gap-2 rounded-xl border px-3 py-3 text-left", focus?.mode === m ? "border-lav-400 bg-lav-500/25" : "border-lav-400/15 hover:bg-lav-500/10")}>
                <span className="text-xl" aria-hidden>{focusMeta[m].emoji}</span>{focusMeta[m].label}
              </button>
            ))}
          </div>
          <label className="mt-4 block text-sm"><span className="mb-1 block text-ink-soft">What are you working on? (optional)</span>
            <input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Physics revision" className="glass-soft h-11 w-full rounded-xl px-3 outline-none" /></label>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Timer">
            {TIMERS.map((t) => <button key={t.m} role="radio" aria-checked={minutes === t.m} onClick={() => setMinutes(t.m)}
              className={cx("rounded-full border px-3 py-1.5 text-sm", minutes === t.m ? "border-lav-400 bg-lav-500/25" : "border-lav-400/20")}>{t.l}</button>)}
          </div>
          <p className="mt-2 text-xs text-ink-mute">Pick a mode to start. Label and timer apply to the mode you tap.</p>
          {ghost && <p className="mt-3 flex items-center gap-2 text-sm text-warn"><Ghost className="h-4 w-4" />Ghost Mode is on, so others can’t see your session.</p>}
          {isLive && !presenceOk && <p className="mt-3 text-sm text-warn">Live presence isn’t connected, so others can’t see your session yet (see the README).</p>}
        </section>

        <section aria-label="In the room">
          <h2 className="mb-3 font-medium text-lav-300">In the room ({inRoom.length})</h2>
          {inRoom.length === 0 ? <p className="text-sm text-ink-mute">Nobody’s in a session right now.</p> : (
            <ul className="mb-5 space-y-2">{inRoom.map((m) => (
              <li key={m.id} className="glass flex items-center gap-3 rounded-card p-3"><Avatar size={44} spec={m.avatar} status={m.status} />
                <div className="min-w-0"><p className="font-medium">{m.id === me.id ? "You" : m.name}</p><p className="truncate text-sm text-ink-soft">{focusLine(m, now)}</p></div></li>))}</ul>)}
          {others.length > 0 && <p className="text-sm text-ink-mute">Not in a session: {others.map((m) => (m.id === me.id ? "You" : m.name)).join(", ")}</p>}
        </section>
      </div>
    </PageFrame>
  );
}
