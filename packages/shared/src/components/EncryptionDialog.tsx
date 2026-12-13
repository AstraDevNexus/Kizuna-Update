import { useEffect, useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useAuth } from "../contexts/AuthContext";
import { enableChatEncryption } from "../services/chat";
import { initE2EE, unverifiedMembers } from "../services/e2ee";
import type { Chat } from "../types";
import { Modal } from "./Modal";
import { DevicesFor } from "./SecurityPanel";

export function EncryptionDialog({ chat, onClose }: { chat: Chat; onClose(): void }) {
  const { memberById } = useApp(); const { user } = useAuth(); const uid = user?.uid ?? "";
  const [missing, setMissing] = useState<string[] | null>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [tick, setTick] = useState(0);
  const others = chat.memberIds.filter((m) => m !== uid);
  const isGroup = chat.kind === "group"; const canEnable = !isGroup || (!chat.legacyAll && chat.ownerId === uid);
  useEffect(() => {
    if (chat.e2ee || !canEnable) return;
    initE2EE(uid).then(() => unverifiedMembers(chat.memberIds, uid)).then(setMissing).catch((e) => setErr(e instanceof Error ? e.message : "Couldn’t check devices."));
  }, [chat, uid, tick]);
  const turnOn = async () => { setBusy(true); setErr(""); try { await enableChatEncryption(chat.id); onClose(); } catch (e) { setErr(e instanceof Error && e.message.includes("permission") ? "Firebase refused this. The newest security rules probably aren’t deployed yet." : "Couldn’t turn it on. Try again."); } finally { setBusy(false); } };
  return (
    <Modal title="Encryption" onClose={onClose}>
      <div className="space-y-3 text-sm">
        {chat.e2ee && <p className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" />New messages in this chat are encrypted on your device and only readable on devices you’ve verified. Photos and files are encrypted before they’re uploaded. Messages from before stay as they were. Edits and reactions work (they’re sent as small encrypted updates). The GIF library and scheduling aren’t available here yet.</p>}
        {!chat.e2ee && chat.legacyAll && <p>This older shared chat can’t be encrypted. Create a new group to use encryption.</p>}
        {!chat.e2ee && isGroup && !chat.legacyAll && !canEnable && <p>Only the group’s owner can turn on encryption for the group.</p>}
        {!chat.e2ee && canEnable && (
          <>
            <p>When on, new text messages are encrypted on your device and can only be read on devices that you and they have verified. It can’t be switched back off.{isGroup ? " Everyone in the group needs at least one verified device before you can send; people added later only see messages sent after they join, and people you remove can’t read anything sent after that." : ""} Old messages stay readable by the server. The GIF library and scheduling won’t work in this chat.</p>
            {others.map((o) => <DevicesFor key={o} uid={o} name={memberById(o)?.name ?? "Contact"} mine={false} onChange={() => setTick((t) => t + 1)} />)}
            {missing && missing.length > 0 && <p className="text-xs text-busy" role="status">Verify at least one device for {missing.map((u) => memberById(u)?.name ?? "this person").join(", ")} above to continue.</p>}
            {err && <p role="alert" className="text-xs text-busy">{err}</p>}
            <button disabled={busy || missing === null || missing.length > 0} onClick={() => void turnOn()} className="flex items-center gap-2 rounded-xl bg-lav-500 px-4 py-2 font-medium text-white disabled:opacity-50"><Lock className="h-4 w-4" />Turn on encryption</button>
          </>
        )}
      </div>
    </Modal>
  );
}
