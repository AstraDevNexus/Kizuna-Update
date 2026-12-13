import { explainWrite } from "../utils";
import { useEffect, useState, type FormEvent } from "react";
import { Check, Copy, Ghost, LogOut, Mail, Trash2, UserRound } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { setOfflineNow } from "../services/presence";
import { useAuth } from "../contexts/AuthContext";
import { authMessage, logout } from "../services/auth";
import { createInvite, isInviteExpired, MAX_MEMBERS, removeMember, revokeInvite, updateMyProfile, watchInvites, watchRosterCount, type Invite } from "../services/members";
import type { AvatarSpec } from "../types";
import { copyText } from "../utils/clipboard";
import { toast } from "./Toast";
import { makeAvatarBlob, uploadToCloudinary, validateFile } from "../services/uploads";
import { PhotoField } from "./ImagePicker";
import { Avatar } from "./Avatar";
import { AvatarPicker } from "./AvatarPicker";

export function ProfileSettings() {
  const { profile, user } = useAuth();
  const [name, setName] = useState(profile?.username ?? ""); const [avatar, setAvatar] = useState<AvatarSpec | undefined>(profile?.avatar);
  const [photo, setPhoto] = useState<File | null | undefined>(undefined); // undefined = keep current, null = remove, File = new
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [pct, setPct] = useState<number | null>(null);
  if (!profile || !user || !avatar) return null;
  const persist = async (file: File | null | undefined, nextAvatar = avatar) => {
    setBusy(true); setMsg(""); setErr(""); setPct(null);
    try {
      const { photo: current, ...base } = nextAvatar; let url = current;
      if (file) { setPct(0); url = (await uploadToCloudinary(await makeAvatarBlob(file), "avatar.jpg", setPct)).url; }
      else if (file === null) url = undefined;
      const next: AvatarSpec = url ? { ...base, photo: url } : base;
      await updateMyProfile(user.uid, name, next); setAvatar(next); setPhoto(undefined); setMsg(file !== undefined ? "Saved — your picture now shows on all your devices." : "Saved.");
    } catch (x) { setPhoto(undefined); setErr((x as { code?: string }).code === "permission-denied" || (x as { code?: string }).code === "unavailable" ? explainWrite(x, "") : x instanceof Error && !("code" in x) ? x.message : authMessage(x)); } finally { setBusy(false); setPct(null); }
  };
  // Choosing or removing a picture saves it straight away (no separate Save press needed).
  const choose = (f: File | null | undefined) => {
    if (f) { try { validateFile(f, "image"); } catch (x) { setErr((x as Error).message); return; } }
    setErr(""); setPhoto(f); if (f !== undefined) void persist(f);
  };
  const save = (e: FormEvent) => { e.preventDefault(); void persist(undefined); };
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-3 flex items-center gap-2 font-medium text-lav-300"><UserRound className="h-4 w-4" />Profile</h2>
      <form onSubmit={save} className="space-y-4">
        <PhotoField value={photo} current={avatar.photo} onChange={choose} label="Profile picture">{(preview) => <Avatar size={72} spec={{ ...avatar, photo: preview }} />}</PhotoField>
        <label className="block text-sm"><span className="mb-1 block text-ink-soft">Username</span>
          <input value={name} minLength={2} maxLength={24} required onChange={(e) => setName(e.target.value)} className="glass-soft h-11 w-full rounded-xl px-3 outline-none" /></label>
        <div><p className="mb-2 text-sm text-ink-soft">{avatar.photo || photo ? "Fallback avatar (shown if your picture can’t load)" : "Avatar"}</p><AvatarPicker value={{ ...avatar, photo: undefined }} onChange={(a) => setAvatar({ ...a, photo: avatar.photo })} /></div>
        {pct !== null && <div role="progressbar" aria-valuenow={pct} aria-label="Uploading picture" className="h-1.5 overflow-hidden rounded-full bg-night-800"><div className="h-full bg-lav-400 transition-all" style={{ width: `${Math.max(pct, 6)}%` }} /></div>}
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={busy} className="rounded-xl bg-lav-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{pct !== null ? `Uploading ${pct}%` : busy ? "Saving…" : "Save"}</button>
          <button type="button" onClick={() => void setOfflineNow(user.uid).then(logout)} className="flex items-center gap-2 rounded-xl border border-lav-400/30 px-4 py-2 text-sm"><LogOut className="h-4 w-4" />Sign out</button>
          <span role="status" className="text-sm text-ink-soft">{msg}</span>
        </div>
        {err && <p role="alert" className="rounded-lg bg-busy/15 px-3 py-2 text-sm text-busy">{err}</p>}
        <UserIdRow uid={user.uid} />
      </form>
    </section>
  );
}

