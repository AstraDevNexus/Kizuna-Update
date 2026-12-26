import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { callApi, callsConfigured, CallError, watchCall, watchInvites, type CallJoin, type CallScope, type CallType, type Invite } from "../services/calls";
import { checkMedia, joinRoom, type Session, type SessionState } from "../services/liveCall";
import { getPlatform } from "../services/platform";
import { playTone } from "../services/sounds";
import { useApp } from "./AppContext";
import { toast } from "../components/Toast";

export interface ActiveCall { callId: string; chatId: string; type: CallType; scope: CallScope; title: string; caller: boolean; ringUntil: number; connected: boolean; startedAt: number | null }
interface CallState {
  enabled: boolean;
  active: ActiveCall | null; busy: boolean; incoming: Invite | null; media: SessionState | null; ending: string | null;
  startCall(chatId: string, type: CallType): Promise<void>;
  accept(): Promise<void>; decline(): Promise<void>; hangUp(): Promise<void>;
  setMic(on: boolean): void; setCam(on: boolean): void; switchCamera(): Promise<void>; setSpeaker(on: boolean): void; speakerOn: boolean; setOutput(id: string): Promise<void>;
}
export const CallCtx = createContext<CallState | null>(null);
const Ctx = CallCtx;
export const useCall = () => useContext(Ctx) ?? ({ enabled: false } as unknown as CallState);

