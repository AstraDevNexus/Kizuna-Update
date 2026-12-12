import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Capsule, CapsuleContent, Chat, Memory, MemoryCollection, Message, SpaceItem } from "../types";
import { useApp } from "./AppContext";
import { demoCapsules, demoCollections, demoMemories, demoSpace } from "../data/demoShared";
import * as capsuleSvc from "../services/capsules";
import * as memSvc from "../services/memories";
import * as spaceSvc from "../services/space";
import { getPlatform } from "../services/platform";
import { compressImage, uploadToCloudinary, validateFile } from "../services/uploads";
import { hash32 } from "../utils/calendar";

export interface Unlocked { key: string; text: string }
interface SharedState {
  memories: Memory[]; collections: MemoryCollection[]; space: SpaceItem[]; capsules: Capsule[];
  canEdit(createdBy: string): boolean;
  addPhotoMemory(file: File, o: { caption?: string; collectionId?: string; takenAt: number }, onProgress?: (p: number) => void): Promise<void>;
  saveMessage(m: Message, chat: Chat): Promise<void>;
  updateMemory(id: string, p: { caption?: string; collectionId?: string; takenAt?: number }): Promise<void>;
  deleteMemory(id: string): Promise<void>;
  createCollection(name: string): Promise<void>; renameCollection(id: string, name: string): Promise<void>; deleteCollection(id: string): Promise<void>;
  createSpace(n: spaceSvc.NewSpace): Promise<void>;
  addSpaceFile(file: File, title: string, onProgress?: (p: number) => void): Promise<void>;
  updateSpace(id: string, p: { title?: string; body?: string; url?: string }): Promise<void>;
  addTodo(listId: string, text: string): Promise<void>; toggleTodo(listId: string, itemId: string, done: boolean): Promise<void>; removeTodo(listId: string, itemId: string): Promise<void>;
  deleteSpace(id: string): Promise<void>;
  createCapsule(c: { title: string; to: string; unlockAt: number; body: string; file?: File }, onProgress?: (p: number) => void): Promise<void>;
  openCapsule(id: string): Promise<CapsuleContent>;
  deleteCapsule(id: string): Promise<void>;
  unlocked: Unlocked[]; dismissUnlocked(key: string): void;
}
const Ctx = createContext<SharedState | null>(null);
export const useShared = () => { const c = useContext(Ctx); if (!c) throw new Error("SharedProvider missing"); return c; };

