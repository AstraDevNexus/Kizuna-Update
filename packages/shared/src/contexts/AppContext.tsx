import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Chat, Focus, FocusMode, Member, Message, PresenceStatus, ReplyRef, ThemeName } from "../types";
import { ME, demoChats, demoMembers, demoMessages } from "../data/demo";
import { encryptFile } from "../crypto/files";
import * as chatSvc from "../services/chat";
import { isPresenceConfigured } from "../services/firebase";
import { getPlatform } from "../services/platform";
import { DEFAULT_PREFS, loadPrefs, refreshPush, savePrefs, thisDeviceToken, type NotifPrefs } from "../services/push";
import { startPresence, watchPresence, type PresenceEntry } from "../services/presence";
import { compressImage, uploadToCloudinary, validateFile } from "../services/uploads";
import { removeMember as removeMemberSvc, setMemberRole as setMemberRoleSvc } from "../services/members";

export interface LiveSession { meId: string; isOwner: boolean; members: Member[] }
export type PreviewMode = "hidden" | "sender" | "full";

interface AppState {
  /** true = real signed-in session (no fake data); false = local demo */
  isLive: boolean;
  me: Member; members: Member[]; chats: Chat[]; messages: Message[];
  theme: ThemeName; setTheme(t: ThemeName): void;
  setMyStatus(s: PresenceStatus): void;
  customStatus: string; setCustomStatus(s: string): void;
  ghost: boolean; setGhost(g: boolean): void;
  presenceOk: boolean;
  /** my current focus session (shown to others as Studying / Working / Gaming / Break) */
  focus: Focus | null;
  startFocus(mode: FocusMode, o?: { label?: string; minutes?: number }): void;
  endFocus(): void;
  notifyPreview: PreviewMode; setNotifyPreview(p: PreviewMode): void;
  /** the person's notification choices (also read by the push sender) */
  prefs: NotifPrefs; updatePrefs(p: Partial<NotifPrefs>): Promise<void>; isMuted(chatId: string): boolean; toggleMute(chatId: string): Promise<void>;
  error: string; clearError(): void;
  send(chatId: string, text: string, o?: { replyTo?: Message }): Promise<void>;
  sendFile(chatId: string, file: File, kind: "image" | "file", onProgress?: (pct: number) => void): Promise<void>;
  /** send a GIF from the personal collection (no re-upload) */
  sendGif(chatId: string, g: { name: string; url: string; size: number }): Promise<void>;
  edit(m: Message, text: string): Promise<void>;
  remove(m: Message): Promise<void>;
  react(m: Message, emoji: string): Promise<void>;
  /** group settings (owner/admin) and roles (owner) */
  updateGroup(chatId: string, p: { title: string; description?: string; photo?: File | null; onProgress?: (n: number) => void }): Promise<void>;
  /** create a custom group (you become its owner); resolves to the new chat id */
  createGroup(p: { title: string; description?: string; photo?: File | null; memberIds: string[]; onProgress?: (n: number) => void }): Promise<string>;
  setGroupMembers(chatId: string, memberIds: string[]): Promise<void>;
  leaveGroup(chatId: string): Promise<void>;
  deleteGroup(chatId: string): Promise<void>;
  setMemberRole(id: string, role: "member" | "admin"): Promise<void>;
  removeMember(id: string): Promise<void>;
  pin(m: Message): Promise<void>;
  unpin(m: Message): Promise<void>;
  markRead(chatId: string): void;
  togglePin(chatId: string): void;
  openDirect(memberId: string): string;
  memberById(id: string): Member | undefined;
  setActiveChat(id: string | null): void;
  /** ticks every 30 s so expired messages disappear without a reload */
  now: number;
  keep(m: Message): Promise<void>;
  unkeep(m: Message): Promise<void>;
  setDisappear(chatId: string, seconds: number): Promise<void>;
  canSetTimer(chatId: string): boolean;
}
const Ctx = createContext<AppState | null>(null);
export const useApp = () => { const c = useContext(Ctx); if (!c) throw new Error("AppProvider missing"); return c; };

function usePersisted<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(key); return s === null ? init : (JSON.parse(s) as T); } catch { return init; } });
  const set = useCallback((n: T) => { setV(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* storage full/blocked */ } }, [key]);
  return [v, set] as const;
}

