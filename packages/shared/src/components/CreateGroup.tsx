import { useState, type FormEvent } from "react";
import { Users } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { Avatar } from "./Avatar";
import { Modal } from "./Modal";
import { PhotoField } from "./ImagePicker";
import { cx } from "../utils";

const field = "glass-soft h-11 w-full rounded-xl px-3 text-[15px] outline-none";

export function CreateGroupDialog({ onClose, onCreated }: { onClose(): void; onCreated(chatId: string): void }) {
  const { members, me, createGroup } = useApp();
  const others = members.filter((m) => m.id !== me.id);
  const [title, setTitle] = useState(""); const [desc, setDesc] = useState("");
  const [photo, setPhoto] = useState<File | null | undefined>(undefined);
  const [picked, setPicked] = useState<string[]>([]);
  const [err, setErr] = useState(""); const [pct, setPct] = useState<number | null>(null);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setPct(0);
    try { const id = await createGroup({ title, description: desc, photo: photo ?? undefined, memberIds: picked, onProgress: setPct }); onCreated(id); onClose(); }
    catch (x) { setErr(x instanceof Error && !("code" in x) ? x.message : "Couldn’t create the group. Check your connection and try again."); setPct(null); }
  };
  return (
    <Modal title="Create group" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <PhotoField value={photo} onChange={setPhoto} label="Group picture">{(p) => <Avatar size={72} group photoUrl={p} />}</PhotoField>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Group name</span><input value={title} maxLength={60} required autoFocus onChange={(e) => setTitle(e.target.value)} placeholder="Weekend plans" className={field} /></label>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Description <span className="text-ink-mute">(optional)</span></span><textarea value={desc} maxLength={200} rows={2} onChange={(e) => setDesc(e.target.value)} className="glass-soft w-full resize-none rounded-xl px-3 py-2 text-[15px] outline-none" /></label>
        <fieldset>
          <legend className="mb-2 text-sm text-ink-soft">Add members</legend>
          {others.length === 0 && <p className="text-sm text-ink-mute">No one else has joined Kizuna yet. Invite someone from Settings first.</p>}
          <ul className="space-y-2">
            {others.map((m) => (
              <li key={m.id}><label className={cx("flex cursor-pointer items-center gap-3 rounded-xl border p-2.5", picked.includes(m.id) ? "border-lav-400 bg-lav-500/20" : "border-lav-400/15 hover:bg-lav-500/10")}>
                <input type="checkbox" className="h-4 w-4 accent-lav-500" checked={picked.includes(m.id)} onChange={() => toggle(m.id)} />
                <Avatar size={34} spec={m.avatar} /><span className="flex-1 truncate font-medium">{m.name}</span>
              </label></li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-mute">You’ll be the group’s owner. You can add or remove people later.</p>
        </fieldset>
        {pct !== null && <div role="progressbar" aria-valuenow={pct} aria-label="Creating" className="h-1.5 overflow-hidden rounded-full bg-night-800"><div className="h-full bg-lav-400 transition-all" style={{ width: `${Math.max(pct, 8)}%` }} /></div>}
        {err && <p role="alert" className="rounded-lg bg-busy/15 px-3 py-2 text-sm text-busy">{err}</p>}
        <button disabled={pct !== null || !title.trim() || !picked.length} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-lav-500 font-medium text-white disabled:opacity-50"><Users className="h-4 w-4" />{pct !== null ? "Creating…" : "Create group"}</button>
      </form>
    </Modal>
  );
}
