import { Phone, PhoneOff, Video } from "lucide-react";
import { useApp } from "../../contexts/AppContext";
import { useCall } from "../../contexts/CallContext";
import { Avatar } from "../Avatar";

export function IncomingCall() {
  const { incoming, active, busy, accept, decline } = useCall(); const { memberById } = useApp();
  if (!incoming || active) return null;
  const who = memberById(incoming.createdBy); const video = incoming.callType === "video";
  return (
    <div role="alertdialog" aria-label={`Incoming ${video ? "video" : "voice"} call from ${incoming.createdByName}`} className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[75] mx-auto max-w-md">
      <div className="glass flex items-center gap-3 rounded-2xl p-3 shadow-2xl shadow-black/60">
        <Avatar size={52} spec={who?.avatar} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{incoming.createdByName}</p>
          <p className="flex items-center gap-1.5 text-sm text-ink-soft">{video ? <Video className="h-3.5 w-3.5" /> : <Phone className="h-3.5 w-3.5" />}{video ? "Video" : "Voice"} call · {incoming.callScope === "group" ? "Group" : "Direct"}</p>
        </div>
        <button type="button" onClick={() => void decline()} disabled={busy} aria-label="Decline call" className="grid h-12 w-12 place-items-center rounded-full bg-busy text-white disabled:opacity-50"><PhoneOff className="h-5 w-5" /></button>
        <button type="button" onClick={() => void accept()} disabled={busy} aria-label="Accept call" className="grid h-12 w-12 place-items-center rounded-full bg-ok text-black disabled:opacity-50">{video ? <Video className="h-5 w-5" /> : <Phone className="h-5 w-5" />}</button>
      </div>
    </div>
  );
}

/** A short line shown after a call ends for a reason the person should know about (declined, no answer…). */
export function CallEnded() {
  const { ending } = useCall();
  return ending ? <div role="status" className="glass fixed left-1/2 top-[max(1rem,env(safe-area-inset-top))] z-[75] -translate-x-1/2 rounded-full px-4 py-2 text-sm">{ending}</div> : null;
}
