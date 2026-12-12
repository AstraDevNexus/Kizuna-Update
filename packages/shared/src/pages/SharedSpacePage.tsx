import { useRef, useState, type FormEvent } from "react";
import { CheckSquare, ExternalLink, FileText, Lightbulb, Link2, Paperclip, Plus, StickyNote, Trash2, X } from "lucide-react";
import { Modal } from "../components/Modal";
import { Tabs } from "../components/Tabs";
import { useApp } from "../contexts/AppContext";
import { useShared } from "../contexts/SharedContext";
import type { SpaceItem } from "../types";
import { cx, fmtBytes, timeAgo } from "../utils";
import { PageFrame } from "./Pages";

type Tab = "notes" | "todos" | "links" | "files" | "ideas";
const inputCls = "glass-soft h-11 min-w-0 flex-1 rounded-xl px-3 text-sm outline-none";
const btnCls = "rounded-xl bg-lav-500 px-4 text-sm font-medium text-white disabled:opacity-60";

function useRun() {
  const [err, setErr] = useState("");
  const run = async (p: Promise<unknown>) => { setErr(""); try { await p; return true; } catch (e) { setErr(e instanceof Error && !("code" in e) ? e.message : "That didn’t go through. Try again."); return false; } };
  return { err, run, setErr };
}
export function normalizeUrl(raw: string): string | null {
  let s = raw.trim(); if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  if (!/^https?:\/\/[^\s]+$/i.test(s) || s.length > 500) return null; // only web links: never javascript:, data:, file:
  try { new URL(s); return s; } catch { return null; }
}
const Who = ({ id, at }: { id: string; at: number }) => { const { memberById, me } = useApp(); return <span className="text-xs text-ink-mute">{id === me.id ? "You" : memberById(id)?.name ?? "Someone"} · {timeAgo(at)}</span>; };
const Empty = ({ children }: { children: string }) => <p className="py-8 text-center text-ink-mute">{children}</p>;
const DelBtn = ({ label, onClick }: { label: string; onClick(): void }) => <button aria-label={label} className="btn-icon h-8 w-8 hover:!bg-busy/20" onClick={onClick}><Trash2 className="h-4 w-4" /></button>;

function NoteDialog({ note, onClose }: { note?: SpaceItem; onClose(): void }) {
  const { createSpace, updateSpace, deleteSpace, canEdit } = useShared();
  const [title, setTitle] = useState(note?.title ?? ""); const [body, setBody] = useState(note?.body ?? "");
  const { err, run } = useRun(); const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!title.trim()) return; setBusy(true);
    const ok = await run(note ? updateSpace(note.id, { title, body }) : createSpace({ kind: "note", title, body })); setBusy(false); if (ok) onClose();
  };
  return (
    <Modal title={note ? "Edit note" : "New note"} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-3">
        <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Title" aria-label="Title" className={`${inputCls} w-full`} autoFocus={!note} />
        <textarea value={body} maxLength={5000} rows={10} onChange={(e) => setBody(e.target.value)} placeholder="Write something…" aria-label="Note" className="glass-soft w-full resize-y rounded-xl px-3 py-2 text-[15px] outline-none" />
        {err && <p role="alert" className="text-sm text-busy">{err}</p>}
        <p className="text-xs text-ink-mute">Everyone in Kizuna can edit shared notes. If two people save at once, the last save wins.</p>
        <div className="flex gap-2"><button disabled={busy} className={`${btnCls} h-11 flex-1`}>{busy ? "Saving…" : "Save"}</button>
          {note && canEdit(note.createdBy) && <button type="button" aria-label="Delete note" className="grid h-11 w-11 place-items-center rounded-xl border border-busy/40 text-busy" onClick={() => { if (confirm("Delete this note for everyone?")) void run(deleteSpace(note.id)).then((ok) => ok && onClose()); }}><Trash2 className="h-4 w-4" /></button>}</div>
      </form>
    </Modal>
  );
}

