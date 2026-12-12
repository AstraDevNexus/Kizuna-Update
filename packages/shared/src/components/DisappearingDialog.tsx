import { useEffect, useState } from "react";
import { Check, Timer, X } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import type { Chat } from "../types";
import { cx, timerLabel } from "../utils";

const OPTIONS = [0, 3600, 86400, 604800, 2592000];

export function DisappearingDialog({ chat, onClose }: { chat: Chat; onClose(): void }) {
  const { setDisappear, canSetTimer } = useApp();
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const allowed = canSetTimer(chat.id); const current = chat.disappearAfter ?? 0;
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);
  const pick = async (sec: number) => {
    if (!allowed || sec === current) return; setBusy(true); setErr("");
    try { await setDisappear(chat.id, sec); } catch { setErr("Couldn’t change the timer. Please try again."); } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Disappearing messages" onClick={(e) => e.stopPropagation()} className="glass w-full max-w-sm rounded-[1.5rem] bg-night-900 p-5 shadow-2xl">
        <div className="mb-1 flex items-center gap-2"><Timer className="h-5 w-5 text-lav-300" /><h2 className="flex-1 text-lg font-semibold">Disappearing messages</h2>
          <button className="btn-icon h-8 w-8" aria-label="Close" onClick={onClose}><X className="h-4 w-4" /></button></div>
        <p className="mb-4 text-sm text-ink-soft">New messages in this chat are deleted for everyone — including from the database — after the time you pick. Messages already sent aren’t affected, and <b className="text-ink">saved messages are never deleted</b>.</p>
        <div role="radiogroup" aria-label="Timer" className="space-y-1.5">
          {OPTIONS.map((sec) => (
            <button key={sec} role="radio" aria-checked={current === sec} disabled={!allowed || busy} onClick={() => void pick(sec)}
              className={cx("flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-[15px] disabled:opacity-60", current === sec ? "border-lav-400 bg-lav-500/20" : "border-lav-400/15 hover:bg-lav-500/10")}>
              {timerLabel(sec)}{current === sec && <Check className="h-4 w-4 text-lav-300" />}
            </button>
          ))}
        </div>
        {!allowed && <p className="mt-3 text-sm text-warn">Only the owner or an admin can change this for the group.</p>}
        {err && <p role="alert" className="mt-3 text-sm text-busy">{err}</p>}
      </div>
    </div>
  );
}
