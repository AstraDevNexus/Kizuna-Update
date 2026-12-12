import { Outlet, NavLink, useMatch } from "react-router-dom";
import { cx } from "../utils";
import { NAV } from "./DesktopShell";

const TABS = NAV.filter((n) => n.to !== "/settings" && n.to !== "/focus");

export function MobileShell() {
  const inChat = useMatch("/chats/:id");
  return (
    <div className="flex h-full flex-col bg-night-950">
      <main className="min-h-0 flex-1"><Outlet /></main>
      {!inChat && (
        <nav aria-label="Main" className="glass safe-bottom rounded-t-3xl border-b-0">
          <ul className="flex justify-around px-1 pt-2">
            {TABS.map(({ to, label, icon: Icon }) => (
              <li key={to} className="flex-1">
                <NavLink to={to} className={({ isActive }) => cx("flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium", isActive ? "text-lav-300" : "text-ink-mute")}>
                  {({ isActive }) => (<><Icon className="h-6 w-6" aria-hidden /><span>{label}</span><span className={cx("h-0.5 w-8 rounded-full", isActive ? "bg-lav-400" : "bg-transparent")} /></>)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
