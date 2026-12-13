import { useState, type FormEvent } from "react";
import { LogOut, Trash2, UserMinus, UserPlus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../contexts/AppContext";
import type { Chat, Role } from "../types";
import { Avatar } from "./Avatar";
import { Modal } from "./Modal";
import { PhotoField } from "./ImagePicker";

const roleLabel: Record<Role, string> = { owner: "Owner", admin: "Admin", member: "Member" };
const field = "glass-soft h-11 w-full rounded-xl px-3 text-[15px] outline-none disabled:opacity-60";
const MAX = 4;

export function GroupSettingsDialog({ chat, onClose }: { chat: Chat; onClose(): void }) {
  const { me, members, updateGroup, setMemberRole, removeMember, setGroupMembers, leaveGroup, deleteGroup, memberById } = useApp();
  const nav = useNavigate();
  const legacy = !!chat.legacyAll || !chat.ownerId;              // the older shared chat (or demo data): roles come from the circle
  const isCircleOwner = me.role === "owner";
  const isGroupOwner = legacy ? me.role === "owner" || me.role === "admin" : chat.ownerId === me.id;
  const canEdit = isGroupOwner;
  const [title, setTitle] = useState(chat.title); const [desc, setDesc] = useState(chat.description ?? "");
  const [photo, setPhoto] = useState<File | null | undefined>(undefined); // undefined = unchanged, null = remove
  const [err, setErr] = useState(""); const [pct, setPct] = useState<number | null>(null);
  const guard = async (p: Promise<unknown>) => { setErr(""); try { await p; } catch (e) { setErr(e instanceof Error && !("code" in e) ? e.message : "That didn’t go through. You may not have permission."); } };

  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setPct(0);
    try { await updateGroup(chat.id, { title, description: desc, photo, onProgress: setPct }); onClose(); }
    catch (x) { setErr(x instanceof Error && !("code" in x) ? x.message : "Couldn’t save. Only the group’s owner can change these."); setPct(null); }
  };
  const inGroup = chat.memberIds.map((id) => memberById(id)).filter((m): m is NonNullable<typeof m> => !!m);
  const addable = members.filter((m) => !chat.memberIds.includes(m.id));
  const roleIn = (id: string): Role => (legacy ? memberById(id)?.role ?? "member" : id === chat.ownerId ? "owner" : "member");

  return (
    <Modal title="Group settings" onClose={onClose} wide>
      <form onSubmit={save} className="space-y-4">
        <PhotoField value={photo} current={chat.photoUrl} onChange={(f) => canEdit && setPhoto(f)} label="Group picture">{(p) => <Avatar size={72} group photoUrl={p} />}</PhotoField>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Group name</span><input value={title} maxLength={60} disabled={!canEdit} onChange={(e) => setTitle(e.target.value)} className={field} /></label>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Description</span><textarea value={desc} maxLength={200} rows={2} disabled={!canEdit} onChange={(e) => setDesc(e.target.value)} className="glass-soft w-full resize-none rounded-xl px-3 py-2 text-[15px] outline-none disabled:opacity-60" /></label>
        {!canEdit && <p className="text-sm text-ink-mute">Only the group’s owner can change its name, description or picture.</p>}
        {pct !== null && <div role="progressbar" aria-valuenow={pct} aria-label="Saving" className="h-1.5 overflow-hidden rounded-full bg-night-800"><div className="h-full bg-lav-400 transition-all" style={{ width: `${Math.max(pct, 8)}%` }} /></div>}
        {canEdit && <button disabled={pct !== null || !title.trim()} className="h-11 w-full rounded-xl bg-lav-500 font-medium text-white disabled:opacity-60">{pct !== null ? "Saving…" : "Save changes"}</button>}
      </form>

      <section aria-label="Members">
        <h3 className="mb-2 font-medium text-lav-300">Members ({inGroup.length})</h3>
        <ul className="space-y-2">
          {inGroup.map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <Avatar size={36} spec={m.avatar} status={m.status} />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{m.id === me.id ? `${m.name} (you)` : m.name}</span><span className="text-xs text-ink-soft">{roleLabel[roleIn(m.id)]}</span></span>
              {legacy && isCircleOwner && m.id !== me.id && m.role !== "owner" && (<>
                <select aria-label={`Role for ${m.name}`} value={m.role ?? "member"} onChange={(e) => void guard(setMemberRole(m.id, e.target.value as "member" | "admin"))} className="glass-soft h-9 rounded-lg px-2 text-sm outline-none"><option value="member">Member</option><option value="admin">Admin</option></select>
                <button type="button" aria-label={`Remove ${m.name}`} className="btn-icon h-9 w-9 hover:!bg-busy/20" onClick={() => { if (confirm(`Remove ${m.name} from Kizuna? They lose all access.`)) void guard(removeMember(m.id)); }}><Trash2 className="h-4 w-4" /></button></>)}
              {!legacy && isGroupOwner && m.id !== me.id && inGroup.length > 2 && (
                <button type="button" aria-label={`Remove ${m.name} from the group`} className="btn-icon h-9 w-9 hover:!bg-busy/20" onClick={() => { if (confirm(`Remove ${m.name} from this group?`)) void guard(setGroupMembers(chat.id, chat.memberIds.filter((x) => x !== m.id))); }}><UserMinus className="h-4 w-4" /></button>)}
            </li>
          ))}
        </ul>
        {!legacy && isGroupOwner && addable.length > 0 && inGroup.length < MAX && (
          <div className="mt-3"><p className="mb-1.5 text-xs text-ink-mute">Add to group</p>
            <div className="flex flex-wrap gap-2">{addable.map((m) => (
              <button key={m.id} type="button" onClick={() => void guard(setGroupMembers(chat.id, [...chat.memberIds, m.id]))} className="flex items-center gap-2 rounded-full border border-lav-400/30 py-1 pl-1 pr-3 text-sm hover:bg-lav-500/15"><Avatar size={26} spec={m.avatar} />{m.name}<UserPlus className="h-3.5 w-3.5 text-lav-300" /></button>))}</div></div>)}
        {legacy && <p className="mt-3 text-xs text-ink-mute">{isCircleOwner ? "To invite someone new, use Settings → Circle & invitations." : "Admins can edit the group; only the owner manages roles and members."}</p>}
      </section>

      {!legacy && (
        <section className="flex flex-wrap gap-2 border-t border-lav-400/15 pt-4">
          {!isGroupOwner && <button type="button" onClick={() => { if (confirm(`Leave “${chat.title}”?`)) void guard(leaveGroup(chat.id).then(() => { onClose(); nav("/chats"); })); }} className="flex items-center gap-2 rounded-xl border border-lav-400/30 px-4 py-2 text-sm"><LogOut className="h-4 w-4" />Leave group</button>}
          {(legacy ? me.role === "owner" : isGroupOwner) && <button type="button" onClick={() => { if (confirm(`Delete “${chat.title}” and all its messages for everyone? This can’t be undone.`)) void guard(deleteGroup(chat.id).then(() => { onClose(); nav("/chats"); })); }} className="flex items-center gap-2 rounded-xl border border-busy/40 px-4 py-2 text-sm text-busy hover:bg-busy/10"><Trash2 className="h-4 w-4" />Delete group</button>}
        </section>)}
      {err && <p role="alert" className="rounded-lg bg-busy/15 px-3 py-2 text-sm text-busy">{err}</p>}
    </Modal>
  );
}