export function CallProvider({ children }: { children: ReactNode }) {
  const { me, chats, memberById, isLive } = useApp();
  const [active, setActive] = useState<ActiveCall | null>(null);
  const [busy, setBusy] = useState(false);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [media, setMedia] = useState<SessionState | null>(null);
  const [ending, setEnding] = useState<string | null>(null);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const session = useRef<Session | null>(null); const activeRef = useRef<ActiveCall | null>(null); const busyRef = useRef(false);
  const declined = useRef(new Set<string>());
  const accepting = useRef<string | null>(null); // the invitation this person has just tapped Accept on
  activeRef.current = active;
  const enabled = isLive && callsConfigured;

  // Incoming invitations come from this person's own invitation list (written by the call service, never by other apps).
  useEffect(() => {
    if (!enabled) return;
    return watchInvites(me.id, setInvites, () => setInvites([]));
  }, [enabled, me.id]);
  useEffect(() => { if (!invites.length) return; const t = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(t); }, [invites.length]);
  const incoming = useMemo(() => invites.filter((i) => i.status === "ringing" && i.ringUntil > clock && i.createdBy !== me.id && !declined.current.has(i.callId)).sort((a, b) => b.ringUntil - a.ringUntil)[0] ?? null, [invites, clock, me.id]);

  const titleFor = useCallback((chatId: string, fallback = "Call") => chats.find((c) => c.id === chatId)?.title ?? fallback, [chats]);

  const cleanupMedia = useCallback(async () => {
    const s = session.current; session.current = null; setMedia(null);
    if (s) await s.leave().catch(() => {});
    void getPlatform().callAudio?.end();
  }, []);

  const finish = useCallback(async (reason: string | null, tellServer: boolean) => {
    const a = activeRef.current; if (!a) return;
    activeRef.current = null; setActive(null);
    await cleanupMedia(); // the camera and microphone are released first, whatever the network does next
    if (tellServer) await callApi("leave", { callId: a.callId }).catch(() => {});
    if (reason) { setEnding(reason); setTimeout(() => setEnding((x) => (x === reason ? null : x)), 3500); }
  }, [cleanupMedia]);

  const connect = useCallback(async (j: CallJoin, meta: Omit<ActiveCall, "callId" | "type" | "scope" | "connected" | "startedAt">) => {
    const a: ActiveCall = { ...meta, callId: j.callId, type: j.callType, scope: j.scope, connected: !meta.caller, startedAt: meta.caller ? null : Date.now() };
    activeRef.current = a; setActive(a); setSpeakerOn(j.callType === "video");
    void getPlatform().callAudio?.begin(j.callType === "video");
    try {
      session.current = await joinRoom({ url: j.serverUrl, token: j.token, expiresAt: j.roomExpMs, video: j.callType === "video", onChange: (s) => {
        setMedia(s);
        if ((s.phase === "error" || s.phase === "left") && activeRef.current?.callId === j.callId) void finish(s.error ?? "The call ended.", true);
      } });
    } catch (e) { await finish(null, true); throw e; }
  }, [finish]);

  const startCall = useCallback(async (chatId: string, type: CallType) => {
    if (!enabled || busyRef.current || activeRef.current) return; // a repeated tap can't start a second call
    busyRef.current = true; setBusy(true);
    try {
      const problem = await checkMedia(type === "video");
      if (problem) { toast(problem.message, "error"); return; }
      const j = await callApi<CallJoin>("start", { chatId, callType: type });
      if (j.warn) toast("Call usage is getting close to this month’s safety limit.", "info");
      await connect(j, { chatId, title: titleFor(chatId), caller: true, ringUntil: Date.now() + 45_000 });
    } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t start the call.", "error"); }
    finally { busyRef.current = false; setBusy(false); }
  }, [enabled, connect, titleFor]);

  const accept = useCallback(async () => {
    const inv = incoming; if (!inv || busyRef.current || activeRef.current) return;
    accepting.current = inv.callId; busyRef.current = true; setBusy(true); declined.current.add(inv.callId);
    try {
      const problem = await checkMedia(inv.callType === "video");
      if (problem) { toast(problem.message, "error"); await callApi("decline", { callId: inv.callId }).catch(() => {}); return; }
      const j = await callApi<CallJoin>("join", { callId: inv.callId });
      await connect(j, { chatId: inv.chatId, title: titleFor(inv.chatId, inv.createdByName), caller: false, ringUntil: 0 });
    } catch (e) { toast(e instanceof Error ? e.message : "Couldn’t join the call.", "error"); }
    finally { accepting.current = null; busyRef.current = false; setBusy(false); }
  }, [incoming, connect, titleFor]);

  const decline = useCallback(async () => { const inv = incoming; if (!inv) return; declined.current.add(inv.callId); setClock(Date.now()); await callApi("decline", { callId: inv.callId }).catch(() => {}); }, [incoming]);
  const hangUp = useCallback(async () => { await finish(null, true); }, [finish]);

  // Already in a call (or setting one up)? Tell the other side we're busy instead of ringing twice.
  useEffect(() => { if (incoming && incoming.callId !== accepting.current && !declined.current.has(incoming.callId) && (active || busy)) { declined.current.add(incoming.callId); void callApi("decline", { callId: incoming.callId, reason: "busy" }).catch(() => {}); setClock(Date.now()); } }, [incoming, active, busy]);

  // Ring: a repeating tone and a short vibration, plus a system notice if the app isn't on screen.
  useEffect(() => {
    if (!incoming) return;
    const ring = () => { playTone("bell"); try { navigator.vibrate?.([300, 150, 300]); } catch { /* unsupported */ } };
    ring(); const t = setInterval(ring, 2500);
    if (document.hidden) void getPlatform().notify?.("Kizuna", incoming.callType === "video" ? "Incoming video call" : "Incoming voice call", { path: `/chats/${incoming.chatId}` });
    return () => clearInterval(t);
  }, [incoming?.callId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Watch my call: the caller learns when someone answers; everyone learns when it was ended elsewhere.
  const callId = active?.callId;
  useEffect(() => {
    if (!callId || !enabled) return;
    return watchCall(callId, (c) => {
      const a = activeRef.current; if (!a || a.callId !== callId) return;
      if (c && c.status === "active" && !a.connected) { const n = { ...a, connected: true, startedAt: c.startedAt ?? Date.now() }; activeRef.current = n; setActive(n); }
      if (c && !c.open) void finish(c.status === "missed" ? "No answer." : c.endReason === "declined" ? "Call declined." : c.endReason === "busy" ? "They’re on another call." : c.status === "cancelled" ? null : "Call ended.", false);
    });
  }, [callId, enabled, finish]);

  // Nobody answered: after the ringing window the caller's app tells the server, which checks the time itself and notifies the others.
  useEffect(() => {
    if (!active || !active.caller || active.connected) return;
    const wait = Math.max(0, active.ringUntil - Date.now()) + 1500;
    const t = setTimeout(() => { const a = activeRef.current; if (a && a.callId === active.callId && !a.connected) callApi("timeout", { callId: a.callId }).catch(() => {}); }, wait);
    return () => clearTimeout(t);
  }, [active]);

  // Closing the window or app mid-call: free the devices and tell the server (best effort; the server also closes the room when it expires).
  useEffect(() => {
    const bye = () => { const a = activeRef.current; if (!a) return; void session.current?.leave(); void callApi("leave", { callId: a.callId }, { keepalive: true }).catch(() => {}); };
    window.addEventListener("pagehide", bye); return () => window.removeEventListener("pagehide", bye);
  }, []);
  useEffect(() => () => { void session.current?.leave(); void getPlatform().callAudio?.end(); }, []);

  const value: CallState = {
    enabled, active, busy, incoming, media, ending, startCall, accept, decline, hangUp, speakerOn,
    setMic: (on) => session.current?.setMic(on), setCam: (on) => session.current?.setCam(on),
    switchCamera: async () => { try { await session.current?.cycleCamera(); } catch { toast("Couldn’t switch the camera.", "error"); } },
    setSpeaker: (on) => { setSpeakerOn(on); void getPlatform().callAudio?.setSpeaker(on); },
    setOutput: async (id) => { try { await session.current?.setOutput(id); } catch { toast("Couldn’t switch the speaker.", "error"); } },
  };
  void memberById; void CallError;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
