import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Mic, MicOff, PhoneOff, RefreshCcw, Users, Volume2, VolumeX, WifiOff } from "lucide-react";
import { useApp } from "../../contexts/AppContext";
import { useCall } from "../../contexts/CallContext";
import { getPlatform } from "../../services/platform";
import type { Peer, SessionState } from "../../services/liveCall";
import { MAX_CALL_PEOPLE } from "../../services/calls";
import { Avatar } from "../Avatar";
import { cx } from "../../utils";

const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const m = Math.floor(s / 60); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`.replace(/^00:/, ""); };

function Track({ track, kind, muted, className, sink }: { track: MediaStreamTrack | null; kind: "video" | "audio"; muted?: boolean; className?: string; sink?: string }) {
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    el.srcObject = track ? new MediaStream([track]) : null;
    if (track) void el.play().catch(() => { /* autoplay is allowed inside a call the user started or accepted */ });
    return () => { el.srcObject = null; };
  }, [track]);
  useEffect(() => { const el = ref.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null; if (kind === "audio" && sink && el?.setSinkId) void el.setSinkId(sink).catch(() => {}); }, [sink, kind, track]);
  return kind === "video" ? <video ref={ref} className={className} autoPlay playsInline muted /> : <audio ref={ref} autoPlay muted={muted} />;
}

/** One person: video when their camera is on, otherwise their avatar. The ring marks who is speaking. */
export function Tile({ peer, speaking, avatar, label, compact, sink }: { sink?: string; peer: Peer; speaking: boolean; avatar: ReturnType<typeof useApp>["me"]["avatar"] | undefined; label: string; compact?: boolean }) {
  return (
    <div className={cx("relative h-full w-full overflow-hidden rounded-2xl border bg-night-800 transition-shadow", speaking ? "border-lav-200/80 shadow-[0_0_0_2px_rgb(226_228_234/.5)]" : "border-lav-300/15")} data-speaking={speaking || undefined}>
      {peer.camOn && peer.videoTrack
        ? <Track track={peer.videoTrack} kind="video" className={cx("h-full w-full object-cover", peer.local && "-scale-x-100")} />
        : <div className="grid h-full w-full place-items-center bg-gradient-to-b from-night-800 to-night-900"><Avatar size={compact ? 56 : 96} spec={avatar} /></div>}
      {!peer.local && <Track track={peer.audioTrack} kind="audio" sink={sink} />}
      <div className="absolute bottom-2 left-2 right-2 flex items-center gap-1.5">
        <span className="max-w-full truncate rounded-full bg-black/55 px-2.5 py-1 text-xs text-ink">{label}{peer.local ? " (you)" : ""}</span>
        {!peer.micOn && <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-black/55" aria-label="Muted"><MicOff className="h-3.5 w-3.5 text-busy" /></span>}
        {!peer.camOn && <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-black/55" aria-label="Camera off"><CameraOff className="h-3.5 w-3.5 text-ink-soft" /></span>}
      </div>
    </div>
  );
}

function Grid({ media, video }: { media: SessionState; video: boolean }) {
  const { memberById } = useApp();
  const peers = [...media.peers].sort((a, b) => Number(b.local) - Number(a.local));
  const remote = peers.filter((p) => !p.local); const local = peers.find((p) => p.local);
  const info = (p: Peer) => ({ avatar: memberById(p.userId)?.avatar, label: memberById(p.userId)?.name ?? p.name ?? "Guest" });
  if (!video) {
    return (
      <ul className="flex flex-wrap items-center justify-center gap-6 p-6" aria-label="People in this call">
        {peers.map((p) => { const i = info(p); const sp = media.speakerId === p.id; return (
          <li key={p.id} className="flex w-28 flex-col items-center gap-2 text-center">
            <span className={cx("rounded-full p-1 transition-shadow", sp ? "shadow-[0_0_0_3px_rgb(226_228_234/.6)]" : "shadow-[0_0_0_1px_rgb(226_228_234/.15)]")}><Avatar size={88} spec={i.avatar} /></span>
            <span className="max-w-full truncate text-sm">{i.label}{p.local ? " (you)" : ""}</span>
            <span className="flex h-4 items-center gap-1 text-ink-mute">{!p.micOn && <MicOff className="h-3.5 w-3.5 text-busy" aria-label="Muted" />}</span>
            {!p.local && <Track track={p.audioTrack} kind="audio" sink={media.outputId} />}
          </li>); })}
      </ul>
    );
  }
  // One other person: they fill the screen and you are a small window. More people: an even grid.
  if (remote.length === 1 && local) {
    const r = remote[0]; const ri = info(r); const li = info(local);
    return (
      <div className="relative h-full w-full p-3">
        <Tile sink={media.outputId} peer={r} speaking={media.speakerId === r.id} avatar={ri.avatar} label={ri.label} />
        <div className="absolute bottom-6 right-6 h-36 w-24 sm:h-44 sm:w-32 md:h-48 md:w-36"><Tile compact peer={local} speaking={false} avatar={li.avatar} label={li.label} /></div>
      </div>
    );
  }
  const cols = peers.length <= 1 ? 1 : peers.length <= 4 ? 2 : 3;
  return (
    <div className="grid h-full w-full auto-rows-fr gap-2 p-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {peers.map((p) => { const i = info(p); return <Tile key={p.id} sink={media.outputId} compact peer={p} speaking={media.speakerId === p.id} avatar={i.avatar} label={i.label} />; })}
    </div>
  );
}

const Ctl = ({ on = true, danger, label, onClick, children }: { on?: boolean; danger?: boolean; label: string; onClick(): void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} aria-label={label} aria-pressed={danger ? undefined : on} title={label}
    className={cx("grid h-12 w-12 place-items-center rounded-full border sm:h-14 sm:w-14 transition-colors", danger ? "border-transparent bg-busy text-white hover:brightness-110" : on ? "border-lav-300/25 bg-night-700/80 text-ink hover:bg-night-700" : "border-transparent bg-ink text-night-950 hover:bg-ink/90")}>{children}</button>
);

export function CallScreen() {
  const call = useCall(); const { memberById, me } = useApp();
  const { active, media } = call;
  const [now, setNow] = useState(Date.now()); const [list, setList] = useState(false);
  useEffect(() => { if (!active) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [active]);
  if (!active) return null;
  const video = active.type === "video"; const group = active.scope === "group";
  const status = !media || media.phase === "joining" ? "Connecting…" : media.phase === "reconnecting" ? "Reconnecting…" : !active.connected ? "Ringing…" : active.startedAt ? clock(now - active.startedAt) : "Connected";
  const peers = media?.peers ?? [];
  const showSpeaker = getPlatform().name === "android" || (media?.outputs.length ?? 0) > 1;
  return (
    <div role="dialog" aria-modal="true" aria-label={`${video ? "Video" : "Voice"} call with ${active.title}`} className="fixed inset-0 z-[70] flex flex-col bg-night-950 text-ink">
      <header className="flex items-center gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{active.title}</h2>
          <p className="flex items-center gap-1.5 text-sm text-ink-mute" aria-live="polite">{media?.phase === "reconnecting" && <WifiOff className="h-3.5 w-3.5 text-busy" />}{status}{group && <span>· {Math.max(peers.length, 1)} of {MAX_CALL_PEOPLE}</span>}</p>
        </div>
        {group && <button className="btn-icon" aria-label="People in this call" aria-expanded={list} onClick={() => setList((v) => !v)}><Users className="h-5 w-5" /></button>}
      </header>
      {media?.problem && <p role="alert" className="mx-4 mb-2 rounded-xl border border-busy/40 bg-busy/10 px-3 py-2 text-sm">{media.problem.message}</p>}
      <div className="relative min-h-0 flex-1">
        {!media || media.phase === "joining"
          ? <div className="grid h-full place-items-center"><Avatar size={104} spec={memberById(active.caller ? me.id : "")?.avatar ?? me.avatar} /></div>
          : <Grid media={media} video={video} />}
        {list && (
          <aside className="glass absolute right-3 top-0 z-10 w-64 rounded-2xl p-3" aria-label="Participants">
            <p className="mb-2 text-xs uppercase tracking-wide text-ink-mute">In this call ({peers.length}/{MAX_CALL_PEOPLE})</p>
            <ul className="space-y-1.5">{peers.map((p) => <li key={p.id} className="flex items-center gap-2 text-sm"><Avatar size={24} spec={memberById(p.userId)?.avatar} /><span className="min-w-0 flex-1 truncate">{memberById(p.userId)?.name ?? p.name}{p.local ? " (you)" : ""}</span>{!p.micOn && <MicOff className="h-3.5 w-3.5 text-busy" aria-label="Muted" />}{video && !p.camOn && <CameraOff className="h-3.5 w-3.5 text-ink-mute" aria-label="Camera off" />}</li>)}</ul>
          </aside>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-center gap-2.5 px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        <Ctl label={media?.micOn === false ? "Unmute microphone" : "Mute microphone"} on={media?.micOn !== false} onClick={() => call.setMic(media?.micOn === false)}>{media?.micOn === false ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}</Ctl>
        {video && <Ctl label={media?.camOn === false ? "Turn camera on" : "Turn camera off"} on={media?.camOn !== false} onClick={() => call.setCam(media?.camOn === false)}>{media?.camOn === false ? <CameraOff className="h-6 w-6" /> : <Camera className="h-6 w-6" />}</Ctl>}
        {video && (media?.cameras ?? 0) > 1 && <Ctl label="Switch camera" onClick={() => void call.switchCamera()}><RefreshCcw className="h-6 w-6" /></Ctl>}
        {showSpeaker && getPlatform().name === "android" && <Ctl label={call.speakerOn ? "Use earpiece" : "Use loudspeaker"} on={!call.speakerOn ? true : true} onClick={() => call.setSpeaker(!call.speakerOn)}>{call.speakerOn ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />}</Ctl>}
        {showSpeaker && getPlatform().name !== "android" && media && (
          <label className="flex items-center gap-2 rounded-full border border-lav-300/25 bg-night-800/80 px-3 py-2 text-sm"><Volume2 className="h-4 w-4" aria-hidden /><span className="sr-only">Speaker</span>
            <select className="max-w-[6.5rem] truncate sm:max-w-[10rem] bg-transparent outline-none" value={media.outputId} onChange={(e) => void call.setOutput(e.target.value)} aria-label="Speaker">
              {media.outputs.map((o) => <option key={o.id} value={o.id} className="bg-night-900">{o.label}</option>)}
            </select></label>
        )}
        <Ctl danger label={active.connected || !active.caller ? "End call" : "Cancel call"} onClick={() => void call.hangUp()}><PhoneOff className="h-6 w-6" /></Ctl>
      </footer>
    </div>
  );
}
