import { useEffect, useState } from "react";
import { ChevronRight, Clock, Hourglass, MoreVertical, Search, Settings, Sparkles, Users, X, Image as ImageIcon, FolderHeart, LayoutGrid } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "../components/Avatar";
import { ChatList, NewChatButton } from "../components/ChatList";
import { MenuItem, Popover } from "../components/Popover";
import { Logo, NightScene, Petals } from "../components/Scenery";
import { StatusPicker } from "../components/StatusPicker";
import { useApp } from "../contexts/AppContext";
import { cx, isOnline } from "../utils";

function useClock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 30_000); return () => clearInterval(i); }, []);
  return t;
}

export function MobileHome() {
  const { members, me } = useApp();
  const nav = useNavigate();
  const now = useClock();
  const [search, setSearch] = useState(false);
  const [menu, setMenu] = useState(false);
  const online = members.filter((m) => isOnline(m.status)).length;
  const tabs = [{ l: "Chats", i: Users, to: "/chats", active: true }, { l: "Memories", i: ImageIcon, to: "/memories" }, { l: "Shared Space", i: FolderHeart, to: "/shared" }, { l: "More", i: LayoutGrid, to: "/settings" }];

  return (
    <div className="scroll-y h-full">
      <div className="relative h-52 shrink-0 overflow-hidden">
        <NightScene className="scale-125" /><Petals count={6} />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-night-950 to-transparent" />
        <div className="relative flex items-start justify-between px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-3"><Logo size={56} /><div><h1 className="font-brand text-5xl leading-none">Kizuna</h1><p className="mt-1 text-sm italic text-lav-300">Together, always.</p></div></div>
          <div className="flex gap-2">
            <button className="btn-icon glass" aria-label={search ? "Close search" : "Search"} onClick={() => setSearch((s) => !s)}>{search ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}</button>
            <div className="relative">
              <button className="btn-icon glass" aria-label="More" aria-haspopup="menu" onClick={() => setMenu((m) => !m)}><MoreVertical className="h-5 w-5" /></button>
              <Popover open={menu} onClose={() => setMenu(false)} className="right-0 top-full mt-2 w-48">
                <MenuItem icon={<Users className="h-4 w-4" />} onClick={() => nav("/together")}>Together</MenuItem>
                <MenuItem icon={<Hourglass className="h-4 w-4" />} onClick={() => nav("/focus")}>Focus Room</MenuItem>
                <MenuItem icon={<Settings className="h-4 w-4" />} onClick={() => nav("/settings")}>Settings</MenuItem>
              </Popover>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4 px-4 pb-6">
        <button onClick={() => nav("/together")} className="glass flex w-full items-center gap-4 rounded-card p-4 text-left">
          <Users className="h-9 w-9 text-lav-400" aria-hidden />
          <span className="flex-1"><span className="block text-lg font-semibold">Our circle</span><span className="whitespace-nowrap text-sm text-ink-soft">{members.length} members • <span className="text-ok">Online: {online}</span></span></span>
          <span className="flex -space-x-3">{members.map((m) => <Avatar key={m.id} size={32} spec={m.avatar} />)}</span>
          <ChevronRight className="h-6 w-6 text-lav-300" aria-hidden />
        </button>

        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Sections">
          {tabs.map(({ l, i: Icon, to, active }) => (
            <button key={l} role="tab" aria-selected={!!active} onClick={() => nav(to)}
              className={cx("flex shrink-0 items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-medium", active ? "border-lav-400 bg-lav-500 text-white" : "border-lav-400/20 text-ink-soft")}>
              <Icon className="h-5 w-5" aria-hidden />{l}
            </button>
          ))}
        </div>

        <div className="relative -mx-4">
          <div className="h-[21rem] overflow-hidden"><ChatList showSearch={search} onOpen={(id) => nav(`/chats/${id}`)} /></div>
          <div className="absolute bottom-3 right-6"><NewChatButton fab onOpen={(id) => nav(`/chats/${id}`)} /></div>
        </div>

        <div className="grid grid-cols-[1.6fr_1fr] gap-3">
          <div className="glass rounded-card p-3">
            <p className="flex items-center gap-2 text-sm text-lav-300"><Sparkles className="h-4 w-4" aria-hidden />My Status</p>
            <div className="mt-2 flex items-center gap-3"><Avatar size={44} spec={me.avatar} status={me.status} /><div className="flex-1"><StatusPicker /></div></div>
          </div>
          <div className="glass flex flex-col justify-center rounded-card p-3">
            <Clock className="h-5 w-5 text-lav-300" aria-hidden />
            <p className="mt-1 text-2xl font-semibold">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
            <p className="text-xs text-ink-soft">{now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
