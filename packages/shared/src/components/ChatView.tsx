import { useCall } from "../contexts/CallContext";
import { useEffect, useRef, useState } from "react";
import type { Message } from "../types";
import { ArrowLeft, Bell, BellOff, Bookmark, CheckCheck, ChevronDown, Info, Phone, Video, MoreHorizontal, Pin, PinOff, Search, Timer, X } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { Avatar } from "./Avatar";
import { Composer } from "./Composer";
import { InfoPanel } from "./InfoPanel";
import { MessageList } from "./Messages";
import { MenuItem, Popover } from "./Popover";
import { NightScene } from "./Scenery";
import { statusLabel, timerLabel } from "../utils";
import { DisappearingDialog } from "./DisappearingDialog";

interface Props { pickRef?: React.MutableRefObject<(() => void) | null>; chatId: string; onBack?: () => void; infoOpen?: boolean; onToggleInfo?: () => void; scenic?: boolean }

export function ChatView({ pickRef: extRef, chatId, onBack, infoOpen, onToggleInfo, scenic }: Props) {
  const { chats, memberById, markRead, togglePin, setActiveChat, error, clearError, messages, unpin, isMuted, toggleMute, isLive } = useApp();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pinIdx, setPinIdx] = useState(0);
  const [reply, setReply] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const chat = chats.find((c) => c.id === chatId);
  const [menu, setMenu] = useState(false);
  const call = useCall();
  const [timerOpen, setTimerOpen] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [sheet, setSheet] = useState(false);
  const ownRef = useRef<(() => void) | null>(null);
  const pickRef = extRef ?? ownRef;
  useEffect(() => { setActiveChat(chatId); setReply(null); setEditing(null); setSavedOnly(false); setSearchOpen(false); setQuery(""); setPinIdx(0); return () => setActiveChat(null); }, [chatId, setActiveChat]);
  useEffect(() => { if (!sheet) return; const k = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [sheet]);
  useEffect(() => { if (chat) markRead(chat.id); }, [chat?.id, chat?.unread, markRead]);
  const pinnedMsgs = (chat?.pins ?? []).map((id) => messages.find((m) => m.id === id && m.chatId === chat?.id && !m.deleted)).filter((m): m is Message => !!m);
  const jumpTo = (id: string) => {
    const el = document.getElementById(`msg-${id}`); if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" }); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
    setPinIdx((i) => i + 1);
  };
  if (!chat) return <div className="grid h-full place-items-center p-8 text-center text-ink-soft"><p>{chats.length ? "Conversation not found." : "Pick a conversation or create a group to get started."}</p></div>;
  const peer = chat.peerId ? memberById(chat.peerId) : undefined;
  const sub = chat.kind === "group" ? `${chat.memberIds.length} members` : peer ? statusLabel[peer.status] : "";

  return (
    <section className="relative flex h-full min-w-0 flex-col" aria-label={`Conversation: ${chat.title}`}>
      <header className="glass relative z-10 flex items-center gap-3 border-x-0 border-t-0 px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-5">
        {onBack && <button className="btn-icon -ml-1" aria-label="Back" onClick={onBack}><ArrowLeft className="h-5 w-5" /></button>}
        <Avatar size={40} group={chat.kind === "group"} photoUrl={chat.photoUrl} spec={peer?.avatar} status={peer?.status} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold leading-tight">{chat.title}</h1>
          <button onClick={() => (onToggleInfo ? onToggleInfo() : setSheet(true))} className="flex items-center gap-1 text-sm text-ink-soft hover:text-ink" aria-label="Show details">
            {sub}{chat.kind === "group" && <ChevronDown className="h-4 w-4" />}
          </button>
          {!!chat.disappearAfter && <button onClick={() => setTimerOpen(true)} className="mt-0.5 flex items-center gap-1 text-xs text-lav-300" aria-label={`Disappearing messages: ${timerLabel(chat.disappearAfter)}`}><Timer className="h-3 w-3" />Messages disappear after {timerLabel(chat.disappearAfter)}</button>}
        </div>
        {call.enabled && (
          <>
            <button className="btn-icon" aria-label="Start voice call" title="Voice call" disabled={!!call.active || call.busy} onClick={() => void call.startCall(chat.id, "voice")}><Phone className="h-5 w-5" /></button>
            <button className="btn-icon" aria-label="Start video call" title="Video call" disabled={!!call.active || call.busy} onClick={() => void call.startCall(chat.id, "video")}><Video className="h-5 w-5" /></button>
          </>
        )}
        <div className="relative">
          <button className="btn-icon" aria-label="More options" aria-haspopup="menu" onClick={() => setMenu((o) => !o)}><MoreHorizontal className="h-5 w-5" /></button>
          <Popover open={menu} onClose={() => setMenu(false)} className="right-0 top-full mt-2 w-56">
            <MenuItem icon={<Info className="h-4 w-4" />} onClick={() => { setMenu(false); onToggleInfo ? onToggleInfo() : setSheet(true); }}>{infoOpen ? "Hide details" : "Chat details"}</MenuItem>
            <MenuItem icon={<CheckCheck className="h-4 w-4" />} onClick={() => { markRead(chat.id); setMenu(false); }}>Mark as read</MenuItem>
            <MenuItem icon={chat.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />} onClick={() => { togglePin(chat.id); setMenu(false); }}>{chat.pinned ? "Unpin chat" : "Pin chat"}</MenuItem>
            {isLive && <MenuItem icon={isMuted(chat.id) ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />} onClick={() => { void toggleMute(chat.id); setMenu(false); }}>{isMuted(chat.id) ? "Unmute notifications" : "Mute notifications"}</MenuItem>}
            <MenuItem icon={<Timer className="h-4 w-4" />} onClick={() => { setMenu(false); setTimerOpen(true); }}>Disappearing messages</MenuItem>
            <MenuItem icon={<Search className="h-4 w-4" />} onClick={() => { setSearchOpen(true); setMenu(false); }}>Search in chat</MenuItem>
            <MenuItem icon={<Bookmark className="h-4 w-4" />} onClick={() => { setSavedOnly((v) => !v); setMenu(false); }}>{savedOnly ? "Show all messages" : "Saved messages"}</MenuItem>
          </Popover>
        </div>
      </header>
      {searchOpen && (
        <div className="glass relative z-10 flex items-center gap-2 border-x-0 border-t-0 px-4 py-2">
          <Search className="h-4 w-4 shrink-0 text-lav-300" aria-hidden />
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (setSearchOpen(false), setQuery(""))} placeholder="Search in this chat" aria-label="Search in this chat" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-mute" />
          {query.trim() && <span className="shrink-0 text-xs text-ink-soft" aria-live="polite">{messages.filter((m) => m.chatId === chat.id && !m.deleted && (m.text.toLowerCase().includes(query.trim().toLowerCase()) || (m.attachment?.name ?? "").toLowerCase().includes(query.trim().toLowerCase()))).length} found</span>}
          <button className="btn-icon h-8 w-8" aria-label="Close search" onClick={() => { setSearchOpen(false); setQuery(""); }}><X className="h-4 w-4" /></button>
        </div>)}
      {pinnedMsgs.length > 0 && (
        <div className="glass relative z-10 flex items-center gap-2 border-x-0 border-t-0 px-4 py-1.5">
          <button className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm" aria-label="Go to pinned message" onClick={() => jumpTo(pinnedMsgs[pinIdx % pinnedMsgs.length].id)}>
            <Pin className="h-4 w-4 shrink-0 text-lav-300" aria-hidden /><span className="shrink-0 text-xs text-lav-300">Pinned{pinnedMsgs.length > 1 ? ` ${(pinIdx % pinnedMsgs.length) + 1}/${pinnedMsgs.length}` : ""}</span>
            <span className="truncate text-ink-soft">{pinnedMsgs[pinIdx % pinnedMsgs.length].text || (pinnedMsgs[pinIdx % pinnedMsgs.length].attachment ? "Attachment" : "")}</span></button>
          <button className="btn-icon h-8 w-8" aria-label="Unpin" onClick={() => void unpin(pinnedMsgs[pinIdx % pinnedMsgs.length]).catch(() => {})}><PinOff className="h-4 w-4" /></button>
        </div>)}
      {error && <div role="alert" className="relative z-10 flex items-center gap-2 bg-busy/15 px-4 py-2 text-sm text-busy"><span className="flex-1">{error}</span><button onClick={clearError} aria-label="Dismiss" className="underline">Dismiss</button></div>}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {savedOnly && <div className="relative z-10 flex items-center justify-center gap-2 bg-lav-500/15 py-1.5 text-sm text-lav-300"><Bookmark className="h-4 w-4" />Showing saved messages<button className="underline" onClick={() => setSavedOnly(false)}>Show all</button></div>}
        {scenic && <><NightScene className="opacity-60" /><div className="absolute inset-0 bg-night-950/40" /></>}
        <div className="relative flex min-h-0 flex-1 flex-col"><MessageList chat={chat} onReply={(m) => { setEditing(null); setReply(m); }} onEdit={(m) => { setReply(null); setEditing(m); }} savedOnly={savedOnly} query={searchOpen ? query : ""} /></div>
      </div>
      <div className="relative bg-night-950/60 backdrop-blur-md safe-bottom"><Composer chatId={chat.id} pickRef={pickRef} reply={reply} edit={editing} onClear={() => { setReply(null); setEditing(null); }} /></div>
      {timerOpen && <DisappearingDialog chat={chat} onClose={() => setTimerOpen(false)} />}
      {sheet && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSheet(false)}>
          <div role="dialog" aria-modal="true" aria-label="Chat details" className="absolute inset-x-0 bottom-0 max-h-[85%] overflow-hidden rounded-t-3xl bg-night-900" onClick={(e) => e.stopPropagation()}>
            <InfoPanel chat={chat} onShareFile={() => { setSheet(false); pickRef.current?.(); }} onClose={() => setSheet(false)} />
          </div>
        </div>
      )}
    </section>
  );
}
