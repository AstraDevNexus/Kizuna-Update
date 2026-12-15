import { useEffect, useRef, useState } from "react";
import { Clock, Image as ImageIcon, Paperclip, Plus, Send, Smile, Sticker, X } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import type { Message } from "../types";
import { Popover } from "./Popover";
import { GifPicker } from "./GifPicker";
import { ScheduleMenu } from "./ScheduleMenu";
import { setTyping } from "../services/typing";

const EMOJI = ["😀","😂","🥹","😍","🤝","👍","👌","🙏","🎉","🔥","✨","🌸","🌙","💜","🎮","📚","☕","🍜"];

interface Props { chatId: string; pickRef?: React.MutableRefObject<(() => void) | null>; reply: Message | null; edit: Message | null; onClear(): void }

export function Composer({ chatId, pickRef, reply, edit, onClear }: Props) {
  const { send, sendFile, edit: editMsg, memberById, me, ghost, isLive, chats } = useApp();
  const encrypted = !!chats.find((c) => c.id === chatId)?.e2ee; // encrypted chats: text and emoji only for now
  const typingTimer = useRef<number | undefined>(undefined); const lastPing = useRef(0);
  const [text, setText] = useState("");
  const [panel, setPanel] = useState<null | "menu" | "emoji" | "gif" | "sched">(null);
  const held = useRef(false); const holdTimer = useRef<number | undefined>(undefined);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const imgIn = useRef<HTMLInputElement>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  if (pickRef) pickRef.current = () => fileIn.current?.click();
  useEffect(() => { if (edit) { setText(edit.text); area.current?.focus(); } }, [edit]);
  useEffect(() => { if (reply) area.current?.focus(); }, [reply]);
  // grow with the text up to the max height, then scroll inside the box
  useEffect(() => { const a = area.current; if (!a) return; a.style.height = "auto"; a.style.height = `${Math.min(a.scrollHeight, 128)}px`; }, [text]);

  // Typing indicator: announce while typing, stop after a pause, on send, when leaving the chat, or in ghost mode.
  const stopTyping = () => { window.clearTimeout(typingTimer.current); if (lastPing.current) { setTyping(chatId, me.id, false); lastPing.current = 0; } };
  const typed = (v: string) => {
    setText(v);
    if (!isLive || ghost || edit) return;
    if (!v.trim()) { stopTyping(); return; }
    const t = Date.now(); if (t - lastPing.current > 2500) { setTyping(chatId, me.id, true); lastPing.current = t; }
    window.clearTimeout(typingTimer.current); typingTimer.current = window.setTimeout(stopTyping, 4000);
  };
  useEffect(() => stopTyping, [chatId]); // eslint-disable-line react-hooks/exhaustive-deps
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "That didn’t go through.");
  const submit = () => {
    const t = text.trim(); if (!t) return;
    setError("");
    // Clear immediately; delivery (or an offline queue) continues in the background and the bubble shows a clock until confirmed.
    if (edit) void editMsg(edit, t).catch(fail); else void send(chatId, t, { replyTo: reply ?? undefined }).catch(fail);
    stopTyping(); setText(""); onClear(); area.current?.focus();
  };
  const pick = async (f: File | undefined, kind: "image" | "file") => {
    if (!f) return; setError(""); setProgress(0);
    try { await sendFile(chatId, f, kind, setProgress); } catch (e) { fail(e); } finally { setProgress(null); }
  };
  const cancel = () => { setText(""); onClear(); };
  const busy = progress !== null;
  const typing = text.length > 0 && !edit;

  return (
    <div className="relative px-3 pb-3 pt-2 md:px-4 md:pb-4">
      {error && <p role="alert" className="mb-2 rounded-lg bg-busy/15 px-3 py-1.5 text-sm text-busy">{error}</p>}
      {busy && <div className="mb-2" role="progressbar" aria-valuenow={progress ?? 0} aria-label="Uploading"><div className="h-1.5 overflow-hidden rounded-full bg-night-800"><div className="h-full bg-lav-400 transition-all" style={{ width: `${progress}%` }} /></div></div>}
      {(reply || edit) && (
        <div className="glass-soft mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate"><b className="text-lav-300">{edit ? "Editing message" : `Replying to ${memberById(reply!.senderId)?.name ?? "message"}`}</b>{!edit && <span className="ml-2 text-ink-soft">{reply!.text || (reply!.attachment ? "Attachment" : "")}</span>}</span>
          <button className="btn-icon h-7 w-7" aria-label="Cancel" onClick={cancel}><X className="h-4 w-4" /></button>
        </div>
      )}
      <Popover open={panel !== null} onClose={() => setPanel(null)} className={`bottom-full left-3 mb-2 max-w-[calc(100vw-1.5rem)] md:left-4 ${panel === "sched" || panel === "gif" ? "right-3 md:right-auto md:w-auto" : ""}`}>
        {panel === "menu" && (
          <div className="grid w-56 grid-cols-2 gap-1">
            {([["Photo", ImageIcon, () => { setPanel(null); imgIn.current?.click(); }], ["File", Paperclip, () => { setPanel(null); fileIn.current?.click(); }], ["GIF", Sticker, () => setPanel("gif")], ["Emoji", Smile, () => setPanel("emoji")], ["Schedule", Clock, () => setPanel("sched")]] as const).filter(([label]) => !encrypted || label === "Emoji" || label === "Photo" || label === "File").map(([label, Icon, run]) => (
              <button key={label} onClick={run} className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-xs text-ink-soft hover:bg-lav-500/15"><Icon className="h-5 w-5 text-lav-300" />{label}</button>
            ))}
          </div>)}
        {panel === "emoji" && <div className="grid w-64 max-w-full grid-cols-6 gap-0.5">{EMOJI.map((e) => <button key={e} className="rounded-lg p-1.5 text-xl hover:bg-lav-500/20" onClick={() => { typed(text + e); setPanel(null); area.current?.focus(); }}>{e}</button>)}</div>}
        {panel === "gif" && <div className="p-1.5"><GifPicker chatId={chatId} onSent={() => setPanel(null)} /></div>}
        {panel === "sched" && <div className="p-1.5"><ScheduleMenu chatId={chatId} text={text} onScheduled={() => { setText(""); setPanel(null); }} /></div>}
      </Popover>
      <div className="glass flex items-end gap-1 rounded-[1.75rem] p-1.5">
        {/* On phones the + folds away once you start typing so the text box gets the whole row (hold Send to schedule). */}
        <button className={`btn-icon shrink-0 ${typing && !panel ? "max-md:hidden" : ""}`} aria-label="Add attachment, GIF, emoji or schedule" aria-haspopup="menu" aria-expanded={panel !== null} disabled={busy || !!edit} onClick={() => setPanel((p) => (p ? null : "menu"))}><Plus className={`h-5 w-5 transition-transform ${panel ? "rotate-45" : ""}`} /></button>
        <textarea ref={area} value={text} rows={1} maxLength={4000} onChange={(e) => typed(e.target.value)} onBlur={stopTyping} aria-label="Type a message" placeholder="Message" enterKeyHint="send" autoCapitalize="sentences"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } else if (e.key === "Escape" && (reply || edit)) cancel(); }}
          className="chat-text max-h-32 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-1 py-2.5 text-[15px] outline-none placeholder:text-ink-mute" />
        <button onClick={() => { if (held.current) { held.current = false; return; } submit(); }} disabled={!text.trim()} aria-label={edit ? "Save edit" : "Send message"}
          title={edit || encrypted ? undefined : "Hold to schedule"} onContextMenu={(e) => e.preventDefault()}
          onPointerDown={() => { if (edit || !text.trim()) return; held.current = false; if (encrypted) return; holdTimer.current = window.setTimeout(() => { held.current = true; setPanel("sched"); }, 500); }}
          onPointerUp={() => window.clearTimeout(holdTimer.current)} onPointerLeave={() => window.clearTimeout(holdTimer.current)} onPointerCancel={() => window.clearTimeout(holdTimer.current)}
          className="select-none touch-manipulation grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lav-500 text-white transition-opacity disabled:opacity-40"><Send className="h-5 w-5" /></button>
        <input ref={imgIn} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => { void pick(e.target.files?.[0], "image"); e.target.value = ""; }} />
        <input ref={fileIn} type="file" hidden onChange={(e) => { void pick(e.target.files?.[0], "file"); e.target.value = ""; }} />
      </div>
    </div>
  );
}
