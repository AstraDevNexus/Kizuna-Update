import { useState } from "react";
import { Clock } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useAuth } from "../contexts/AuthContext";
import { MIN_LEAD_MS, scheduleMessage, whenProblem } from "../services/scheduled";
import { toast } from "./Toast";

const local = (t: number) => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60_000); return d.toISOString().slice(0, 16); };
export const fmtWhen = (t: number) => new Date(t).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Lock the typed message until a chosen time. It is stored now; the other person can read it only after that moment. */
export function ScheduleMenu({ chatId, text, onScheduled }: { chatId: string; text: string; onScheduled(): void }) {
  const { isLive } = useApp(); const { user } = useAuth();
  const [when, setWhen] = useState(() => local(Date.now() + 3_600_000));
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  if (!isLive) return <p className="w-64 text-sm text-ink-soft">Scheduling needs a live Kizuna account; it isn’t available in demo mode.</p>;
  const save = async () => {
    const at = new Date(when).getTime(); const p = text.trim() ? whenProblem(at) : "Type a message first.";
    if (p) { setErr(p); return; }
    setBusy(true); setErr("");
    try { await scheduleMessage(user!.uid, chatId, text, at); toast(`Locked until ${fmtWhen(at)}`, "success"); onScheduled(); }
    catch { setErr("Couldn’t schedule that message. Check your connection and try again."); } finally { setBusy(false); }
  };
  return (
    <div className="w-[min(20rem,calc(100vw-2rem))] space-y-3">
      <b className="flex items-center gap-2 text-sm"><Clock className="h-4 w-4" />Schedule message</b>
      <p className="line-clamp-3 rounded-lg bg-black/20 px-2.5 py-2 text-sm text-ink-soft">{text.trim() || "Type your message in the box first."}</p>
      <label className="block text-xs text-ink-soft">Unlocks at<input type="datetime-local" value={when} min={local(Date.now() + MIN_LEAD_MS)} onChange={(e) => setWhen(e.target.value)} className="mt-1 block w-full rounded-lg bg-black/20 px-2.5 py-2 text-sm text-ink outline-none [color-scheme:dark]" /></label>
      {err && <p role="alert" className="text-xs text-busy">{err}</p>}
      <button className="w-full rounded-xl bg-lav-500 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Schedule"}</button>
      <p className="text-xs text-ink-mute">Others see that a message is waiting, but can’t read it until the time arrives. It appears when they have Kizuna open at or after that time, with no notification.</p>
    </div>
  );
}
