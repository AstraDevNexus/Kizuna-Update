import { useState } from "react";
import { CalendarPlus, ImagePlus, Paperclip, Settings2, Timer, X } from "lucide-react";
import { GroupSettingsDialog } from "./GroupSettings";
import { useNavigate } from "react-router-dom";
import { useApp } from "../contexts/AppContext";
import type { Chat } from "../types";
import { statusLabel, timeAgo, timerLabel } from "../utils";
import { Avatar } from "./Avatar";

export function InfoPanel({ chat, onShareFile, onClose }: { chat: Chat; onShareFile(): void; onClose?: () => void }) {
  const { memberById, me } = useApp();
  const nav = useNavigate();
  const [groupOpen, setGroupOpen] = useState(false);
  const people = chat.memberIds.map((id) => memberById(id)!).filter(Boolean);
  const color = (s: string) => (s === "away" ? "text-warn" : s === "offline" ? "text-ink-mute" : s === "busy" ? "text-busy" : "text-ok");
  return (
    <aside className="scroll-y flex h-full flex-col p-5" aria-label="Chat information">
      {onClose && <button className="btn-icon -mr-2 -mt-2 self-end" aria-label="Close panel" onClick={onClose}><X className="h-5 w-5" /></button>}
      <div className="flex flex-col items-center text-center">
        <Avatar size={96} group={chat.kind === "group"} photoUrl={chat.photoUrl} spec={chat.peerId ? memberById(chat.peerId)?.avatar : undefined} />
        <h2 className="mt-3 text-xl font-semibold">{chat.title}</h2>
        {chat.description && <p className="mt-1 max-w-[14rem] text-sm text-ink-soft">{chat.description}</p>}
        {!!chat.disappearAfter && <p className="mt-2 flex items-center gap-1 text-xs text-lav-300"><Timer className="h-3 w-3" />Disappear after {timerLabel(chat.disappearAfter)}</p>}
      </div>
      {chat.kind === "group" && <button onClick={() => setGroupOpen(true)} className="mx-auto mt-3 flex items-center gap-2 rounded-xl border border-lav-400/30 px-3 py-1.5 text-sm hover:bg-lav-500/10"><Settings2 className="h-4 w-4" />Group settings</button>}
      {groupOpen && <GroupSettingsDialog chat={chat} onClose={() => setGroupOpen(false)} />}
      <hr className="my-5 border-lav-400/15" />
      <h3 className="mb-3 text-base font-medium text-lav-300">Members ({people.length})</h3>
      <ul className="space-y-3">
        {people.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <Avatar size={44} spec={p.avatar} status={p.status} />
            <div><p className="font-medium leading-tight">{p.id === me.id ? "You" : p.name}{chat.kind === "group" && (() => { const r = chat.legacyAll || !chat.ownerId ? p.role : p.id === chat.ownerId ? "owner" : "member"; return r && r !== "member" ? <span className="ml-2 rounded-full bg-lav-500/25 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-lav-200">{r}</span> : null; })()}</p><p className={`text-sm ${color(p.status)}`}>{statusLabel[p.status]}{p.status === "offline" && p.lastSeen ? ` · ${timeAgo(p.lastSeen)}` : ""}</p>{p.customStatus && <p className="text-xs text-ink-soft">{p.customStatus}</p>}</div>
          </li>
        ))}
      </ul>
      <h3 className="mb-2 mt-6 text-base font-medium text-lav-300">Quick Actions</h3>
      <div className="space-y-1.5">
        {[{ i: Paperclip, l: "Share File", f: onShareFile }, { i: CalendarPlus, l: "Create Event", f: () => nav("/calendar") }, { i: ImagePlus, l: "Add Memory", f: () => nav("/memories") }].map(({ i: Icon, l, f }) => (
          <button key={l} onClick={f} className="flex w-full items-center gap-3 rounded-xl bg-night-800/60 px-3 py-2.5 text-left text-sm hover:bg-lav-500/15"><Icon className="h-4 w-4 text-lav-300" />{l}</button>
        ))}
      </div>
    </aside>
  );
}
