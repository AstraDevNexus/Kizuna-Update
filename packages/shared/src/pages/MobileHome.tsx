import { Logo } from "../components/Scenery";
import { useState } from "react";
import { Hourglass, MoreVertical, Search, Settings, Users, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "../components/Avatar";
import { ChatList, NewChatButton } from "../components/ChatList";
import { MenuItem, Popover } from "../components/Popover";
import { StatusPicker } from "../components/StatusPicker";
import { useApp } from "../contexts/AppContext";
import { isOnline } from "../utils";

/** Phone home: a quiet header and one scrolling list. Sections live in the bottom bar, so nothing is repeated here. */
export function MobileHome() {
  const { members, me } = useApp();
  const nav = useNavigate();
  const [search, setSearch] = useState(false);
  const [menu, setMenu] = useState(false);
  const online = members.filter((m) => isOnline(m.status)).length;

  return (
    <div className="relative flex h-full flex-col">
      <header className="shrink-0 px-5 pb-2 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold leading-none"><Logo size={32} />Kizuna</h1>
            <button onClick={() => nav("/together")} className="mt-1.5 flex items-center gap-2 text-xs text-ink-soft" aria-label="Open Together">
              <span className="flex -space-x-2">{members.slice(0, 4).map((m) => <Avatar key={m.id} size={18} spec={m.avatar} className="ring-2 ring-night-950" />)}</span>
              {online} of {members.length} around
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button className="btn-icon" aria-label={search ? "Close search" : "Search"} onClick={() => setSearch((s) => !s)}>{search ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}</button>
            <div className="relative">
              <button className="btn-icon" aria-label="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><MoreVertical className="h-5 w-5" /></button>
              <Popover open={menu} onClose={() => setMenu(false)} className="right-0 top-full mt-2 w-52">
                <MenuItem icon={<Users className="h-4 w-4" />} onClick={() => { setMenu(false); nav("/together"); }}>Together</MenuItem>
                <MenuItem icon={<Hourglass className="h-4 w-4" />} onClick={() => { setMenu(false); nav("/focus"); }}>Focus Room</MenuItem>
                <MenuItem icon={<Settings className="h-4 w-4" />} onClick={() => { setMenu(false); nav("/settings"); }}>Settings</MenuItem>
              </Popover>
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-night-800/40 px-3 py-1.5">
          <Avatar size={30} spec={me.avatar} status={me.status} />
          <div className="min-w-0 flex-1"><StatusPicker direction="down" /></div>
        </div>
      </header>
      <div className="min-h-0 flex-1"><ChatList showSearch={search} padBottom onOpen={(id) => nav(`/chats/${id}`)} /></div>
      <div className="absolute bottom-4 right-4"><NewChatButton fab onOpen={(id) => nav(`/chats/${id}`)} /></div>
    </div>
  );
}