export function SharedProvider({ children }: { children: ReactNode }) {
  const { isLive, me, now } = useApp();
  const [memories, setMemories] = useState<Memory[]>(() => (isLive ? [] : demoMemories()));
  const [collections, setCollections] = useState<MemoryCollection[]>(() => (isLive ? [] : demoCollections()));
  const [space, setSpace] = useState<SpaceItem[]>(() => (isLive ? [] : demoSpace()));
  const demo = useRef(demoCapsules());
  const [capsules, setCapsules] = useState<Capsule[]>(() => (isLive ? [] : demo.current.capsules));
  const [unlocked, setUnlocked] = useState<Unlocked[]>([]);
  const seen = useRef<Set<string>>(new Set(JSON.parse(localStorage.getItem("kizuna.capsulesSeen") ?? "[]")));

  useEffect(() => {
    if (!isLive) return;
    const off = [memSvc.watchMemories(setMemories, () => {}), memSvc.watchCollections(setCollections, () => {}), spaceSvc.watchSpace(setSpace, () => {}), capsuleSvc.watchCapsules(setCapsules, () => {})];
    return () => off.forEach((f) => f());
  }, [isLive]);

  const canEdit = useCallback((by: string) => !isLive || by === me.id || me.role === "owner" || me.role === "admin", [isLive, me.id, me.role]);
  const id = () => crypto.randomUUID();

  /** Validates, shrinks (photos) and uploads; demo mode just previews locally. */
  const upload = useCallback(async (file: File, kind: "image" | "file", onProgress?: (p: number) => void) => {
    validateFile(file, kind);
    if (!isLive) return { url: URL.createObjectURL(file), bytes: file.size };
    const body = kind === "image" ? await compressImage(file) : file;
    return uploadToCloudinary(body, file.name, onProgress);
  }, [isLive]);

  const value = useMemo<SharedState>(() => ({
    memories, collections, space, capsules, canEdit, unlocked, dismissUnlocked: (k) => setUnlocked((u) => u.filter((x) => x.key !== k)),

    addPhotoMemory: async (file, o, onProgress) => {
      const { url } = await upload(file, "image", onProgress);
      if (isLive) return memSvc.addMemory(me.id, { type: "photo", imageUrl: url, caption: o.caption, collectionId: o.collectionId, takenAt: o.takenAt });
      const mem: Memory = { id: id(), type: "photo", imageUrl: url, caption: o.caption?.trim() || undefined, collectionId: o.collectionId, takenAt: o.takenAt, createdBy: me.id };
      setMemories((ms) => [mem, ...ms].sort((a, b) => b.takenAt - a.takenAt));
    },
    saveMessage: async (m) => {
      const img = m.attachment?.kind === "image" ? m.attachment.url : undefined;
      const text = m.text.trim();
      if (!img && !text) throw new Error("There’s nothing in this message to save.");
      const mem = img
        ? ({ type: "photo", imageUrl: img, caption: text || undefined, takenAt: m.at } as const)
        : ({ type: "message", message: { text: text.slice(0, 1000), senderId: m.senderId, at: m.at }, takenAt: m.at } as const);
      if (isLive) return memSvc.addMemory(me.id, mem);
      setMemories((ms) => [{ id: id(), createdBy: me.id, ...mem }, ...ms].sort((a, b) => b.takenAt - a.takenAt));
    },
    updateMemory: async (mid, p) => {
      if (isLive) return memSvc.updateMemory(mid, p);
      setMemories((ms) => ms.map((x) => (x.id === mid ? { ...x, ...(p.caption !== undefined ? { caption: p.caption.trim() || undefined } : {}), ...("collectionId" in p ? { collectionId: p.collectionId || undefined } : {}), ...(p.takenAt !== undefined ? { takenAt: p.takenAt } : {}) } : x)));
    },
    deleteMemory: async (mid) => { if (isLive) return memSvc.deleteMemory(mid); setMemories((ms) => ms.filter((x) => x.id !== mid)); },
    createCollection: async (name) => { if (isLive) return memSvc.createCollection(me.id, name); setCollections((c) => [...c, { id: id(), name: name.trim(), createdBy: me.id }]); },
    renameCollection: async (cid, name) => { if (isLive) return memSvc.renameCollection(cid, name); setCollections((c) => c.map((x) => (x.id === cid ? { ...x, name: name.trim() } : x))); },
    deleteCollection: async (cid) => { if (isLive) return memSvc.deleteCollection(cid); setCollections((c) => c.filter((x) => x.id !== cid)); setMemories((ms) => ms.map((x) => (x.collectionId === cid ? { ...x, collectionId: undefined } : x))); },

    createSpace: async (n) => {
      if (isLive) return spaceSvc.createSpace(me.id, n);
      setSpace((s) => [{ id: id(), kind: n.kind, title: n.title.trim(), body: n.body, items: n.kind === "todo" ? [] : undefined, url: n.url, fileUrl: n.fileUrl, name: n.name, size: n.size, createdBy: me.id, createdAt: Date.now() }, ...s]);
    },
    addSpaceFile: async (file, title, onProgress) => {
      const { url, bytes } = await upload(file, "file", onProgress);
      const n = { kind: "file" as const, title: title.trim() || file.name, fileUrl: url, name: file.name, size: bytes, mime: file.type };
      if (isLive) return spaceSvc.createSpace(me.id, n);
      setSpace((s) => [{ id: id(), ...n, createdBy: me.id, createdAt: Date.now() }, ...s]);
    },
    updateSpace: async (sid, p) => { if (isLive) return spaceSvc.updateSpace(sid, p); setSpace((s) => s.map((x) => (x.id === sid ? { ...x, ...p, updatedAt: Date.now() } : x))); },
    addTodo: async (lid, text) => {
      const iid = id();
      if (isLive) return spaceSvc.addTodo(lid, iid, text);
      setSpace((s) => s.map((x) => (x.id === lid ? { ...x, items: [...(x.items ?? []), { id: iid, text: text.trim(), done: false, at: Date.now() }] } : x)));
    },
    toggleTodo: async (lid, iid, done) => { if (isLive) return spaceSvc.toggleTodo(lid, iid, done); setSpace((s) => s.map((x) => (x.id === lid ? { ...x, items: x.items?.map((i) => (i.id === iid ? { ...i, done } : i)) } : x))); },
    removeTodo: async (lid, iid) => { if (isLive) return spaceSvc.removeTodo(lid, iid); setSpace((s) => s.map((x) => (x.id === lid ? { ...x, items: x.items?.filter((i) => i.id !== iid) } : x))); },
    deleteSpace: async (sid) => { if (isLive) return spaceSvc.deleteSpace(sid); setSpace((s) => s.filter((x) => x.id !== sid)); },

    createCapsule: async (c, onProgress) => {
      const img = c.file ? (await upload(c.file, "image", onProgress)).url : undefined;
      if (isLive) return capsuleSvc.createCapsule(me.id, { title: c.title, to: c.to, unlockAt: c.unlockAt, body: c.body, imageUrl: img });
      const cid = id(); // demo only: contents are kept in memory (real capsules are sealed by the security rules)
      demo.current.contents[cid] = { body: c.body.trim(), imageUrl: img };
      setCapsules((cs) => [...cs, { id: cid, title: c.title.trim(), to: c.to, unlockAt: c.unlockAt, createdBy: me.id, createdAt: Date.now() }].sort((a, b) => a.unlockAt - b.unlockAt));
    },
    openCapsule: async (cid) => {
      if (isLive) return capsuleSvc.readCapsule(cid);
      const cap = capsules.find((x) => x.id === cid);
      if (!cap || (cap.unlockAt > Date.now() && cap.createdBy !== me.id)) throw Object.assign(new Error("locked"), { code: "permission-denied" });
      return demo.current.contents[cid] ?? { body: "" };
    },
    deleteCapsule: async (cid) => { if (isLive) return capsuleSvc.deleteCapsule(cid); setCapsules((cs) => cs.filter((x) => x.id !== cid)); },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [memories, collections, space, capsules, canEdit, unlocked, isLive, me.id, upload]);

  // Capsules addressed to me (or everyone): OS alarm for the unlock moment (phones), plus an in-app banner when one opens.
  const mine = useMemo(() => capsules.filter((c) => c.to === "everyone" || c.to === me.id), [capsules, me.id]);
  const sig = mine.filter((c) => c.unlockAt > now).map((c) => `${c.id}:${c.unlockAt}`).join(",");
  const mineRef = useRef(mine); mineRef.current = mine;
  useEffect(() => {
    getPlatform().scheduleReminders?.("capsules", mineRef.current.filter((c) => c.unlockAt > Date.now()).slice(0, 20)
      .map((c) => ({ id: hash32("cap:" + c.id), title: "Kizuna", body: "A time capsule has opened", at: c.unlockAt, path: "/memories?tab=capsules" })));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  useEffect(() => {
    const fresh = mine.filter((c) => c.unlockAt <= now && c.unlockAt > now - 10 * 60_000 && !seen.current.has(c.id));
    if (!fresh.length) return;
    for (const c of fresh) { seen.current.add(c.id); setUnlocked((u) => [...u, { key: `cap:${c.id}`, text: "🕰️ A time capsule just opened — see Memories." }]); if (document.hidden && !getPlatform().scheduleReminders) getPlatform().notify?.("Kizuna", "A time capsule has opened", { path: "/memories?tab=capsules" }); }
    try { localStorage.setItem("kizuna.capsulesSeen", JSON.stringify([...seen.current].slice(-100))); } catch { /* ignore */ }
  }, [mine, now]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
