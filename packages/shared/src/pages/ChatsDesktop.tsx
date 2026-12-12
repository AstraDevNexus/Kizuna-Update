import { useRef, useState } from "react";
import { Users } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { ChatList } from "../components/ChatList";
import { ChatView } from "../components/ChatView";
import { InfoPanel } from "../components/InfoPanel";
import { useApp } from "../contexts/AppContext";
import { CreateGroupDialog } from "../components/CreateGroup";
import { GroupsEmpty } from "../components/GroupsEmpty";

export function ChatsDesktop() {
  const { id: routeId } = useParams();
  const nav = useNavigate();
  const { chats } = useApp();
  const id = routeId ?? ""; // /chats with nothing selected shows a welcome pane
  const chat = chats.find((c) => c.id === id);
  const [creating, setCreating] = useState(false);
  const [info, setInfo] = useState(() => window.innerWidth >= 1280);
  const pickRef = useRef<(() => void) | null>(null);
  return (
    <div className="flex h-full gap-3">
      <div className="glass-soft w-80 shrink-0 overflow-hidden rounded-2xl"><ChatList activeId={id} onOpen={(c) => nav(`/chats/${c}`)} /></div>
      <div className="glass-soft min-w-0 flex-1 overflow-hidden rounded-2xl">
        {routeId ? <ChatView chatId={id} infoOpen={info} onToggleInfo={() => setInfo((v) => !v)} scenic pickRef={pickRef} /> : (
          <div className="grid h-full place-items-center p-8"><div className="max-w-sm">
            {chats.some((c) => c.kind === "group")
              ? <p className="text-center text-ink-soft"><Users className="mx-auto mb-3 h-8 w-8 text-lav-300" />Choose a conversation from the list.</p>
              : <GroupsEmpty onCreate={() => setCreating(true)} />}
          </div></div>)}
      </div>
      {creating && <CreateGroupDialog onClose={() => setCreating(false)} onCreated={(g) => nav(`/chats/${g}`)} />}
      {info && chat && <div className="glass-soft w-72 shrink-0 overflow-hidden rounded-2xl"><InfoPanel chat={chat} onShareFile={() => pickRef.current?.()} /></div>}
    </div>
  );
}
