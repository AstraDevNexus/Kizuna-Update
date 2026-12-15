import { useMemo, useState } from "react";
import { ArrowLeft, Clock3, FolderHeart, Image as ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { CapsuleCard, CapsuleDialog, useSortedCapsules } from "../components/CapsuleParts";
import { AddMemoryDialog, MemoryViewer } from "../components/MemoryDialogs";
import { Tabs } from "../components/Tabs";
import { useApp } from "../contexts/AppContext";
import { useShared } from "../contexts/SharedContext";
import type { Memory } from "../types";
import { monthLabel } from "../utils";
import { PageFrame } from "./Pages";

type Tab = "timeline" | "collections" | "capsules";

function Card({ m, onOpen }: { m: Memory; onOpen(): void }) {
  const { memberById } = useApp();
  return (
    <li><button onClick={onOpen} className="group relative block aspect-square w-full overflow-hidden rounded-2xl border border-lav-400/15 text-left" aria-label={m.caption ? `Memory: ${m.caption}` : m.type === "photo" ? "Memory photo" : "Saved message"}>
      {m.type === "photo" && m.imageUrl
        ? <img src={m.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
        : <span className="flex h-full flex-col justify-between bg-lav-500/15 p-3"><span className="line-clamp-5 text-sm italic">“{m.message?.text}”</span><span className="text-xs text-ink-soft">— {memberById(m.message?.senderId ?? "")?.name ?? "Someone"}</span></span>}
      {m.type === "photo" && m.caption && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 pt-6 text-xs text-white">{m.caption}</span>}
    </button></li>
  );
}
const Grid = ({ items, onOpen }: { items: Memory[]; onOpen(m: Memory): void }) => <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{items.map((m) => <Card key={m.id} m={m} onOpen={() => onOpen(m)} />)}</ul>;

export function MemoriesPage() {
  const { memories, collections, createCollection, renameCollection, deleteCollection, canEdit, capsules } = useShared();
  const { now } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = (["timeline", "collections", "capsules"].includes(params.get("tab") ?? "") ? params.get("tab") : "timeline") as Tab;
  const [adding, setAdding] = useState<null | { collectionId?: string }>(null);
  const [viewing, setViewing] = useState<Memory | null>(null);
  const [sealing, setSealing] = useState(false);
  const [openCol, setOpenCol] = useState<string | null>(null);
  const [newCol, setNewCol] = useState(""); const [err, setErr] = useState("");

  const groups = useMemo(() => { const g: [string, Memory[]][] = []; for (const m of memories) { const k = monthLabel(m.takenAt); const last = g[g.length - 1]; if (last?.[0] === k) last[1].push(m); else g.push([k, [m]]); } return g; }, [memories]);
  const { locked, opened } = useSortedCapsules(capsules, now);
  const col = collections.find((c) => c.id === openCol);
  const run = async (p: Promise<unknown>) => { setErr(""); try { await p; } catch { setErr("That didn’t go through. Try again."); } };

  return (
    <PageFrame title="Memories" actions={
      tab === "capsules"
        ? <button onClick={() => setSealing(true)} className="flex h-11 items-center gap-2 rounded-xl bg-lav-500 px-4 text-sm font-medium text-white"><Plus className="h-4 w-4" />New capsule</button>
        : <button onClick={() => setAdding({ collectionId: col?.id })} className="flex h-11 items-center gap-2 rounded-xl bg-lav-500 px-4 text-sm font-medium text-white"><Plus className="h-4 w-4" />Add memory</button>}>
      <Tabs label="Memories sections" value={tab} onChange={(t) => { setParams({ tab: t }); setOpenCol(null); }}
        tabs={[{ id: "timeline", label: "Timeline", icon: <ImageIcon className="h-4 w-4" /> }, { id: "collections", label: "Collections", icon: <FolderHeart className="h-4 w-4" /> }, { id: "capsules", label: "Time Capsule", icon: <Clock3 className="h-4 w-4" /> }]} />
      {err && <p role="alert" className="mb-3 text-sm text-busy">{err}</p>}

      {tab === "timeline" && (memories.length === 0
        ? <p className="py-10 text-center text-ink-mute">No memories yet. Add a photo, or save a favourite chat message from its ⋯ menu.</p>
        : <div className="space-y-6">{groups.map(([label, items]) => <section key={label} aria-label={label}><h2 className="mb-3 font-medium text-lav-300">{label}</h2><Grid items={items} onOpen={setViewing} /></section>)}</div>)}

      {tab === "collections" && !col && (
        <div className="space-y-5">
          <form className="flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); if (newCol.trim()) { void run(createCollection(newCol)); setNewCol(""); } }}>
            <input value={newCol} maxLength={40} onChange={(e) => setNewCol(e.target.value)} placeholder="New collection (e.g. Summer trip)" aria-label="New collection name" className="glass-soft h-11 min-w-0 flex-1 rounded-xl px-3 text-sm outline-none" />
            <button className="rounded-xl bg-lav-500 px-4 text-sm font-medium text-white">Create</button></form>
          {collections.length === 0 ? <p className="text-ink-mute">No collections yet.</p> : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{collections.map((c) => {
              const inside = memories.filter((m) => m.collectionId === c.id); const cover = inside.find((m) => m.imageUrl);
              return <li key={c.id}><button onClick={() => setOpenCol(c.id)} className="glass block w-full overflow-hidden rounded-2xl text-left">
                <span className="block aspect-[4/3] bg-lav-500/10">{cover?.imageUrl && <img src={cover.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />}</span>
                <span className="block p-3"><b className="block truncate font-medium">{c.name}</b><span className="text-xs text-ink-soft">{inside.length} {inside.length === 1 ? "memory" : "memories"}</span></span></button></li>; })}</ul>)}
        </div>)}

      {tab === "collections" && col && (
        <div className="space-y-4">
          <div className="flex items-center gap-2"><button className="btn-icon" aria-label="Back to collections" onClick={() => setOpenCol(null)}><ArrowLeft className="h-5 w-5" /></button>
            <h2 className="flex-1 truncate text-lg font-semibold">{col.name}</h2>
            {canEdit(col.createdBy) && <>
              <button className="btn-icon" aria-label="Rename collection" onClick={() => { const n = prompt("Rename collection", col.name); if (n?.trim()) void run(renameCollection(col.id, n)); }}><Pencil className="h-4 w-4" /></button>
              <button className="btn-icon hover:!bg-busy/20" aria-label="Delete collection" onClick={() => { if (confirm(`Delete “${col.name}”? The memories stay; they just leave the collection.`)) { void run(deleteCollection(col.id)); setOpenCol(null); } }}><Trash2 className="h-4 w-4" /></button></>}</div>
          {memories.filter((m) => m.collectionId === col.id).length === 0 ? <p className="text-ink-mute">Empty for now. Use “Add memory” to start it.</p> : <Grid items={memories.filter((m) => m.collectionId === col.id)} onOpen={setViewing} />}
        </div>)}

      {tab === "capsules" && (
        <div className="space-y-6">
          <p className="max-w-xl text-sm text-ink-soft">Seal a message today that opens on a future date. Until then it can’t be read by anyone else.</p>
          <section aria-label="Sealed capsules"><h2 className="mb-3 font-medium text-lav-300">Sealed ({locked.length})</h2>{locked.length === 0 ? <p className="text-sm text-ink-mute">Nothing sealed right now.</p> : <ul className="space-y-3">{locked.map((c) => <CapsuleCard key={c.id} c={c} />)}</ul>}</section>
          <section aria-label="Opened capsules"><h2 className="mb-3 font-medium text-lav-300">Opened ({opened.length})</h2>{opened.length === 0 ? <p className="text-sm text-ink-mute">No capsules have opened yet.</p> : <ul className="space-y-3">{opened.map((c) => <CapsuleCard key={c.id} c={c} />)}</ul>}</section>
        </div>)}

      {adding && <AddMemoryDialog collectionId={adding.collectionId} onClose={() => setAdding(null)} />}
      {viewing && <MemoryViewer key={viewing.id} memory={memories.find((m) => m.id === viewing.id) ?? viewing} onClose={() => setViewing(null)} />}
      {sealing && <CapsuleDialog onClose={() => setSealing(false)} />}
    </PageFrame>
  );
}
