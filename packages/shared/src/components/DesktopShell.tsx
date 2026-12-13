import { Calendar, FolderHeart, Hourglass, Image as ImageIcon, Maximize2, Minus, MessageSquare, Plus, Settings, Users, X } from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../contexts/AppContext";
import { useDesktopShortcuts } from "../hooks/useShortcuts";
import { getPlatform } from "../services/platform";
import { cx, isOnline } from "../utils";
import { Avatar } from "./Avatar";
import { Logo, NightScene, Petals } from "./Scenery";

export const NAV = [
  { to: "/chats", label: "Chats", icon: MessageSquare },
  { to: "/memories", label: "Memories", icon: ImageIcon },
  { to: "/shared", label: "Shared Space", icon: FolderHeart },
  { to: "/calendar", label: "Calendar", icon: Calendar },
  { to: "/together", label: "Together", icon: Users },
  { to: "/focus", label: "Focus Room", icon: Hourglass },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

function TitleBar() {
  const wc = getPlatform().windowControls;
  return (
    <header data-tauri-drag-region className="flex h-[4.25rem] shrink-0 items-center justify-between px-6 select-none">
      <div className="flex items-center gap-3 pointer-events-none">
        <Logo size={40} />
        <div><p className="text-xl font-semibold leading-none">Kizuna</p><p className="mt-1 text-xs text-ink-soft">Together, always.</p></div>
      </div>
      {wc && (
        <div className="flex items-center gap-1 text-ink-soft">
          <button className="btn-icon" aria-label="Minimize" onClick={wc.minimize}><Minus className="h-5 w-5" /></button>
          <button className="btn-icon" aria-label="Maximize" onClick={wc.toggleMaximize}><Maximize2 className="h-4 w-4" /></button>
          <button className="btn-icon hover:!bg-busy/30" aria-label="Close" onClick={wc.close}><X className="h-5 w-5" /></button>
        </div>
      )}
    </header>
  );
}

function Sidebar() {
  const { members } = useApp();
  const nav = useNavigate();
  const online = members.filter((m) => isOnline(m.status)).length;
  return (
    <nav aria-label="Main" className="flex w-60 shrink-0 flex-col px-4 pb-4 pt-2">
      <ul className="space-y-1.5">
        {NAV.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} className={({ isActive }) => cx("flex items-center gap-4 rounded-xl px-4 py-3 text-[15px] font-medium transition-colors", isActive ? "bg-lav-500/90 text-white" : "text-ink-soft hover:bg-lav-500/15 hover:text-ink")}>
              <Icon className="h-5 w-5" aria-hidden />{label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-4">
        <p className="mb-2 flex items-center gap-2 text-xs text-ink-soft"><span className="h-2 w-2 rounded-full bg-ok" />{online} / {members.length} members online</p>
        <div className="flex items-center gap-1">
          <div className="flex -space-x-2">{members.map((m) => <Avatar key={m.id} size={34} spec={m.avatar} />)}</div>
          <button onClick={() => nav("/together")} aria-label="See everyone in Together" className="btn-icon ml-1 h-8 w-8 bg-night-800"><Plus className="h-4 w-4" /></button>
        </div>
      </div>
    </nav>
  );
}

export function DesktopShell() {
  useDesktopShortcuts(); const seg = useLocation().pathname.split("/")[1] || "";
  return (
    <div className="relative h-full overflow-hidden">
      <NightScene /><Petals />
      <div className="absolute inset-0 p-3 xl:p-6">
        <div className="glass flex h-full flex-col overflow-hidden rounded-[1.75rem] shadow-2xl shadow-black/50">
          <TitleBar />
          <div className="flex min-h-0 flex-1"><Sidebar /><main className="min-w-0 flex-1 pb-4 pr-4"><div key={seg} className="page-in h-full"><Outlet /></div></main></div>
        </div>
      </div>
    </div>
  );
}