const replySnippet = (m: Message) => (m.deleted ? "Message deleted" : m.text || (m.attachment?.kind === "image" ? "📷 Photo" : `📎 ${m.attachment?.name ?? "Attachment"}`)).slice(0, 140);
const toRef = (m: Message): ReplyRef => ({ id: m.id, senderId: m.senderId, text: replySnippet(m) });

export function AppProvider({ children, live }: { children: ReactNode; live?: LiveSession }) {
  const meId = live?.meId ?? ME;
  const [theme, setThemeState] = useState<ThemeName>(() => (localStorage.getItem("kizuna.theme") as ThemeName) || "midnight");
  const [myStatus, setMyStatusP] = usePersisted<PresenceStatus>("kizuna.status", "available");
  const [customStatus, setCustomStatus] = usePersisted<string>("kizuna.custom", "");
  const [ghost, setGhost] = usePersisted<boolean>("kizuna.ghost", false);
  const [notifyPreview, setNotifyPreviewLocal] = usePersisted<PreviewMode>("kizuna.preview", "hidden");
  const [prefs, setPrefs] = useState<NotifPrefs>(DEFAULT_PREFS);
  const [focus, setFocusP] = usePersisted<Focus | null>("kizuna.focus", null);
  const [pins, setPins] = usePersisted<string[]>("kizuna.pins", []);
  const [error, setError] = useState("");

  // demo data
  const [demoMembersState, setDemoMembers] = useState(demoMembers);
  const [demoChatsState, setDemoChats] = useState(demoChats);
  const [demoMsgs, setDemoMsgs] = useState(demoMessages);

  // live data
  const [liveChats, setLiveChats] = useState<Chat[]>([]);
  const [optimistic, setOptimistic] = useState<Chat[]>([]);
  const [presence, setPresence] = useState<Record<string, PresenceEntry>>({});
  const [presenceOk, setPresenceOk] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  const [liveMsgs, setLiveMsgs] = useState<Message[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const pendingCreate = useRef(new Map<string, Promise<unknown>>());
  const marking = useRef(new Set<string>());
  const activeRef = useRef<string | null>(null); activeRef.current = active;
  const latestPresence = useRef({ status: myStatus, custom: customStatus, ghost, focus }); latestPresence.current = { status: myStatus, custom: customStatus, ghost, focus };
  const presenceCtl = useRef<ReturnType<typeof startPresence> | null>(null);
  const startedAt = useRef(Date.now());
  const seenAt = useRef<Record<string, number>>({});

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const setTheme = useCallback((t: ThemeName) => { localStorage.setItem("kizuna.theme", t); setThemeState(t); }, []);

  // ---- members ----
  const members = useMemo<Member[]>(() => {
    if (!live) return demoMembersState.map((m) => (m.id === ME ? { ...m, focus: focus ?? undefined } : m));
    return live.members.map((m) => {
      if (m.id === meId) return { ...m, status: myStatus, customStatus: customStatus || undefined, focus: focus ?? undefined };
      const p = presence[m.id]; const on = p?.state === "online";
      return { ...m, status: on ? (p.status ?? "available") : "offline", customStatus: on ? p.custom : undefined, focus: on ? p.focus : undefined, lastSeen: typeof p?.lastChanged === "number" ? p.lastChanged : undefined };
    });
  }, [live, meId, myStatus, customStatus, focus, presence, demoMembersState]);
  const memberById = useCallback((id: string) => members.find((m) => m.id === id), [members]);

  // ---- chats (live) ----
  useEffect(() => {
    if (!live) return;
    return chatSvc.watchChats(meId, setLiveChats, () => setError("Couldn't load conversations. Check your connection."));
  }, [live, meId]);

  const chats = useMemo<Chat[]>(() => {
    const raw = live ? [...liveChats, ...optimistic.filter((o) => !liveChats.some((c) => c.id === o.id))] : demoChatsState;
    return raw.map((c) => ({ ...c, title: c.kind === "direct" && c.peerId ? members.find((m) => m.id === c.peerId)?.name ?? c.title : c.title, memberIds: c.legacyAll && live ? members.map((m) => m.id) : c.memberIds, pinned: pins.includes(c.id) }));
  }, [live, liveChats, optimistic, demoChatsState, members, pins]);
  const chatsRef = useRef(chats); chatsRef.current = chats;

  // ---- messages: the whole conversation, in real time (no "load more") ----
  useEffect(() => {
    setLiveMsgs([]);
    if (!live || !active) return;
    return chatSvc.watchAll(active, setLiveMsgs, () => setError("Couldn't load messages. Check your connection."), meId);
  }, [live, active]);

  // Expired, un-saved messages vanish from view immediately; the sweep below removes them from the database.
  const gone = (m: Message) => !!m.expiresAt && !m.kept && m.expiresAt <= now;
  const messages = useMemo(() => (live ? liveMsgs.filter((m) => m.chatId === active) : demoMsgs).filter((m) => !gone(m)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live, liveMsgs, active, demoMsgs, now]);
  useEffect(() => { if (!live) setDemoMsgs((ms) => (ms.some(gone) ? ms.filter((m) => !gone(m)) : ms)); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, now]);

  // Sweep expired messages out of Firestore (any member's app can do it; the rules only permit deleting after expiry).
  const chatIdsKey = liveChats.map((c) => c.id).sort().join(",");
  useEffect(() => {
    if (!live || !chatIdsKey) return;
    const ids = new Set(chatIdsKey.split(","));
    const run = () => { for (const c of chatsRef.current) if (ids.has(c.id)) chatSvc.sweepExpired(c).catch(() => {}); };
    run(); const t = setInterval(run, 5 * 60_000);
    return () => clearInterval(t);
  }, [live, chatIdsKey]);

  // ---- presence (Realtime Database) ----
  useEffect(() => {
    if (!live) return;
    if (!isPresenceConfigured) { setPresenceOk(false); return; }
    const ctl = startPresence(meId, () => latestPresence.current); presenceCtl.current = ctl;
    const off = watchPresence((m) => { setPresence(m); setPresenceOk(true); }, () => setPresenceOk(false));
    return () => { ctl.stop(); off(); presenceCtl.current = null; };
  }, [live, meId]);
  useEffect(() => { presenceCtl.current?.refresh(); }, [myStatus, customStatus, ghost, focus]);

  useEffect(() => { if (live) void getPlatform().prepareNotifications?.(); }, [live]);
  // Notification choices live in Firestore so the push sender honours them on every device.
  useEffect(() => {
    if (!live) return; let dead = false;
    void loadPrefs(meId).then((p) => { if (!dead) { setPrefs(p); setNotifyPreviewLocal(p.preview); } }).catch(() => {});
    void refreshPush(meId);
    return () => { dead = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, meId]);
  const updatePrefs = useCallback(async (patch: Partial<NotifPrefs>) => {
    const next = { ...prefs, ...patch }; setPrefs(next); if (patch.preview) setNotifyPreviewLocal(patch.preview);
    if (live) await savePrefs(meId, next);
  }, [prefs, live, meId, setNotifyPreviewLocal]);
  const setNotifyPreview = useCallback((p: PreviewMode) => { void updatePrefs({ preview: p }).catch(() => {}); }, [updatePrefs]);
  const isMuted = useCallback((chatId: string) => prefs.muted[chatId] === true, [prefs.muted]);
  const toggleMute = useCallback((chatId: string) => updatePrefs({ muted: { ...prefs.muted, [chatId]: !(prefs.muted[chatId] === true) } }), [prefs.muted, updatePrefs]);

  // ---- native notifications for new messages (privacy-friendly previews) ----
  useEffect(() => {
    if (!live) return;
    for (const c of liveChats) {
      const lm = c.lastMessage; if (!lm) continue;
      const prev = seenAt.current[c.id] ?? 0;
      if (lm.at <= Math.max(prev, startedAt.current)) { seenAt.current[c.id] = Math.max(prev, lm.at); continue; }
      seenAt.current[c.id] = lm.at;
      if (lm.senderId === meId || (!document.hidden && activeRef.current === c.id)) continue;
      // Respect the person's choices, and don't double up when this device already receives remote push.
      if (!prefs.enabled || prefs.muted[c.id] === true || (c.kind === "group" || c.legacyAll ? !prefs.groups : !prefs.messages) || thisDeviceToken()) continue;
      const who = members.find((m) => m.id === lm.senderId)?.name ?? "Someone";
      getPlatform().notify?.("Kizuna", notifyPreview === "full" ? `${who}: ${lm.text}` : notifyPreview === "sender" ? `${who} sent a message` : "New message", { path: `/chats/${c.id}` });
    }
  }, [live, liveChats, meId, members, notifyPreview, prefs]);

  // ---- actions ----
  const othersOf = (chat: Chat) => chat.memberIds.filter((id) => id !== meId);

  const send = useCallback<AppState["send"]>(async (chatId, text, o) => {
    const clean = text.trim(); if (!clean) return;
    const replyTo = o?.replyTo ? toRef(o.replyTo) : undefined;
    const chat = chatsRef.current.find((c) => c.id === chatId); if (!chat) return;
    const expiresAfter = chat.disappearAfter || undefined;
    if (!live) { setDemoMsgs((ms) => [...ms, { id: crypto.randomUUID(), chatId, senderId: meId, text: clean, at: Date.now(), replyTo, expiresAt: expiresAfter ? Date.now() + expiresAfter * 1000 : undefined }]); return; }
    await pendingCreate.current.get(chatId);
    const r = await chatSvc.sendMessage(chatId, meId, othersOf(chat), clean, { replyTo, expiresAfter, ...(chat.e2ee ? { encryptFor: { id: chat.id, memberIds: chat.memberIds } } : {}) });
    if (r?.skipped) setError(`Sent. ${r.skipped} device${r.skipped === 1 ? "" : "s"} in this chat aren’t verified, so ${r.skipped === 1 ? "it" : "they"} can’t read it. Verify in Settings → Encryption & devices.`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, meId, members]);

  const sendFile = useCallback<AppState["sendFile"]>(async (chatId, file, kind, onProgress) => {
    validateFile(file, kind);
    const chat = chatsRef.current.find((c) => c.id === chatId); if (!chat) return;

    const expiresAfter = chat.disappearAfter || undefined;
    if (!live) { setDemoMsgs((ms) => [...ms, { id: crypto.randomUUID(), chatId, senderId: meId, text: "", at: Date.now(), attachment: { kind, name: file.name, url: URL.createObjectURL(file), size: file.size }, expiresAt: expiresAfter ? Date.now() + expiresAfter * 1000 : undefined }]); return; }
    const body = kind === "image" ? await compressImage(file) : file;
    if (chat.e2ee) {
      // Encrypt on this device first; storage only ever receives random-looking bytes. The key travels inside the encrypted message.
      const enc = await encryptFile(new Uint8Array(await body.arrayBuffer()));
      const up = await uploadToCloudinary(new Blob([enc.data as BlobPart], { type: "application/octet-stream" }), "encrypted.bin", onProgress);
      await pendingCreate.current.get(chatId);
      await chatSvc.sendMessage(chatId, meId, othersOf(chat), "", { attachment: { kind, name: file.name, url: up.url, size: file.size, mime: file.type, key: enc.key }, expiresAfter, encryptFor: { id: chat.id, memberIds: chat.memberIds } });
      return;
    }
    const up = await uploadToCloudinary(body, file.name, onProgress);
    await pendingCreate.current.get(chatId);
    await chatSvc.sendMessage(chatId, meId, othersOf(chat), "", { attachment: { kind, name: file.name, url: up.url, size: up.bytes, mime: file.type }, expiresAfter });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, meId, members]);

  const sendGif = useCallback<AppState["sendGif"]>(async (chatId, g) => {
    const chat = chatsRef.current.find((c) => c.id === chatId); if (!chat) return;
    if (chat.e2ee) throw new Error("GIFs aren’t available in encrypted chats yet.");
    const expiresAfter = chat.disappearAfter || undefined;
    if (!live) { setDemoMsgs((ms) => [...ms, { id: crypto.randomUUID(), chatId, senderId: meId, text: "", at: Date.now(), attachment: { kind: "image", name: g.name, url: g.url, size: g.size, mime: "image/gif" }, expiresAt: expiresAfter ? Date.now() + expiresAfter * 1000 : undefined }]); return; }
    await pendingCreate.current.get(chatId);
    await chatSvc.sendMessage(chatId, meId, othersOf(chat), "", { attachment: { kind: "image", name: g.name, url: g.url, size: g.size, mime: "image/gif" }, expiresAfter });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, meId, members]);

  const edit = useCallback<AppState["edit"]>(async (m, text) => {
    const t = text.trim(); if (!t || m.senderId !== meId) return;
    if (!live) { setDemoMsgs((ms) => ms.map((x) => (x.id === m.id ? { ...x, text: t, edited: true } : x))); return; }
    const chat = chatsRef.current.find((c) => c.id === m.chatId);
    if (chat && (chat.e2ee || m.encrypted)) { await chatSvc.sendEncEvent(chat, meId, { t: "edit", target: m.id, text: t }); return; }
    if (chat) await chatSvc.editMessage(chat, m.id, t);
  }, [live, meId]);

  const remove = useCallback<AppState["remove"]>(async (m) => {
    if (m.senderId !== meId) return;
    if (!live) { setDemoMsgs((ms) => ms.map((x) => (x.id === m.id ? { ...x, deleted: true, text: "", attachment: undefined } : x))); return; }
    const chat = chatsRef.current.find((c) => c.id === m.chatId); if (chat) await chatSvc.deleteMessage(chat, m.id);
  }, [live, meId]);

  const react = useCallback<AppState["react"]>(async (m, emoji) => {
    const mine = Object.entries(m.reactions ?? {}).find(([, who]) => who.includes(meId))?.[0];
    const next = mine === emoji ? null : emoji; // one reaction per person; tap again to remove
    if (!live) {
      setDemoMsgs((ms) => ms.map((x) => {
        if (x.id !== m.id) return x;
        const r: Record<string, string[]> = {};
        for (const [e, who] of Object.entries(x.reactions ?? {})) { const w = who.filter((u) => u !== meId); if (w.length) r[e] = w; }
        if (next) r[next] = [...(r[next] ?? []), meId];
        return { ...x, reactions: r };
      }));
      return;
    }
    if (m.encrypted) { const chat = chatsRef.current.find((c) => c.id === m.chatId); if (chat) await chatSvc.sendEncEvent(chat, meId, { t: "react", target: m.id, emoji: next }); return; }
    await chatSvc.reactTo(m.chatId, m.id, meId, next);
  }, [live, meId]);

  const keep = useCallback<AppState["keep"]>(async (m) => {
    if (!live) { setDemoMsgs((ms) => ms.map((x) => (x.id === m.id ? { ...x, kept: true, keptBy: meId, expiresAt: undefined } : x))); return; }
    const chat = chatsRef.current.find((c) => c.id === m.chatId); if (chat) await chatSvc.keepMessage(chat, m, meId);
  }, [live, meId]);

  const unkeep = useCallback<AppState["unkeep"]>(async (m) => {
    const chat = chatsRef.current.find((c) => c.id === m.chatId); if (!chat) return;
    if (!live) { setDemoMsgs((ms) => ms.map((x) => (x.id === m.id ? { ...x, kept: false, keptBy: undefined, expiresAt: chat.disappearAfter ? Date.now() + chat.disappearAfter * 1000 : undefined } : x))); return; }
    await chatSvc.unkeepMessage(chat, m);
  }, [live]);

  const canSetTimer = useCallback((chatId: string) => {
    const c = chatsRef.current.find((x) => x.id === chatId); if (!c) return false;
    if (!live || c.kind === "direct") return true;
    if (!c.legacyAll) return c.ownerId === meId;
    const role = members.find((m) => m.id === meId)?.role; return role === "owner" || role === "admin";
  }, [live, members, meId]);

  const setDisappear = useCallback<AppState["setDisappear"]>(async (chatId, seconds) => {
    if (!canSetTimer(chatId)) return;
    if (!live) { setDemoChats((cs) => cs.map((c) => (c.id === chatId ? { ...c, disappearAfter: seconds } : c))); return; }
    await chatSvc.setDisappear(chatId, seconds);
  }, [live, canSetTimer]);

  // ---- group management & pins ----
  const uploadGroupPhoto = useCallback(async (photo: File, onProgress?: (n: number) => void) => {
    validateFile(photo, "image");
    return live ? (await uploadToCloudinary(await compressImage(photo), photo.name, onProgress)).url : URL.createObjectURL(photo);
  }, [live]);
  const updateGroup = useCallback<AppState["updateGroup"]>(async (chatId, p) => {
    const title = p.title.trim(); if (!title) throw new Error("The group needs a name.");
    let photoUrl: string | null | undefined;
    if (p.photo) photoUrl = await uploadGroupPhoto(p.photo, p.onProgress); else if (p.photo === null) photoUrl = null;
    if (live) return chatSvc.updateGroup(chatId, { title, description: p.description, photoUrl });
    setDemoChats((cs) => cs.map((c) => (c.id === chatId ? { ...c, title, description: p.description?.trim() || undefined, ...(photoUrl === null ? { photoUrl: undefined } : photoUrl ? { photoUrl } : {}) } : c)));
  }, [live, uploadGroupPhoto]);
  const createGroup = useCallback<AppState["createGroup"]>(async (p) => {
    const title = p.title.trim(); if (!title) throw new Error("Give the group a name.");
    if (title.length > 60) throw new Error("Group names can be up to 60 characters.");
    const ids = [...new Set(p.memberIds.filter((id) => id !== meId))];
    if (!ids.length) throw new Error("Pick at least one member to add.");
    if (ids.length + 1 > chatSvc.MAX_GROUP_MEMBERS) throw new Error(`A group can have up to ${chatSvc.MAX_GROUP_MEMBERS} people.`);
    const photoUrl = p.photo ? await uploadGroupPhoto(p.photo, p.onProgress) : undefined;
    if (live) return chatSvc.createGroup({ title, description: p.description, photoUrl, ownerId: meId, memberIds: ids });
    const id = `grp-${crypto.randomUUID().slice(0, 8)}`;
    setDemoChats((cs) => [...cs, { id, kind: "group", title, description: p.description?.trim() || undefined, photoUrl, ownerId: meId, memberIds: [meId, ...ids], unread: 0 }]);
    return id;
  }, [live, meId, uploadGroupPhoto]);
  const setGroupMembers = useCallback<AppState["setGroupMembers"]>(async (chatId, ids) => {
    if (live) return chatSvc.setGroupMembers(chatId, ids);
    setDemoChats((cs) => cs.map((c) => (c.id === chatId ? { ...c, memberIds: ids } : c)));
  }, [live]);
  const leaveGroup = useCallback<AppState["leaveGroup"]>(async (chatId) => {
    const c = chatsRef.current.find((x) => x.id === chatId); if (!c) return;
    if (live) return chatSvc.leaveGroup(c, meId);
    setDemoChats((cs) => cs.filter((x) => x.id !== chatId));
  }, [live, meId]);
  const deleteGroup = useCallback<AppState["deleteGroup"]>(async (chatId) => {
    if (live) return chatSvc.deleteGroup(chatId);
    setDemoChats((cs) => cs.filter((x) => x.id !== chatId));
  }, [live]);
  const setMemberRole = useCallback<AppState["setMemberRole"]>(async (id, role) => {
    if (live) return setMemberRoleSvc(id, role);
    setDemoMembers((ms) => ms.map((m) => (m.id === id ? { ...m, role } : m)));
  }, [live]);
  const removeMember = useCallback<AppState["removeMember"]>(async (id) => {
    if (live) return removeMemberSvc(id);
    setDemoMembers((ms) => ms.filter((m) => m.id !== id));
    setDemoChats((cs) => cs.map((c) => ({ ...c, memberIds: c.memberIds.filter((x) => x !== id) })).filter((c) => c.peerId !== id));
  }, [live]);
  const pin = useCallback<AppState["pin"]>(async (m) => {
    if (live) return chatSvc.pinMessage(m.chatId, m.id);
    setDemoChats((cs) => cs.map((c) => (c.id === m.chatId ? { ...c, pins: [...new Set([...(c.pins ?? []), m.id])].slice(-3) } : c)));
  }, [live]);
  const unpin = useCallback<AppState["unpin"]>(async (m) => {
    if (live) return chatSvc.unpinMessage(m.chatId, m.id);
    setDemoChats((cs) => cs.map((c) => (c.id === m.chatId ? { ...c, pins: (c.pins ?? []).filter((x) => x !== m.id) } : c)));
  }, [live]);

  const markRead = useCallback((chatId: string) => {
    const c = chatsRef.current.find((x) => x.id === chatId); if (!c || !c.unread) return;
    if (!live) { setDemoChats((cs) => cs.map((x) => (x.id === chatId ? { ...x, unread: 0 } : x))); return; }
    if (marking.current.has(chatId)) return;
    marking.current.add(chatId);
    chatSvc.markChatRead(chatId, meId).catch(() => {}).finally(() => marking.current.delete(chatId));
  }, [live, meId]);

  const togglePin = useCallback((id: string) => setPins(pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id]), [pins, setPins]);

  const openDirect = useCallback((memberId: string) => {
    if (!live) {
      const existing = demoChatsState.find((c) => c.peerId === memberId);
      if (existing) return existing.id;
      const id = `dm-${memberId}`;
      setDemoChats((cs) => [...cs, { id, kind: "direct", title: demoMembersState.find((m) => m.id === memberId)?.name ?? "Chat", memberIds: [ME, memberId], peerId: memberId, unread: 0 }]);
      return id;
    }
    const id = chatSvc.dmId(meId, memberId);
    if (!chatsRef.current.some((c) => c.id === id)) {
      setOptimistic((o) => [...o, { id, kind: "direct", title: "", memberIds: [meId, memberId].sort(), peerId: memberId, unread: 0 }]);
      pendingCreate.current.set(id, chatSvc.getOrCreateDm(meId, memberId).catch(() => setError("Couldn't start that conversation.")));
    }
    return id;
  }, [live, meId, demoChatsState, demoMembersState]);

  const setMyStatus = useCallback((s: PresenceStatus) => {
    if (live) setMyStatusP(s); else setDemoMembers((ms) => ms.map((m) => (m.id === ME ? { ...m, status: s } : m)));
  }, [live, setMyStatusP]);

  // ---- Focus Room ----
  const FOCUS_STATUS: Record<FocusMode, PresenceStatus> = { studying: "studying", working: "busy", gaming: "gaming", break: "away" };
  const startFocus = useCallback<AppState["startFocus"]>((mode, o) => {
    const t = Date.now();
    setFocusP({ mode, startedAt: t, ...(o?.minutes ? { until: t + o.minutes * 60_000 } : {}), ...(o?.label?.trim() ? { label: o.label.trim().slice(0, 40) } : {}) });
    setMyStatus(FOCUS_STATUS[mode]); // keeps the status dot consistent with what you're doing
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setFocusP, setMyStatus]);
  const endFocus = useCallback(() => { setFocusP(null); setMyStatus("available"); }, [setFocusP, setMyStatus]);
  useEffect(() => { // timed sessions finish on their own
    if (focus?.until && now >= focus.until) { endFocus(); getPlatform().notify?.("Kizuna", "Focus session finished", { path: "/focus" }); }
  }, [focus, now, endFocus]);

  const value = useMemo<AppState>(() => ({
    isLive: !!live, me: members.find((m) => m.id === meId) ?? members[0], members, chats, messages, theme, setTheme, setMyStatus,
    customStatus, setCustomStatus, ghost, setGhost, presenceOk, notifyPreview, setNotifyPreview, prefs, updatePrefs, isMuted, toggleMute, focus, startFocus, endFocus,
    error, clearError: () => setError(""),
    send, sendFile, sendGif, edit, remove, react, updateGroup, createGroup, setGroupMembers, leaveGroup, deleteGroup, setMemberRole, removeMember, pin, unpin, markRead, togglePin, openDirect, memberById,
    setActiveChat: setActive, now, keep, unkeep, setDisappear, canSetTimer,
  }), [live, members, meId, chats, messages, theme, setTheme, setMyStatus, customStatus, setCustomStatus, ghost, setGhost, presenceOk, notifyPreview, setNotifyPreview, prefs, updatePrefs, isMuted, toggleMute, focus, startFocus, endFocus, error,
       send, sendFile, sendGif, edit, remove, react, updateGroup, createGroup, setGroupMembers, leaveGroup, deleteGroup, setMemberRole, removeMember, pin, unpin, markRead, togglePin, openDirect, memberById, now, keep, unkeep, setDisappear, canSetTimer]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
