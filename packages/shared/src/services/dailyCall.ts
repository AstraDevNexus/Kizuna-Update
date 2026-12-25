import type { DailyCall, DailyParticipant } from "@daily-co/daily-js";

/**
 * The only file that talks to Daily's SDK. Kizuna draws its own interface; Daily just moves audio/video and manages the network.
 * The SDK is loaded when a call starts, so it adds nothing to normal start-up.
 */
export interface Peer { id: string; userId: string; name: string; local: boolean; micOn: boolean; camOn: boolean; audioTrack: MediaStreamTrack | null; videoTrack: MediaStreamTrack | null }
export type Phase = "joining" | "joined" | "reconnecting" | "left" | "error";
export interface MediaProblem { kind: "permission" | "no-device" | "in-use" | "other"; message: string }
export interface SessionState { phase: Phase; peers: Peer[]; speakerId: string | null; micOn: boolean; camOn: boolean; cameras: number; outputs: { id: string; label: string }[]; outputId: string; problem: MediaProblem | null; error: string | null }
export interface Session { state(): SessionState; setMic(on: boolean): void; setCam(on: boolean): void; cycleCamera(): Promise<void>; setOutput(id: string): Promise<void>; leave(): Promise<void> }

const problemOf = (e: unknown): MediaProblem => {
  const x = e as { error?: { type?: string }; errorMsg?: { errorMsg?: string } | string } | undefined;
  const t = x?.error?.type; const m = typeof x?.errorMsg === "string" ? x.errorMsg : x?.errorMsg?.errorMsg ?? "";
  if (t === "permissions" || /permission|denied|notallowed/i.test(m)) return { kind: "permission", message: "Kizuna can’t use your microphone or camera. Allow access in your device or browser settings, then try again." };
  if (t === "not-found" || /notfound|not found|no (camera|microphone)/i.test(m)) return { kind: "no-device", message: "No microphone or camera was found on this device." };
  if (t === "cam-in-use" || t === "mic-in-use" || /in use|notreadable/i.test(m)) return { kind: "in-use", message: "Your camera or microphone is being used by another app." };
  return { kind: "other", message: "There was a problem with your camera or microphone." };
};
const playable = (s: string | undefined) => s === "playable" || s === "loading";

/** Joins a Daily room as a headless client and reports every change through `onChange`. */
export async function joinRoom(o: { url: string; token: string; video: boolean; onChange(s: SessionState): void }): Promise<Session> {
  const Daily = (await import("@daily-co/daily-js")).default;
  if (Daily.supportedBrowser && !Daily.supportedBrowser().supported) throw new Error("This device’s browser can’t do calls.");
  let co: DailyCall | null = Daily.createCallObject({ audioSource: true, videoSource: o.video, subscribeToTracksAutomatically: true, startVideoOff: !o.video, startAudioOff: false });
  let outputId = "";
  const st: SessionState = { phase: "joining", peers: [], speakerId: null, micOn: true, camOn: o.video, cameras: 0, outputs: [], outputId, problem: null, error: null };
  const emit = () => o.onChange({ ...st, peers: [...st.peers] });
  const refreshPeers = () => {
    if (!co) return;
    st.peers = Object.values(co.participants()).map((p: DailyParticipant) => ({
      id: p.session_id, userId: p.user_id ?? "", name: p.user_name ?? "", local: p.local,
      micOn: p.local ? p.audio : playable(p.tracks?.audio?.state), camOn: p.local ? p.video : playable(p.tracks?.video?.state),
      audioTrack: p.tracks?.audio?.persistentTrack ?? null, videoTrack: p.tracks?.video?.persistentTrack ?? null,
    }));
    const me = st.peers.find((p) => p.local); if (me) { st.micOn = me.micOn; st.camOn = me.camOn; }
    emit();
  };
  const refreshDevices = async () => {
    if (!co) return;
    try {
      const { devices } = await co.enumerateDevices();
      st.cameras = devices.filter((d) => d.kind === "videoinput").length;
      st.outputs = devices.filter((d) => d.kind === "audiooutput").map((d) => ({ id: d.deviceId, label: d.label || "Speaker" }));
      emit();
    } catch { /* device list is optional */ }
  };
  co.on("joined-meeting", () => { st.phase = "joined"; refreshPeers(); void refreshDevices(); })
    .on("participant-joined", refreshPeers).on("participant-updated", refreshPeers).on("participant-left", refreshPeers)
    .on("active-speaker-change", (e) => { st.speakerId = e?.activeSpeaker?.peerId ?? null; emit(); })
    .on("network-connection", (e) => { if (st.phase === "left" || st.phase === "error") return; st.phase = e?.event === "interrupted" ? "reconnecting" : "joined"; emit(); })
    .on("camera-error", (e) => { st.problem = problemOf(e); emit(); })
    .on("nonfatal-error", (e) => { const x = e as { type?: string }; if (x?.type === "cam-in-use" || x?.type === "mic-in-use" || x?.type === "audio-processor-error") { st.problem = problemOf({ error: x }); emit(); } })
    .on("error", (e) => { st.phase = "error"; st.error = problemOf(e).kind === "permission" ? problemOf(e).message : "The call connection was lost."; emit(); })
    .on("left-meeting", () => { if (st.phase !== "error") st.phase = "left"; emit(); })
    .on("available-devices-updated", () => void refreshDevices());
  emit();
  try { await co.join({ url: o.url, token: o.token }); }
  catch (e) {
    // Daily's errors carry their text in errorMsg (not message). Keep the reason so a failure can be diagnosed; it never contains the token.
    const x = e as { message?: string; errorMsg?: string; error?: { type?: string; msg?: string } };
    const msg = String(x?.errorMsg ?? x?.error?.msg ?? x?.message ?? e ?? "");
    const type = x?.error?.type ?? "";
    console.error("[call] join failed:", type, msg);
    try { await co.destroy(); } catch { /* already gone */ } co = null;
    const reason = (msg || type).replace(/\s+/g, " ").slice(0, 140);
    throw new Error(/expired|invalid.*token/i.test(msg) ? "This call invitation expired." : /full|max.?participants/i.test(msg) ? "This call is full." : /does not exist|not.?found|has ended/i.test(msg) ? "This call has ended." : `Couldn’t connect to the call${reason ? ` (${reason})` : ""}.`);
  }
  return {
    state: () => ({ ...st, peers: [...st.peers] }),
    setMic: (on) => { co?.setLocalAudio(on); },
    setCam: (on) => { co?.setLocalVideo(on); },
    cycleCamera: async () => { if (co) { await co.cycleCamera(); } },
    setOutput: async (id) => { if (co) { await co.setOutputDeviceAsync({ outputDeviceId: id }); outputId = id; st.outputId = id; emit(); } },
    leave: async () => {
      const c = co; co = null; if (!c) return;
      st.phase = "left";
      try { await c.leave(); } catch { /* not connected */ }
      try { await c.destroy(); } catch { /* already destroyed */ } // destroy releases the camera and microphone
      emit();
    },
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
