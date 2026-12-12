import { useEffect, useRef, useState } from "react";
import { Lock, X } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { cancelTimed, readTimedText, watchTimed, type TimedMessage } from "../services/scheduled";
import { fmtWhen } from "./ScheduleMenu";
import { toast } from "./Toast";

/** Scheduled messages for this chat: locked cards until their time, then the text. Mine show the text and can be cancelled. */
export function TimedLane({ chatId }: { chatId: string }) {
  const { isLive, me, memberById } = useApp();
  const [items, setItems] = useState<TimedMessage[]>([]); const [texts, setTexts] = useState<Record<string, string>>({});
  const [tick, setTick] = useState(Date.now()); const tries = useRef(new Set<string>());
  useEffect(() => { setItems([]); setTexts({}); tries.current.clear(); if (!isLive) return; return watchTimed(chatId, setItems, () => {}); }, [isLive, chatId]);
  useEffect(() => { if (!items.length) return; const t = setInterval(() => setTick(Date.now()), 5000); return () => clearInterval(t); }, [items.length]);
  useEffect(() => {
    for (const i of items) {
      const key = i.id; const open = i.senderId === me.id || i.unlockAt <= tick;
      if (!open || texts[key] !== undefined || tries.current.has(key + ":" + Math.floor(tick / 5000))) continue;
      tries.current.add(key + ":" + Math.floor(tick / 5000));
      void readTimedText(chatId, key).then((t) => t !== null && setTexts((p) => ({ ...p, [key]: t }))).catch(() => {});
    }
  }, [items, tick, chatId, me.id, texts]);
  if (!items.length) return null;
  return (
    <div className="space-y-2" aria-label="Scheduled messages">
      {items.map((i) => {
        const mine = i.senderId === me.id; const unlocked = i.unlockAt <= tick; const text = texts[i.id];
        const who = mine ? "You" : memberById(i.senderId)?.name ?? "Someone";
        return (
          <div key={i.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div className="glass-soft max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm">
              <p className="mb-1 flex items-center gap-1.5 text-xs text-lav-300"><Lock className="h-3.5 w-3.5" />{unlocked ? `${who} scheduled this · unlocked ${fmtWhen(i.unlockAt)}` : `${who} · unlocks ${fmtWhen(i.unlockAt)}`}
                {mine && <button aria-label={unlocked ? "Remove scheduled message" : "Cancel scheduled message"} className="btn-icon ml-1 h-6 w-6" onClick={() => void cancelTimed(chatId, i.id).catch(() => toast("Couldn’t cancel it. Try again.", "error"))}><X className="h-3.5 w-3.5" /></button>}</p>
              {text !== undefined && (mine || unlocked) ? <p className="whitespace-pre-wrap break-words">{text}</p> : <p className="text-ink-mute">{unlocked ? "Opening…" : "A message is waiting for you."}</p>}
            </div>
          </div>);
      })}
    </div>
  );
}