function TodoCard({ list }: { list: SpaceItem }) {
  const { addTodo, toggleTodo, removeTodo, deleteSpace, canEdit } = useShared();
  const [text, setText] = useState(""); const { err, run } = useRun();
  const items = list.items ?? []; const done = items.filter((i) => i.done).length;
  return (
    <li className="glass rounded-card p-4">
      <div className="mb-2 flex items-center gap-2"><h3 className="flex-1 truncate font-semibold">{list.title}</h3><span className="text-xs text-ink-soft">{done}/{items.length}</span>
        {canEdit(list.createdBy) && <DelBtn label={`Delete list ${list.title}`} onClick={() => { if (confirm(`Delete “${list.title}”?`)) void run(deleteSpace(list.id)); }} />}</div>
      <ul className="space-y-1">{items.map((i) => (
        <li key={i.id} className="flex items-center gap-2"><label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1.5">
          <input type="checkbox" checked={i.done} onChange={(e) => void run(toggleTodo(list.id, i.id, e.target.checked))} className="h-5 w-5 shrink-0 accent-[rgb(var(--lav-500))]" />
          <span className={cx("min-w-0 break-words", i.done && "text-ink-mute line-through")}>{i.text}</span></label>
          <button aria-label={`Remove ${i.text}`} className="btn-icon h-8 w-8" onClick={() => void run(removeTodo(list.id, i.id))}><X className="h-4 w-4" /></button></li>))}</ul>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim() && items.length < 50) { void run(addTodo(list.id, text)); setText(""); } }}>
        <input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} placeholder="Add an item" aria-label={`Add item to ${list.title}`} className={inputCls} />
        <button className={btnCls} disabled={!text.trim() || items.length >= 50}>Add</button></form>
      {err && <p role="alert" className="mt-2 text-sm text-busy">{err}</p>}
    </li>
  );
}

