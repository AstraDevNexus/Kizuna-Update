import { useMemo, useState } from "react";
import { Pencil, Pin, Search, Users } from "lucide-react";
import { CreateGroupDialog } from "./CreateGroup";
import { GroupsEmpty } from "./GroupsEmpty";
import { useApp } from "../contexts/AppContext";
import type { Chat } from "../types";
import { cx, fmtTime, isOnline } from "../utils";
import { Avatar } from "./Avatar";
import { MenuItem, Popover } from "./Popover";

export function useChatRows(query: string) {
  const { chats, messages, me, memberById, now } = useApp();
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats
      .map((chat) => {
        const msgs = messages.filter((m) => m.chatId === chat.id);
        const l = msgs[msgs.length - 1];
        // Prefer the server-side summary (live mode only loads the open chat's messages); fall back to loaded messages (demo).
        const last = chat.lastMessage ?? (l ? { text: l.deleted ? "Message deleted" : l.text || (l.attachment ? "📎 Attachment" : ""), senderId: l.senderId, at: l.at } : undefined);
        return { chat, last, msgs };
      })
      .filter(({ chat, msgs }) => !q || chat.title.toLowerCase().includes(q) || msgs.some((m) => m.text.toLowerCase().includes(q)))
      .sort((a, b) => Number(!!b.chat.pinned) - Number(!!a.chat.pinned) || (b.last?.at ?? 0) - (a.last?.at ?? 0))
      .map((r) => ({ ...r, lastLabel: r.last && "expiresAt" in r.last && r.last.expiresAt && r.last.expiresAt <= now ? "" : r.last ? (r.last.senderId !== me.id && r.chat.kind === "group" ? `${memberById(r.last.senderId)?.name ?? "Someone"}: ` : "") + r.last.text : "No messages yet" }));
  }, [chats, messages, query, me.id, memberById, now]);
}

export function ChatRow({ chat, lastLabel, at, active, onOpen }: { chat: Chat; lastLabel: string; at?: number; active?: boolean; onOpen(): void }) {
  const { memberById, me } = useApp();
  const peer = chat.peerId ? memberById(chat.peerId) : undefined;
  const online = peer ? peer.status !== "offline" : chat.memberIds.some((id) => id !== me.id && memberById(id) && isOnline(memberById(id)!.status));
  return (
    <button onClick={onOpen} aria-current={active ? "true" : undefined}
      className={cx("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors",
        active ? "bg-lav-500/25" : "hover:bg-lav-500/10 active:bg-lav-500/15")}>
      <Avatar size={48} spec={peer?.avatar} group={chat.kind === "group"} photoUrl={chat.photoUrl} status={peer ? peer.status : online ? "available" : undefined} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className={cx("truncate", chat.unread > 0 ? "font-semibold" : "font-medium")}>{chat.title}</span>
          {chat.kind === "group" && <Users className="h-4 w-4 shrink-0 text-lav-300" aria-label="Group" />}
          {chat.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-lav-300" aria-label="Pinned" />}
        </span>
        <span className={cx("chat-text block truncate text-sm", chat.unread > 0 ? "text-ink" : "text-ink-soft")}>{lastLabel}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5 self-stretch">
        <span className="text-xs text-ink-mute">{at ? fmtTime(at) : ""}</span>
        {chat.unread > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-lav-500 px-1.5 text-xs font-semibold text-white" aria-label={`${chat.unread} unread`}>{chat.unread}</span>}
      </span>
    </button>
  );
}

export function ChatList({ activeId, onOpen, showSearch = true, padBottom }: { activeId?: string; onOpen(id: string): void; showSearch?: boolean; padBottom?: boolean }) {
  const [q, setQ] = useState("");
  const allRows = useChatRows(q); const [kind, setKind] = useState<"all" | "direct" | "group">("all");
  const rows = kind === "all" ? allRows : allRows.filter((r) => r.chat.kind === kind);
  const { chats } = useApp();
  const [creating, setCreating] = useState(false);
  const noGroups = !q && !chats.some((c) => c.kind === "group");
  return (
    <div className="flex h-full flex-col">
      {showSearch && (
        <div className="flex items-center gap-2 p-3">
          <label className="glass-soft flex h-11 flex-1 items-center gap-2 rounded-xl px-3 focus-within:border-lav-400/50">
            <Search className="h-4 w-4 text-lav-300" aria-hidden />
            <input id="kizuna-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in Kizuna…" aria-label="Search chats and messages"
              className="w-full bg-transparent text-sm outline-none placeholder:text-ink-mute" />
          </label>
          <NewChatButton onOpen={onOpen} />
        </div>
      )}
      <div role="tablist" aria-label="Filter conversations" className="flex gap-1.5 px-3 pb-2">
        {([["all", "All"], ["direct", "Direct"], ["group", "Groups"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
            className={cx("rounded-full border px-3.5 py-1 text-sm transition-colors", kind === k ? "border-lav-300/30 bg-lav-500/25 text-ink" : "border-transparent text-ink-soft hover:bg-lav-500/10")}>{l}</button>))}
      </div>
      <div className={cx("scroll-y min-h-0 flex-1 px-2", padBottom ? "pb-28" : "pb-3")}>
        {rows.length === 0 && (!noGroups || kind === "direct") && <p className="p-6 text-center text-sm text-ink-mute">{q ? `No conversations match “${q}”.` : "No conversations yet."}</p>}
        {rows.map(({ chat, last, lastLabel }) => <ChatRow key={chat.id} chat={chat} at={last?.at} lastLabel={lastLabel} active={chat.id === activeId} onOpen={() => onOpen(chat.id)} />)}
        {noGroups && kind !== "direct" && <GroupsEmpty compact onCreate={() => setCreating(true)} />}
      </div>
      {creating && <CreateGroupDialog onClose={() => setCreating(false)} onCreated={onOpen} />}
    </div>
  );
}

export function NewChatButton({ onOpen, fab }: { onOpen(id: string): void; fab?: boolean }) {
  const { members, me, openDirect } = useApp();
  const [open, setOpen] = useState(false); const [creating, setCreating] = useState(false);
  return (
    <div className="relative">
      {creating && <CreateGroupDialog onClose={() => setCreating(false)} onCreated={onOpen} />}
      <button onClick={() => setOpen((o) => !o)} aria-label="New message or group" aria-haspopup="menu"
        className={fab ? "grid h-16 w-16 place-items-center rounded-full bg-lav-500 text-white shadow-lg shadow-black/40" : "btn-icon"}>
        <Pencil className={fab ? "h-7 w-7" : "h-5 w-5"} />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className={fab ? "bottom-full right-0 mb-3 w-56" : "right-0 top-full mt-2 w-56"}>
        <MenuItem icon={<Users className="h-5 w-5 text-lav-300" />} onClick={() => { setOpen(false); setCreating(true); }}>New group</MenuItem>
        <p className="px-3 py-1.5 text-xs uppercase tracking-wide text-ink-mute">Message…</p>
        {members.filter((m) => m.id !== me.id).map((m) => (
          <MenuItem key={m.id} onClick={() => { setOpen(false); onOpen(openDirect(m.id)); }} icon={<Avatar size={24} spec={m.avatar} />}>{m.name}</MenuItem>
        ))}
      </Popover>
    </div>
  );
}
