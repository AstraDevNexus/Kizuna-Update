/**
 * The only file that talks to LiveKit's SDK. Kizuna draws its own interface; LiveKit just moves audio/video and manages the network.
 * The SDK is loaded when a call starts, so it adds nothing to normal start-up.
 */
export interface Peer { id: string; userId: string; name: string; local: boolean; micOn: boolean; camOn: boolean; audioTrack: MediaStreamTrack | null; videoTrack: MediaStreamTrack | null }
export type Phase = "joining" | "joined" | "reconnecting" | "left" | "error";
export interface MediaProblem { kind: "permission" | "no-device" | "in-use" | "other"; message: string }
export interface SessionState { phase: Phase; peers: Peer[]; speakerId: string | null; micOn: boolean; camOn: boolean; cameras: number; outputs: { id: string; label: string }[]; outputId: string; problem: MediaProblem | null; error: string | null }
export interface Session { state(): SessionState; setMic(on: boolean): void; setCam(on: boolean): void; cycleCamera(): Promise<void>; setOutput(id: string): Promise<void>; leave(): Promise<void> }

const problemOf = (e: unknown): MediaProblem => {
  const x = e as { name?: string; message?: string } | undefined;
  const t = x?.name ?? ""; const m = x?.message ?? String(e ?? "");
  if (t === "NotAllowedError" || /permission|denied|notallowed/i.test(m)) return { kind: "permission", message: "Kizuna can’t use your microphone or camera. Allow access in your device or browser settings, then try again." };
  if (t === "NotFoundError" || /notfound|not found|no (camera|microphone)/i.test(m)) return { kind: "no-device", message: "No microphone or camera was found on this device." };
  if (t === "NotReadableError" || /in use|notreadable/i.test(m)) return { kind: "in-use", message: "Your camera or microphone is being used by another app." };
  return { kind: "other", message: "There was a problem with your camera or microphone." };
};