export function InviteManager() {
  const { profile, user, members } = useAuth();
  const [invites, setInvites] = useState<Invite[]>([]); const [count, setCount] = useState(0);
  const [email, setEmail] = useState(""); const [err, setErr] = useState(""); const [note, setNote] = useState("");
  useEffect(() => { const a = watchInvites(setInvites), b = watchRosterCount(setCount); return () => { a(); b(); }; }, []);
  if (profile?.role !== "owner" || !user) return null;
  const full = count + invites.length >= MAX_MEMBERS;
  const add = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setNote("");
    try {
      const r = await createInvite(user.uid, email, "member"); setEmail("");
      if (!r.presence) setNote("Invite created, but presence access couldn’t be granted. Check the Realtime Database setup in the README (config/ownerUid).");
    } catch (x) { setErr(authMessage(x)); }
  };
  const guard = async (fn: () => Promise<void>) => { setErr(""); try { await fn(); } catch (x) { setErr(authMessage(x)); } };
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-1 flex items-center gap-2 font-medium text-lav-300"><Mail className="h-4 w-4" />Circle &amp; invitations</h2>
      <p className="mb-3 text-sm text-ink-soft">{count} of {MAX_MEMBERS} seats used · {invites.length} pending invite{invites.length === 1 ? "" : "s"}</p>
      <ul className="mb-3 space-y-2">
        {members.map((m) => (
          <li key={m.uid} className="flex items-center gap-3 text-sm"><Avatar size={32} spec={m.avatar} /><span className="flex-1">{m.username} <span className="text-ink-mute">· {m.role}</span></span>
            {m.uid !== user.uid && <button aria-label={`Remove ${m.username}`} className="btn-icon h-8 w-8 hover:!bg-busy/20" onClick={() => { if (confirm(`Remove ${m.username} from Kizuna?`)) void guard(() => removeMember(m.uid)); }}><Trash2 className="h-4 w-4" /></button>}</li>
        ))}
        {invites.map((i) => (
          <li key={i.email} className="flex items-center gap-3 text-sm"><span className="grid h-8 w-8 place-items-center rounded-full bg-night-800"><Mail className="h-4 w-4 text-lav-300" /></span><span className="flex-1 truncate">{i.email} {isInviteExpired(i) ? <span className="text-warn">· expired — revoke and invite again</span> : <span className="text-ink-mute">· pending</span>}</span>
            <button aria-label={`Revoke invite for ${i.email}`} className="btn-icon h-8 w-8" onClick={() => void guard(() => revokeInvite(i.email))}><Trash2 className="h-4 w-4" /></button></li>
        ))}
      </ul>
      <form onSubmit={add} className="flex gap-2">
        <input type="email" required disabled={full} value={email} onChange={(e) => setEmail(e.target.value)} placeholder={full ? "All seats taken or reserved" : "friend@example.com"} aria-label="Email to invite"
          className="glass-soft h-11 min-w-0 flex-1 rounded-xl px-3 text-sm outline-none disabled:opacity-50" />
        <button disabled={full} className="rounded-xl bg-lav-500 px-4 text-sm font-medium text-white disabled:opacity-50">Invite</button>
      </form>
      {err && <p role="alert" className="mt-2 text-sm text-busy">{err}</p>}
      {note && <p role="status" className="mt-2 text-sm text-warn">{note}</p>}
      <p className="mt-3 text-xs text-ink-mute">Removing someone revokes all their access. Their sign-in account stays but can no longer see anything.</p>
    </section>
  );
}

export function PresenceSettings() {
  const { customStatus, setCustomStatus, ghost, setGhost, presenceOk } = useApp();
  const [text, setText] = useState(customStatus);
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-3 flex items-center gap-2 font-medium text-lav-300"><Ghost className="h-4 w-4" />Presence</h2>
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); setCustomStatus(text.trim().slice(0, 60)); }}>
        <input value={text} maxLength={60} onChange={(e) => setText(e.target.value)} placeholder="Custom status (e.g. revising for exams)" aria-label="Custom status"
          className="glass-soft h-11 min-w-0 flex-1 rounded-xl px-3 text-sm outline-none" />
        <button className="rounded-xl bg-lav-500 px-4 text-sm font-medium text-white">Set</button>
      </form>
      <label className="flex cursor-pointer items-center justify-between gap-4 text-sm">
        <span><b className="block font-medium">Ghost Mode</b><span className="text-ink-soft">Appear offline and hide your status while you use Kizuna.</span></span>
        <input type="checkbox" role="switch" checked={ghost} onChange={(e) => setGhost(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--lav-500))]" />
      </label>
      {!presenceOk && <p role="status" className="mt-3 text-sm text-warn">Live presence isn’t connected, so others can’t see your status yet. See the Realtime Database steps in the README.</p>}
    </section>
  );
}

/** The real Firebase Auth uid of the signed-in account, with a visible copy button that reports the true outcome. */
function UserIdRow({ uid }: { uid: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    const ok = await copyText(uid);
    if (ok) { setDone(true); toast("User ID copied", "success"); window.setTimeout(() => setDone(false), 2000); }
    else toast("Couldn’t copy automatically. Select the ID and copy it manually.", "error");
  };
  return (
    <div className="mt-3 flex items-center gap-2 rounded-xl bg-night-800/50 px-3 py-2 text-xs text-ink-soft">
      <span className="shrink-0 text-ink-mute">User ID</span>
      <code className="min-w-0 flex-1 select-all truncate">{uid}</code>
      <button type="button" onClick={() => void copy()} aria-label="Copy user ID" className="flex shrink-0 items-center gap-1.5 rounded-lg border border-lav-400/30 px-2.5 py-1.5 text-lav-300 hover:bg-lav-500/15">
        {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
