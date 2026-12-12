import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AtSign, Check, Copy, MessageCircle, Search, UserCheck, UserPlus, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../contexts/AppContext";
import { useAuth } from "../contexts/AuthContext";
import { handleOwner, handleProblem, normalizeHandle, pairId, removeContact, respondToRequest, sendRequest, setHandle, watchContacts, type Contact } from "../services/contacts";
import { copyText } from "../utils/clipboard";
import type { Profile } from "../services/members";
import { Avatar } from "./Avatar";
import { Modal } from "./Modal";
import { toast } from "./Toast";

const input = "glass-soft h-11 w-full rounded-xl px-3 text-[15px] outline-none";
type Avail = { state: "idle" } | { state: "checking" } | { state: "mine" } | { state: "free" } | { state: "taken" } | { state: "invalid"; why: string } | { state: "error" };

/** Settings → @username, find a member by exact username, contact requests and contacts. */
export function UsernameContacts() {
  const { user, profile, members } = useAuth();
  const { openDirect } = useApp();
  const nav = useNavigate();
  const uid = user?.uid ?? ""; const mine = profile?.handle;
  const [contacts, setContacts] = useState<Contact[]>([]);
  useEffect(() => (uid ? watchContacts(uid, setContacts) : undefined), [uid]);
  const byUid = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members]);
  if (!user || !profile) return null;

  return (
    <>
      <HandleCard uid={uid} current={mine} />
      <FindMember uid={uid} contacts={contacts} byUid={byUid} onMessage={(p) => nav(`/chats/${openDirect(p.uid)}`)} />
      <ContactList uid={uid} contacts={contacts} byUid={byUid} onMessage={(p) => nav(`/chats/${openDirect(p.uid)}`)} />
    </>
  );
}

function HandleCard({ uid, current }: { uid: string; current?: string }) {
  const [editing, setEditing] = useState(!current); const [val, setVal] = useState(current ?? "");
  const [avail, setAvail] = useState<Avail>({ state: "idle" }); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const h = normalizeHandle(val);
  useEffect(() => {
    if (!editing || !h) { setAvail({ state: "idle" }); return; }
    const why = handleProblem(h); if (why) { setAvail({ state: "invalid", why }); return; }
    if (h === current) { setAvail({ state: "mine" }); return; }
    setAvail({ state: "checking" }); let off = false;
    const t = setTimeout(() => { handleOwner(h).then((o) => { if (!off) setAvail(o ? (o === uid ? { state: "mine" } : { state: "taken" }) : { state: "free" }); }).catch(() => { if (!off) setAvail({ state: "error" }); }); }, 350);
    return () => { off = true; clearTimeout(t); };
  }, [h, editing, current, uid]);
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (avail.state !== "free") return; setBusy(true); setErr("");
    try { await setHandle(uid, current, h); setEditing(false); toast(`Your username is now @${h}`, "success"); }
    catch { setErr("Couldn’t save — that name may have just been taken. Try another."); setAvail({ state: "idle" }); } finally { setBusy(false); }
  };
  const msg: Record<Avail["state"], [string, string]> = {
    idle: ["", ""], checking: ["Checking…", "text-ink-mute"], mine: ["That’s your current username.", "text-ink-mute"], free: [`@${h} is available`, "text-ok"], taken: [`@${h} is already taken`, "text-busy"],
    invalid: [(avail as { why?: string }).why ?? "", "text-busy"], error: ["Couldn’t check right now. Check your connection.", "text-busy"],
  };
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-1 flex items-center gap-2 font-medium text-lav-300"><AtSign className="h-4 w-4" />Username</h2>
      <p className="mb-3 text-sm text-ink-soft">A unique name other members can use to find you.</p>
      {!editing && current ? (
        <div className="flex items-center gap-2">
          <code className="flex-1 truncate rounded-xl bg-night-800/50 px-3 py-2.5 text-[15px]">@{current}</code>
          <button type="button" className="flex items-center gap-1.5 rounded-xl border border-lav-400/30 px-3 py-2.5 text-sm" onClick={async () => (await copyText(`@${current}`)) ? toast("Username copied", "success") : toast("Couldn’t copy automatically.", "error")}><Copy className="h-4 w-4" />Copy</button>
          <button type="button" className="rounded-xl border border-lav-400/30 px-3 py-2.5 text-sm" onClick={() => { setEditing(true); setVal(current); }}>Edit</button>
        </div>
      ) : (
        <form onSubmit={save} className="space-y-2">
          <div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute">@</span>
            <input value={val} onChange={(e) => setVal(e.target.value)} maxLength={25} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Username" aria-describedby="handle-status" placeholder="yourname" className={`${input} pl-8`} /></div>
          <p id="handle-status" role="status" className={`min-h-5 text-sm ${msg[avail.state][1]}`}>{msg[avail.state][0]}</p>
          {err && <p role="alert" className="text-sm text-busy">{err}</p>}
          <div className="flex gap-2">
            <button disabled={busy || avail.state !== "free"} className="rounded-xl bg-lav-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Saving…" : current ? "Change username" : "Claim username"}</button>
            {current && <button type="button" className="rounded-xl border border-lav-400/30 px-4 py-2 text-sm" onClick={() => { setEditing(false); setErr(""); }}>Cancel</button>}
          </div>
        </form>
      )}
    </section>
  );
}