export function SharedSpacePage() {
  const { space, createSpace, addSpaceFile, deleteSpace, canEdit } = useShared();
  const [tab, setTab] = useState<Tab>("notes");
  const [note, setNote] = useState<null | { item?: SpaceItem }>(null);
  const [title, setTitle] = useState(""); const [url, setUrl] = useState(""); const [idea, setIdea] = useState(""); const [detail, setDetail] = useState("");
  const [pct, setPct] = useState<number | null>(null);
  const { err, run, setErr } = useRun(); const fileIn = useRef<HTMLInputElement>(null);
  const of = (k: SpaceItem["kind"]) => space.filter((s) => s.kind === k);

  return (
    <PageFrame title="Shared Space">
      <p className="mb-4 max-w-xl text-ink-soft">Notes, lists, links, files and ideas — shared by everyone in Kizuna.</p>
      <Tabs label="Shared Space sections" value={tab} onChange={(t) => { setTab(t); setErr(""); }} tabs={[
        { id: "notes", label: "Notes", icon: <StickyNote className="h-4 w-4" /> }, { id: "todos", label: "To-dos", icon: <CheckSquare className="h-4 w-4" /> },
        { id: "links", label: "Links", icon: <Link2 className="h-4 w-4" /> }, { id: "files", label: "Files", icon: <Paperclip className="h-4 w-4" /> }, { id: "ideas", label: "Ideas", icon: <Lightbulb className="h-4 w-4" /> }]} />
      {err && <p role="alert" className="mb-3 text-sm text-busy">{err}</p>}

      {tab === "notes" && <>
        <button onClick={() => setNote({})} className={`${btnCls} mb-4 flex h-11 items-center gap-2`}><Plus className="h-4 w-4" />New note</button>
        {of("note").length === 0 ? <Empty>No notes yet.</Empty> : <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{of("note").map((n) => (
          <li key={n.id}><button onClick={() => setNote({ item: n })} className="glass block h-full w-full rounded-card p-4 text-left hover:bg-lav-500/10"><span className="flex items-center gap-2 font-semibold"><FileText className="h-4 w-4 text-lav-300" aria-hidden /><span className="truncate">{n.title}</span></span>
            <span className="mt-1 line-clamp-4 block whitespace-pre-wrap text-sm text-ink-soft">{n.body}</span><span className="mt-2 block"><Who id={n.createdBy} at={n.updatedAt ?? n.createdAt} /></span></button></li>))}</ul>}
      </>}

      {tab === "todos" && <>
        <form className="mb-4 flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); if (title.trim()) { void run(createSpace({ kind: "todo", title })); setTitle(""); } }}>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="New list (e.g. Packing)" aria-label="New list name" className={inputCls} /><button className={btnCls} disabled={!title.trim()}>Create</button></form>
        {of("todo").length === 0 ? <Empty>No lists yet.</Empty> : <ul className="grid gap-3 lg:grid-cols-2">{of("todo").map((l) => <TodoCard key={l.id} list={l} />)}</ul>}
      </>}

      {tab === "links" && <>
        <form className="mb-4 grid max-w-xl gap-2 sm:grid-cols-[1fr_1.4fr_auto]" onSubmit={(e) => { e.preventDefault(); const u = normalizeUrl(url); if (!u) return setErr("Enter a web address starting with http:// or https://."); if (!title.trim()) return setErr("Give the link a name."); void run(createSpace({ kind: "link", title, url: u })); setTitle(""); setUrl(""); }}>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Name" aria-label="Link name" className={inputCls} />
          <input value={url} maxLength={500} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" aria-label="Link address" inputMode="url" className={inputCls} /><button className={`${btnCls} h-11`}>Add</button></form>
        {of("link").length === 0 ? <Empty>No links yet.</Empty> : <ul className="space-y-2">{of("link").map((l) => (
          <li key={l.id} className="glass flex items-center gap-3 rounded-xl p-3"><Link2 className="h-5 w-5 shrink-0 text-lav-300" aria-hidden />
            <span className="min-w-0 flex-1"><a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-medium hover:underline"><span className="truncate">{l.title}</span><ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden /></a>
              <span className="block truncate text-xs text-ink-soft">{(() => { try { return new URL(l.url ?? "").hostname; } catch { return ""; } })()} · <Who id={l.createdBy} at={l.createdAt} /></span></span>
            {canEdit(l.createdBy) && <DelBtn label={`Delete link ${l.title}`} onClick={() => { if (confirm("Delete this link?")) void run(deleteSpace(l.id)); }} />}</li>))}</ul>}
      </>}

      {tab === "files" && <>
        <button onClick={() => fileIn.current?.click()} disabled={pct !== null} className={`${btnCls} mb-4 flex h-11 items-center gap-2`}><Plus className="h-4 w-4" />{pct !== null ? `Uploading ${pct}%` : "Upload a file"}</button>
        <input ref={fileIn} type="file" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setPct(0); await run(addSpaceFile(f, "", setPct)); setPct(null); }} />
        {of("file").length === 0 ? <Empty>No files yet. Up to 10 MB each.</Empty> : <ul className="space-y-2">{of("file").map((f) => (
          <li key={f.id} className="glass flex items-center gap-3 rounded-xl p-3"><Paperclip className="h-5 w-5 shrink-0 text-lav-300" aria-hidden />
            <span className="min-w-0 flex-1"><a href={f.fileUrl} target="_blank" rel="noopener noreferrer" download={f.name} className="block truncate font-medium hover:underline">{f.title}</a>
              <span className="text-xs text-ink-soft">{f.size ? `${fmtBytes(f.size)} · ` : ""}<Who id={f.createdBy} at={f.createdAt} /></span></span>
            {canEdit(f.createdBy) && <DelBtn label={`Delete file ${f.title}`} onClick={() => { if (confirm("Remove this file from Shared Space?")) void run(deleteSpace(f.id)); }} />}</li>))}</ul>}
      </>}

      {tab === "ideas" && <>
        <form className="mb-4 max-w-xl space-y-2" onSubmit={(e) => { e.preventDefault(); if (idea.trim()) { void run(createSpace({ kind: "idea", title: idea, body: detail })); setIdea(""); setDetail(""); } }}>
          <div className="flex gap-2"><input value={idea} maxLength={80} onChange={(e) => setIdea(e.target.value)} placeholder="Share an idea…" aria-label="Idea" className={inputCls} /><button className={btnCls} disabled={!idea.trim()}>Add</button></div>
          <input value={detail} maxLength={500} onChange={(e) => setDetail(e.target.value)} placeholder="More detail (optional)" aria-label="Idea detail" className={`${inputCls} w-full`} /></form>
        {of("idea").length === 0 ? <Empty>No ideas yet.</Empty> : <ul className="grid gap-3 sm:grid-cols-2">{of("idea").map((i) => (
          <li key={i.id} className="glass rounded-card p-4"><div className="flex items-start gap-2"><Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden /><div className="min-w-0 flex-1"><p className="font-semibold">{i.title}</p>{i.body && <p className="text-sm text-ink-soft">{i.body}</p>}<Who id={i.createdBy} at={i.createdAt} /></div>
            {canEdit(i.createdBy) && <DelBtn label={`Delete idea ${i.title}`} onClick={() => void run(deleteSpace(i.id))} />}</div></li>))}</ul>}
      </>}

      {note && <NoteDialog key={note.item?.id ?? "new"} note={note.item} onClose={() => setNote(null)} />}
    </PageFrame>
  );
}
