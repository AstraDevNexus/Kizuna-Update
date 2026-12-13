import { useEffect, useState } from "react";
import { useApp } from "../contexts/AppContext";
import { watchTyping } from "../services/typing";

/** Shows "Maya is typing…" at the bottom of the open chat. */
export function TypingIndicator({ chatId }: { chatId: string }) {
  const { isLive, me, memberById } = useApp();
  const [who, setWho] = useState<string[]>([]);
  useEffect(() => { setWho([]); if (!isLive) return; return watchTyping(chatId, me.id, setWho); }, [isLive, chatId, me.id]);
  if (!who.length) return null;
  const names = who.map((id) => memberById(id)?.name ?? "Someone");
  const text = names.length === 1 ? `${names[0]} is typing` : names.length === 2 ? `${names[0]} and ${names[1]} are typing` : "Several people are typing";
  return (
    <div className="flex items-center gap-2 px-1 text-xs text-ink-soft" role="status" aria-live="polite">
      <span className="flex gap-0.5" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-lav-300" style={{ animationDelay: `${i * 150}ms` }} />)}</span>
      {text}…
    </div>
  );
}
