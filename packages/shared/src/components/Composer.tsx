import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Paperclip, Send, Smile, X } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import type { Message } from "../types";
import { Popover } from "./Popover";
import { GifPicker } from "./GifPicker";
import { ScheduleMenu } from "./ScheduleMenu";
import { Clock } from "lucide-react";

const EMOJI = ["😀","😂","🥹","😍","🤝","👍","👌","🙏","🎉","🔥","✨","🌸","🌙","💜","🎮","📚","☕","🍜"];

interface Props { chatId: string; pickRef?: React.MutableRefObject<(() => void) | null>; reply: Message | null; edit: Message | null; onClear(): void }

export function Composer({ chatId, pickRef, reply, edit, onClear }: Props) {
  const { send, sendFile, edit: editMsg, memberById } = useApp();
  const [text, setText] = useState("");
  const [emoji, setEmoji] = useState(false);
  const [gif, setGif] = useState(false);
  const [sched, setSched] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const imgIn = useRef<HTMLInputElement>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  if (pickRef) pickRef.current = () => fileIn.current?.click();
  useEffect(() => { if (edit) { setText(edit.text); area.current?.focus(); } }, [edit]);
  useEffect(() => { if (reply) area.current?.focus(); }, [reply]);

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "That didn’t go through.");
  const submit = () => {
    const t = text.trim(); if (!t) return;
    setError("");
    // Clear immediately; delivery (or an offline queue) continues in the background and the bubble shows a clock until confirmed.
    if (edit) void editMsg(edit, t).catch(fail); else void send(chatId, t, { replyTo: reply ?? undefined }).catch(fail);
    setText(""); onClear(); area.current?.focus();
  };
  const pick = async (f: File | undefined, kind: "image" | "file") => {
    if (!f) return; setError(""); setProgress(0);
    try { await sendFile(chatId, f, kind, setProgress); } catch (e) { fail(e); } finally { setProgress(null); }
  };
  const cancel = () => { setText(""); onClear(); };
  const busy = progress !== null;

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
      <div className="glass flex items-end gap-1 rounded-[1.75rem] p-1.5">
        <div className="relative">
          <button className="btn-icon" aria-label="Emoji" aria-haspopup="menu" onClick={() => setEmoji((o) => !o)}><Smile className="h-5 w-5" /></button>
          <Popover open={emoji} onClose={() => setEmoji(false)} className="bottom-full left-0 mb-2 grid w-64 grid-cols-6 gap-0.5">
            {EMOJI.map((e) => <button key={e} className="rounded-lg p-1.5 text-xl hover:bg-lav-500/20" onClick={() => { setText((t) => t + e); setEmoji(false); area.current?.focus(); }}>{e}</button>)}
          </Popover>
        </div>
        <div className="relative">
          <button className="btn-icon text-xs font-bold" aria-label="GIFs" aria-haspopup="menu" disabled={busy || !!edit} onClick={() => setGif((o) => !o)}>GIF</button>
          <Popover open={gif} onClose={() => setGif(false)} className="bottom-full left-0 mb-2 p-3"><GifPicker chatId={chatId} onSent={() => setGif(false)} /></Popover>
        </div>
        <textarea ref={area} value={text} rows={1} maxLength={4000} onChange={(e) => setText(e.target.value)} aria-label="Type a message" placeholder="Type a message…"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } else if (e.key === "Escape" && (reply || edit)) cancel(); }}
          className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2.5 text-[15px] outline-none placeholder:text-ink-mute" />
        <button className="btn-icon" aria-label="Send image" disabled={busy || !!edit} onClick={() => imgIn.current?.click()}><ImageIcon className="h-5 w-5" /></button>
        <button className="btn-icon" aria-label="Attach file" disabled={busy || !!edit} onClick={() => fileIn.current?.click()}><Paperclip className="h-5 w-5" /></button>
        <div className="relative">
          <button className="btn-icon" aria-label="Schedule message" aria-haspopup="menu" disabled={busy || !!edit} onClick={() => setSched((o) => !o)}><Clock className="h-5 w-5" /></button>
          <Popover open={sched} onClose={() => setSched(false)} className="bottom-full right-0 mb-2 p-3"><ScheduleMenu chatId={chatId} text={text} onScheduled={() => { setText(""); setSched(false); }} /></Popover>
        </div>
        <button onClick={submit} disabled={!text.trim()} aria-label={edit ? "Save edit" : "Send message"}
          className="grid h-10 w-10 place-items-center rounded-full bg-lav-500 text-white transition-opacity disabled:opacity-40"><Send className="h-5 w-5" /></button>
        <input ref={imgIn} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => { void pick(e.target.files?.[0], "image"); e.target.value = ""; }} />
        <input ref={fileIn} type="file" hidden onChange={(e) => { void pick(e.target.files?.[0], "file"); e.target.value = ""; }} />
      </div>
    </div>
  );
}