/** Joins a LiveKit room and reports every change through `onChange`. Audio/video tracks are handed to Kizuna's own UI (CallScreen attaches them). */
export async function joinRoom(o: { url: string; token: string; video: boolean; expiresAt?: number; onChange(s: SessionState): void }): Promise<Session> {
  const LK = await import("livekit-client");
  const { Room, RoomEvent, Track, ConnectionState } = LK;
  if (typeof LK.isBrowserSupported === "function" && !LK.isBrowserSupported()) throw new Error("This device’s browser can’t do calls.");
  let room: InstanceType<typeof Room> | null = new Room({ adaptiveStream: true, dynacast: true, stopLocalTrackOnUnpublish: true });
  const st: SessionState = { phase: "joining", peers: [], speakerId: null, micOn: true, camOn: o.video, cameras: 0, outputs: [], outputId: "", problem: null, error: null };
  const emit = () => o.onChange({ ...st, peers: [...st.peers] });
  type P = InstanceType<typeof LK.Participant>;
  const peerOf = (p: P, local: boolean): Peer => {
    const a = p.getTrackPublication(Track.Source.Microphone); const v = p.getTrackPublication(Track.Source.Camera);
    return {
      id: p.sid || p.identity, userId: p.identity, name: p.name || "", local,
      micOn: !!a && !a.isMuted && (local || !!a.track), camOn: !!v && !v.isMuted && (local || !!v.track),
      audioTrack: local ? null : a?.track?.mediaStreamTrack ?? null, videoTrack: v?.track?.mediaStreamTrack ?? null,
    };
  };
  const refreshPeers = () => {
    if (!room) return;
    st.peers = [peerOf(room.localParticipant, true), ...[...room.remoteParticipants.values()].map((p) => peerOf(p, false))];
    const me = st.peers[0]; st.micOn = me.micOn; st.camOn = me.camOn;
    emit();
  };
  const refreshDevices = async () => {
    try {
      const cams = await LK.Room.getLocalDevices("videoinput"); const outs = await LK.Room.getLocalDevices("audiooutput");
      st.cameras = cams.length; st.outputs = outs.map((d) => ({ id: d.deviceId, label: d.label || "Speaker" }));
      st.outputId = room?.getActiveDevice("audiooutput") ?? st.outputId; emit();
    } catch { /* device list is optional */ }
  };
  const fail = (e: unknown) => { const p = problemOf(e); if (p.kind !== "other") { st.problem = p; emit(); } };
  room
    .on(RoomEvent.ParticipantConnected, refreshPeers).on(RoomEvent.ParticipantDisconnected, refreshPeers)
    .on(RoomEvent.TrackSubscribed, refreshPeers).on(RoomEvent.TrackUnsubscribed, refreshPeers)
    .on(RoomEvent.TrackMuted, refreshPeers).on(RoomEvent.TrackUnmuted, refreshPeers)
    .on(RoomEvent.LocalTrackPublished, refreshPeers).on(RoomEvent.LocalTrackUnpublished, refreshPeers)
    .on(RoomEvent.ActiveSpeakersChanged, (sp) => { const s = sp.find((x) => !x.isLocal) ?? sp[0]; st.speakerId = s ? s.sid || s.identity : null; emit(); })
    .on(RoomEvent.ConnectionStateChanged, (cs) => {
      if (st.phase === "left" || st.phase === "error") return;
      if (cs === ConnectionState.Reconnecting) { st.phase = "reconnecting"; emit(); }
      else if (cs === ConnectionState.Connected) { st.phase = "joined"; refreshPeers(); void refreshDevices(); }
    })
    .on(RoomEvent.MediaDevicesError, (e) => fail(e))
    .on(RoomEvent.MediaDevicesChanged, () => void refreshDevices())
    .on(RoomEvent.Disconnected, () => { if (st.phase !== "left" && st.phase !== "error") { st.phase = "error"; st.error = "The call connection was lost."; } emit(); });
  emit();
  try {
    await room.connect(o.url, o.token, { autoSubscribe: true });
    try { await room.localParticipant.setMicrophoneEnabled(true); if (o.video) await room.localParticipant.setCameraEnabled(true); }
    catch (e) { if (!o.video) throw e; st.problem = problemOf(e); try { await room.localParticipant.setCameraEnabled(false); } catch { /* ignore */ } }
  } catch (e) {
    // Keep the reason so a failure can be diagnosed. It never contains the token.
    const msg = String((e as { message?: string })?.message ?? e ?? "").replace(/\s+/g, " ").slice(0, 140);
    console.error("[call] join failed:", msg);
    try { await room?.disconnect(true); } catch { /* already gone */ } room = null;
    if (problemOf(e).kind === "permission") throw new Error(problemOf(e).message);
    throw new Error(/expired|invalid.*token|token/i.test(msg) ? "This call invitation expired." : /full|max.?participants|limit/i.test(msg) ? "This call is full." : /not.?found|does not exist|ended/i.test(msg) ? "This call has ended." : `Couldn’t connect to the call${msg ? ` (${msg})` : ""}.`);
  }
  let capTimer: ReturnType<typeof setTimeout> | null = null;
  const end = async () => {
    const r = room; room = null; if (capTimer) clearTimeout(capTimer); if (!r) return;
    st.phase = "left";
    try { await r.disconnect(true); } catch { /* not connected */ } // stopTracks=true releases the camera and microphone
    emit();
  };
  // Hard call-length cap: the server deletes the room too, but this makes the app hang up even if nobody has contacted the server since.
  if (o.expiresAt) capTimer = setTimeout(() => { st.error = "This call reached its maximum length."; void end(); }, Math.max(0, o.expiresAt - Date.now()));
  refreshPeers();
  return {
    state: () => ({ ...st, peers: [...st.peers] }),
    setMic: (on) => { void room?.localParticipant.setMicrophoneEnabled(on).then(refreshPeers).catch((e) => fail(e)); },
    setCam: (on) => { void room?.localParticipant.setCameraEnabled(on).then(refreshPeers).catch((e) => fail(e)); },
    cycleCamera: async () => {
      if (!room) return;
      const cams = await LK.Room.getLocalDevices("videoinput"); if (cams.length < 2) return;
      const cur = room.getActiveDevice("videoinput"); const i = cams.findIndex((d) => d.deviceId === cur);
      await room.switchActiveDevice("videoinput", cams[(i + 1) % cams.length].deviceId);
    },
    setOutput: async (id) => { if (room) { await room.switchActiveDevice("audiooutput", id); st.outputId = id; emit(); } },
    leave: end,
  };
}

/** Asks for the devices a call needs BEFORE anything is created on the server, so nobody is rung by a call that can't start. */
export async function checkMedia(video: boolean): Promise<MediaProblem | null> {
  if (!navigator.mediaDevices?.getUserMedia) return { kind: "other", message: "This device can’t access a microphone or camera from the app." };
  let stream: MediaStream | null = null;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true, video }); return null; }
  catch (e) {
    const n = (e as DOMException)?.name ?? "";
    if (n === "NotAllowedError" || n === "SecurityError") return { kind: "permission", message: `Kizuna can’t use your microphone${video ? " or camera" : ""}. Allow access in your device or browser settings, then try again.` };
    if (n === "NotFoundError" || n === "OverconstrainedError") return { kind: "no-device", message: video ? "No microphone or camera was found. You can still make a voice call." : "No microphone was found on this device." };
    if (n === "NotReadableError") return { kind: "in-use", message: "Your microphone or camera is being used by another app." };
    return { kind: "other", message: "Couldn’t start your microphone or camera." };
  } finally { stream?.getTracks().forEach((t) => t.stop()); }
}