function relation(uid: string, other: string, contacts: Contact[]) {
  const c = contacts.find((x) => x.id === pairId(uid, other));
  return !c ? ({ kind: "none" } as const) : c.status === "accepted" ? ({ kind: "contact", c } as const) : c.status === "pending" ? ({ kind: c.from === uid ? "sent" : "incoming", c } as const) : ({ kind: "declined", c } as const);
}

function FindMember({ uid, contacts, byUid, onMessage }: { uid: string; contacts: Contact[]; byUid: Map<string, Profile>; onMessage(p: Profile): void }) {
  const [q, setQ] = useState(""); const [res, setRes] = useState<{ p?: Profile; none?: boolean; self?: boolean } | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const [open, setOpen] = useState<Profile | null>(null);
  const search = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setRes(null); const h = normalizeHandle(q); const why = handleProblem(h); if (why) { setErr(why); return; }
    setBusy(true);
    try { const o = await handleOwner(h); if (!o) setRes({ none: true }); else if (o === uid) setRes({ self: true }); else { const p = byUid.get(o); setRes(p ? { p } : { none: true }); } }
    catch { setErr("Couldn’t search right now. Check your connection."); } finally { setBusy(false); }
  };
  const rel = res?.p ? relation(uid, res.p.uid, contacts) : null;
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-1 flex items-center gap-2 font-medium text-lav-300"><Search className="h-4 w-4" />Find a member</h2>
      <p className="mb-3 text-sm text-ink-soft">Enter someone’s exact username. Only approved Kizuna members can be found.</p>
      <form onSubmit={search} className="flex gap-2"><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Username to find" autoCapitalize="none" spellCheck={false} placeholder="@username" className={input} /><button disabled={busy || !q.trim()} className="rounded-xl bg-lav-500 px-4 text-sm font-medium text-white disabled:opacity-50">{busy ? "…" : "Search"}</button></form>
      {err && <p role="alert" className="mt-2 text-sm text-busy">{err}</p>}
      {res?.none && <p role="status" className="mt-3 text-sm text-ink-soft">No member has that username.</p>}
      {res?.self && <p role="status" className="mt-3 text-sm text-ink-soft">That’s you — you can’t add yourself.</p>}
      {res?.p && (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-lav-400/20 p-3">
          <button type="button" onClick={() => setOpen(res.p!)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Open ${res.p.username}’s profile`}><Avatar size={44} spec={res.p.avatar} /><span className="min-w-0"><span className="block truncate font-medium">{res.p.username}</span><span className="text-sm text-ink-soft">@{res.p.handle}</span></span></button>
          <RequestButton uid={uid} other={res.p} rel={rel!} />
        </div>)}
      {open && <ProfileModal uid={uid} p={open} contacts={contacts} onClose={() => setOpen(null)} onMessage={onMessage} />}
    </section>
  );
}

function RequestButton({ uid, other, rel }: { uid: string; other: Profile; rel: ReturnType<typeof relation> }) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); toast(ok, "success"); } catch (e) { toast(e instanceof Error && !("code" in e) ? e.message : "That didn’t go through. Try again.", "error"); } finally { setBusy(false); } };
  const base = "flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium disabled:opacity-60";
  if (rel.kind === "contact") return <span className="flex items-center gap-1.5 text-sm text-ok"><UserCheck className="h-4 w-4" />Contact</span>;
  if (rel.kind === "sent") return <span className="text-sm text-ink-mute">Request sent</span>;
  if (rel.kind === "declined") return <span className="text-sm text-ink-mute">{rel.c.from === uid ? "Request declined" : "You declined"}</span>;
  if (rel.kind === "incoming") return <span className="flex gap-2"><button disabled={busy} className={`${base} bg-lav-500 text-white`} onClick={() => void run(() => respondToRequest(rel.c.id, "accepted"), `You and ${other.username} are now contacts`)}>Accept</button><button disabled={busy} className={`${base} border border-lav-400/30`} onClick={() => void run(() => respondToRequest(rel.c.id, "declined"), "Request declined")}>Decline</button></span>;
  return <button disabled={busy} className={`${base} bg-lav-500 text-white`} onClick={() => void run(() => sendRequest(uid, other.uid), `Request sent to ${other.username}`)}><UserPlus className="h-4 w-4" />Add contact</button>;
}

function ProfileModal({ uid, p, contacts, onClose, onMessage }: { uid: string; p: Profile; contacts: Contact[]; onClose(): void; onMessage(p: Profile): void }) {
  const rel = relation(uid, p.uid, contacts);
  return (
    <Modal title="Profile" onClose={onClose}>
      <div className="flex flex-col items-center gap-2 py-2 text-center">
        <Avatar size={96} spec={p.avatar} /><p className="text-xl font-semibold">{p.username}</p>{p.handle && <p className="text-ink-soft">@{p.handle}</p>}
        <p className="text-xs uppercase tracking-wide text-ink-mute">{p.role}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2"><RequestButton uid={uid} other={p} rel={rel} />
          <button className="flex items-center gap-1.5 rounded-xl border border-lav-400/30 px-3 py-2 text-sm" onClick={() => { onClose(); onMessage(p); }}><MessageCircle className="h-4 w-4" />Message</button></div>
      </div>
    </Modal>
  );
}

function ContactList({ uid, contacts, byUid, onMessage }: { uid: string; contacts: Contact[]; byUid: Map<string, Profile>; onMessage(p: Profile): void }) {
  const [open, setOpen] = useState<Profile | null>(null);
  const other = (c: Contact) => byUid.get(c.from === uid ? c.to : c.from);
  const incoming = contacts.filter((c) => c.status === "pending" && c.to === uid);
  const sent = contacts.filter((c) => c.status === "pending" && c.from === uid);
  const friends = contacts.filter((c) => c.status === "accepted");
  if (!contacts.length) return null;
  const Row = ({ c, children }: { c: Contact; children: React.ReactNode }) => { const p = other(c); return p ? (
    <li className="flex items-center gap-3"><button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpen(p)}><Avatar size={36} spec={p.avatar} /><span className="min-w-0"><span className="block truncate font-medium">{p.username}</span>{p.handle && <span className="text-xs text-ink-soft">@{p.handle}</span>}</span></button>{children}</li>) : null; };
  const btn = "btn-icon h-9 w-9";
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-3 flex items-center gap-2 font-medium text-lav-300"><UserCheck className="h-4 w-4" />Contacts</h2>
      {incoming.length > 0 && <><p className="mb-1.5 text-xs uppercase tracking-wide text-ink-mute">Requests for you</p><ul className="mb-4 space-y-2">{incoming.map((c) => <Row key={c.id} c={c}>
        <button aria-label="Accept" className={`${btn} !bg-lav-500 text-white`} onClick={() => void respondToRequest(c.id, "accepted").then(() => toast("Contact added", "success"), () => toast("Couldn’t accept. Try again.", "error"))}><Check className="h-4 w-4" /></button>
        <button aria-label="Decline" className={btn} onClick={() => void respondToRequest(c.id, "declined").then(() => toast("Request declined", "info"), () => toast("Couldn’t decline. Try again.", "error"))}><X className="h-4 w-4" /></button></Row>)}</ul></>}
      {sent.length > 0 && <><p className="mb-1.5 text-xs uppercase tracking-wide text-ink-mute">Waiting for a reply</p><ul className="mb-4 space-y-2">{sent.map((c) => <Row key={c.id} c={c}><button className="text-sm text-ink-soft underline-offset-2 hover:underline" onClick={() => void removeContact(c.id)}>Cancel</button></Row>)}</ul></>}
      {friends.length > 0 && <><p className="mb-1.5 text-xs uppercase tracking-wide text-ink-mute">Your contacts</p><ul className="space-y-2">{friends.map((c) => <Row key={c.id} c={c}>
        <button aria-label="Message" className={btn} onClick={() => { const p = other(c); if (p) onMessage(p); }}><MessageCircle className="h-4 w-4" /></button>
        <button className="text-sm text-ink-soft underline-offset-2 hover:underline" onClick={() => { if (confirm("Remove this contact?")) void removeContact(c.id); }}>Remove</button></Row>)}</ul></>}
      {open && <ProfileModal uid={uid} p={open} contacts={contacts} onClose={() => setOpen(null)} onMessage={onMessage} />}
    </section>
  );
}
