import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Bookmark, BookmarkCheck, Check, CheckCheck, CircleAlert, Clock, CornerUpLeft, Heart, Lock, Pencil, Pin, PinOff, Timer, Trash2 } from "lucide-react";
import { useShared } from "../contexts/SharedContext";
import { useApp } from "../contexts/AppContext";
import type { Chat, Message } from "../types";
import { cx, fmtTime, leftLabel } from "../utils";
import { Avatar } from "./Avatar";
import { ToriiArt } from "./Scenery";

const QUICK = ["❤️", "😂", "👍", "🌸", "✨"];

/** Wraps case-insensitive matches of the search query in <mark>. */
function Highlight({ text, q }: { text: string; q?: string }) {
  const needle = q?.trim(); if (!needle) return <>{text}</>;
  const parts = text.split(new RegExp(`(${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return <>{parts.map((p, i) => (p.toLowerCase() === needle.toLowerCase() ? <mark key={i} className="rounded bg-warn/70 px-0.5 text-black">{p}</mark> : <span key={i}>{p}</span>))}</>;
}

import { TimedLane } from "./TimedLane";
import { TypingIndicator } from "./TypingIndicator";
import { openAttachment } from "./AttachmentViewer";
import { fileKind, prettySize } from "../services/files";
import { EncryptedImage } from "./EncryptedImage";

function AttachmentView({ m }: { m: Message }) {
  const a = m.attachment!;
  if (a.kind === "art") return <div className="aspect-[16/9] w-full overflow-hidden rounded-xl"><ToriiArt /></div>;
  if (a.kind === "image" && a.url) return (
    <button type="button" onClick={() => openAttachment(a)} aria-label={`Open image ${a.name}`} className="block w-full text-left">
      {a.key ? <EncryptedImage a={a} className="max-h-72 w-full rounded-xl object-cover" /> : <img src={a.url} alt={a.name} loading="lazy" className="max-h-72 w-full rounded-xl object-cover" />}
    </button>
  );
  const k = fileKind(a.name, a.mime, a.kind);
  return (
    <button type="button" onClick={() => openAttachment(a)} aria-label={`Open ${a.name}`} className="flex w-full items-center gap-2 rounded-xl bg-black/20 px-3 py-2 text-left text-sm hover:bg-black/30">
      <span aria-hidden>{k === "pdf" ? "📄" : k === "zip" ? "🗜️" : "📎"}</span> <span className="truncate">{a.name}</span>{a.size ? <span className="shrink-0 text-ink-mute">· {prettySize(a.size)}</span> : null}
    </button>
  );
}

/**
 * Sent → Delivered → Read, from real data: "delivered" is each person's own receipt time (written by a device that received the chat);
 * "read" comes from their unread counter. In a direct chat the last N of my messages are unread when the other person's counter is N.
 * In a group a message counts as Read only once everyone else is fully caught up.
 */
export function deliveryState(m: Message, chat: Chat, me: string, after: number): "sent" | "delivered" | "read" {
  const others = chat.memberIds.filter((u) => u !== me); if (!others.length || !chat.unreadBy) return "sent";
  const read = chat.kind === "direct" ? others.every((u) => after >= (chat.unreadBy?.[u] ?? 0)) : others.every((u) => (chat.unreadBy?.[u] ?? 0) === 0);
  if (read) return "read";
  return others.every((u) => (chat.deliveredAt?.[u] ?? 0) >= m.at) ? "delivered" : "sent";
}

function Bubble({ m, chat, mine, after, showHeader, onReply, onEdit, query }: { m: Message; chat: Chat; mine: boolean; after: number; showHeader: boolean; onReply(m: Message): void; onEdit(m: Message): void; query?: string }) {
  const { memberById, react, remove, me, keep, unkeep, now, retrySend, discardFailed } = useApp();
  const { saveMessage } = useShared();
  const { pin, unpin } = useApp();
  const pinned = !!chat.pins?.includes(m.id);
  const [note, setNote] = useState("");
  const [fresh] = useState(() => Date.now() - m.at < 4000); // only messages that just arrived animate in, not the whole history
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const sender = memberById(m.senderId);
  const hasMedia = !!m.attachment && !m.deleted;
  const myEmoji = Object.entries(m.reactions ?? {}).find(([, who]) => who.includes(me.id))?.[0];
  const run = (p: Promise<void>) => p.catch((e) => setErr(e instanceof Error && !("code" in e) ? e.message : "That didn’t go through. Try again."));
  const toMemories = () => {
    const warn = chat.kind === "direct" ? "Memories are visible to EVERYONE in Kizuna — including people who aren’t in this private chat. Save this message?" : "Memories are visible to everyone in Kizuna. Save this message?";
    if (!confirm(warn)) return;
    setErr(""); void run(saveMessage(m, chat).then(() => { setNote("Saved to Memories"); setTimeout(() => setNote(""), 2500); }));
  };
  return (
    <div id={`msg-${m.id}`} className={cx("flex items-end gap-2 md:gap-3 rounded-2xl", fresh && "msg-in", mine && "flex-row-reverse")}>
      {!mine && chat.kind === "group" && (showHeader ? <Avatar size={40} spec={sender?.avatar} /> : <span className="w-10 shrink-0" />)}
      <div className={cx("flex max-w-[88%] flex-col md:max-w-[72%]", mine ? "items-end" : "items-start", hasMedia && "w-[min(26rem,88%)]")}>
        {!mine && chat.kind === "group" && showHeader && <span className="mb-0.5 ml-1 text-sm font-medium text-lav-300">{sender?.name ?? "Former member"}</span>}
        <button onClick={() => !m.deleted && !m.failed && setOpen((o) => !o)} aria-label="Message options" aria-expanded={open}
          className={cx("w-full rounded-2xl text-left transition-colors", hasMedia ? "p-1.5" : "px-3.5 py-2", m.deleted ? "border border-lav-400/15 italic text-ink-mute" : mine ? "bg-lav-500/90 text-white" : "glass text-ink", hasMedia && mine && "border border-lav-300/60")}>
          {m.replyTo && !m.deleted && (
            <span className={cx("mb-1.5 block rounded-lg border-l-2 px-2 py-1 text-xs", mine ? "border-white/70 bg-black/20" : "border-lav-400 bg-lav-500/10")}>
              <span className="block font-medium">{memberById(m.replyTo.senderId)?.name ?? "Former member"}</span>
              <span className="chat-text line-clamp-2 opacity-80">{m.replyTo.text}</span>
            </span>
          )}
          {m.plainInEncrypted && <p className="px-2 pt-1 text-[11px] font-medium text-busy" role="note">Not encrypted: this didn’t come through Kizuna’s encrypted send. Be careful.</p>}
          {hasMedia && <AttachmentView m={m} />}
          <span className={cx("flex items-end justify-between gap-4", hasMedia && "px-2 pb-1 pt-1")}>
            <span className="chat-text whitespace-pre-wrap break-words text-[15px]">{m.deleted ? "This message was deleted" : <Highlight text={m.text} q={query} />}</span>
            <span className={cx("ml-auto flex shrink-0 items-center gap-1 text-[11px]", mine && !m.deleted ? "text-white/70" : "text-ink-mute")}>
              {pinned && !m.deleted && <Pin className="h-3 w-3" aria-label="Pinned" />}
              {m.kept && !m.deleted && <BookmarkCheck className="h-3.5 w-3.5" aria-label="Saved" />}
              {m.expiresAt && !m.kept && !m.deleted && <span className="flex items-center gap-0.5" title="Disappears automatically"><Timer className="h-3 w-3" aria-hidden />{leftLabel(m.expiresAt, now)}</span>}
              {m.edited && !m.deleted && <span>edited</span>}
              {m.encrypted && !m.locked && !m.deleted && <Lock className="h-3 w-3" aria-label="Encrypted" />}
              {fmtTime(m.at)}
              {mine && !m.deleted && m.failed && <CircleAlert className="h-3.5 w-3.5 text-busy" aria-label="Not sent" />}
              {mine && !m.deleted && !m.failed && (() => { const st = m.pending ? "sending" : deliveryState(m, chat, me.id, after); return st === "sending" ? <Clock className="h-3.5 w-3.5" aria-label="Sending" /> : st === "sent" ? <Check className="h-3.5 w-3.5" aria-label="Sent" /> : st === "delivered" ? <CheckCheck className="h-3.5 w-3.5" aria-label="Delivered" /> : <CheckCheck className="h-3.5 w-3.5 text-sky-200" aria-label="Read" />; })()}
            </span>
          </span>
        </button>
        {m.reactions && Object.keys(m.reactions).length > 0 && (
          <div className="-mt-1 flex gap-1 px-1">
            {Object.entries(m.reactions).map(([e, who]) => (
              <button key={e} onClick={() => run(react(m, e))} aria-label={`${e} ${who.length}`}
                className={cx("rounded-full border px-2 py-0.5 text-xs", who.includes(me.id) ? "border-lav-300 bg-lav-500/30" : "border-lav-400/30 bg-night-800")}>{e} {who.length}</button>
            ))}
          </div>
        )}
        {open && (
          <div className="glass mt-1 flex flex-wrap items-center gap-1 rounded-2xl px-2 py-1" role="group" aria-label="Message actions">
            {!m.locked && QUICK.map((e) => <button key={e} onClick={() => { run(react(m, e)); setOpen(false); }} aria-pressed={myEmoji === e} className={cx("rounded-full px-1.5 py-0.5 text-lg hover:bg-lav-500/20", myEmoji === e && "bg-lav-500/30")}>{e}</button>)}
            {!m.locked && <span className="mx-1 h-5 w-px bg-lav-400/20" />}
            {!m.kept && <button className="btn-icon h-8 w-8" aria-label="Save message" title="Save — keeps it for everyone, even if the chat has disappearing messages" onClick={() => { run(keep(m)); setOpen(false); }}><Bookmark className="h-4 w-4" /></button>}
            {m.kept && m.keptBy === me.id && <button className="btn-icon h-8 w-8 text-lav-300" aria-label="Unsave message" onClick={() => { run(unkeep(m)); setOpen(false); }}><BookmarkCheck className="h-4 w-4" /></button>}
            {!m.encrypted && (m.text || m.attachment?.kind === "image") && <button className="btn-icon h-8 w-8" aria-label="Save to Memories" title="Save to Memories (visible to everyone)" onClick={() => { setOpen(false); toMemories(); }}><Heart className="h-4 w-4" /></button>}
            <button className="btn-icon h-8 w-8" aria-label={pinned ? "Unpin message" : "Pin message"} title={pinned ? "Unpin" : "Pin for everyone in this chat"}
              onClick={() => { setOpen(false); if (!pinned && (chat.pins?.length ?? 0) >= 3) return setErr("You can pin up to 3 messages. Unpin one first."); run(pinned ? unpin(m) : pin(m)); }}>{pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}</button>
            <button className="btn-icon h-8 w-8" aria-label="Reply" onClick={() => { onReply(m); setOpen(false); }}><CornerUpLeft className="h-4 w-4" /></button>
            {mine && m.text && !m.locked && <button className="btn-icon h-8 w-8" aria-label="Edit" onClick={() => { onEdit(m); setOpen(false); }}><Pencil className="h-4 w-4" /></button>}
            {mine && <button className="btn-icon h-8 w-8 hover:!bg-busy/20" aria-label="Delete" onClick={() => { if (confirm("Delete this message for everyone?")) { run(remove(m)); setOpen(false); } }}><Trash2 className="h-4 w-4" /></button>}
          </div>
        )}
        {m.failed && (
          <div role="alert" className="mt-1 flex flex-wrap items-center justify-end gap-2 text-xs text-busy">
            <span>Not sent{m.failReason ? `: ${m.failReason}` : ""}</span>
            <button type="button" className="rounded-lg border border-busy/50 px-2.5 py-1 font-medium" onClick={() => retrySend(m)}>Retry</button>
            <button type="button" className="rounded-lg px-2.5 py-1 text-ink-mute hover:bg-white/5" onClick={() => discardFailed(m.id)}>Delete</button>
          </div>
        )}
        {err && <p role="alert" className="mt-1 text-xs text-busy">{err}</p>}
        {note && <p role="status" className="mt-1 text-xs text-ok">{note}</p>}
      </div>
    </div>
  );
}

export function MessageList({ chat, onReply, onEdit, savedOnly, query }: { chat: Chat; onReply(m: Message): void; onEdit(m: Message): void; savedOnly?: boolean; query?: string }) {
  const { messages, me, hasOlder, loadOlder } = useApp();
  const q = query?.trim().toLowerCase();
  const list = messages.filter((m) => m.chatId === chat.id && (!savedOnly || (m.kept && !m.deleted)) && (!q || (!m.deleted && (m.text.toLowerCase().includes(q) || (m.attachment?.name ?? "").toLowerCase().includes(q)))));
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const lastId = list[list.length - 1]?.id;
  // for each message: how many of MY messages are newer (used for read ticks)
  const mineAfter = useMemo(() => { let n = 0; const out = new Array<number>(list.length).fill(0); for (let i = list.length - 1; i >= 0; i--) { out[i] = n; if (list[i].senderId === me.id && !list[i].deleted) n++; } return out; }, [list, me.id]);
  const [away, setAway] = useState(false); // reading older messages: show a "jump to latest" button
  const lastMine = list[list.length - 1]?.senderId === me.id;
  const shownChat = useRef(""); 
  useEffect(() => {
    // Opening a chat jumps to the latest. After that, new messages only pull the view down if you were already at the bottom
    // or you sent them, so an incoming message never yanks you away from what you're reading.
    const fresh = shownChat.current !== `${chat.id}|${savedOnly}`; shownChat.current = `${chat.id}|${savedOnly}`;
    if (fresh || stick.current || lastMine) end.current?.scrollIntoView({ block: "end" });
  }, [lastId, chat.id, savedOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  // On phones the keyboard shrinks the window: keep the latest message in view if the reader was at the bottom.
  useEffect(() => {
    const onResize = () => { if (stick.current) end.current?.scrollIntoView({ block: "end" }); };
    window.addEventListener("resize", onResize); return () => window.removeEventListener("resize", onResize);
  }, []);
  return (
    <div ref={box} onScroll={(e) => { const el = e.currentTarget; const near = el.scrollHeight - el.scrollTop - el.clientHeight < 140; stick.current = near; setAway((a) => (a === !near ? a : !near)); }} className="scroll-y flex-1 space-y-2.5 px-2.5 py-4 md:space-y-3 md:px-6 md:py-5" role="log" aria-live="polite" aria-label={`Messages in ${chat.title}`}>
      {hasOlder && !savedOnly && !q && <button type="button" onClick={loadOlder} className="mx-auto block rounded-full border border-lav-400/30 px-4 py-1.5 text-xs text-lav-300 hover:bg-lav-500/10">Load older messages</button>}
      {list.length === 0 && <p className="py-16 text-center text-sm text-ink-mute">{q ? `No messages match “${query}”.` : savedOnly ? "No saved messages yet. Open a message and tap the bookmark to keep it." : "No messages yet. Say hi 🌸"}</p>}
      {list.map((m, i) => <Bubble key={m.id} m={m} chat={chat} mine={m.senderId === me.id} after={mineAfter[i]} showHeader={list[i - 1]?.senderId !== m.senderId} onReply={onReply} onEdit={onEdit} query={query} />)}
      {!savedOnly && !q && <TimedLane chatId={chat.id} />}
      {!savedOnly && !q && <TypingIndicator chatId={chat.id} />}
      <div ref={end} />
      {away && <div className="sticky bottom-1 z-10 flex h-0 justify-end"><button type="button" aria-label="Jump to the latest message" onClick={() => { stick.current = true; end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }} className="glass -translate-y-full rounded-full p-2.5 shadow-lg"><ArrowDown className="h-4 w-4" /></button></div>}
    </div>
  );
}
