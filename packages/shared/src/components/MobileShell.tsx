import { Outlet, NavLink, useLocation, useMatch } from "react-router-dom";
import { cx } from "../utils";
import { NAV } from "./DesktopShell";

const TABS = NAV.filter((n) => n.to !== "/settings" && n.to !== "/focus");
// Five equal tabs on one line each; the long label gets a shorter form on phones (full name stays in aria-label).
const SHORT: Record<string, string> = { "/shared": "Shared" };

export function MobileShell() {
  const inChat = useMatch("/chats/:id"); const seg = useLocation().pathname.split("/")[1] || "";
  return (
    <div className="flex h-full flex-col bg-night-950">
      <main className="min-h-0 flex-1"><div key={seg} className="page-in h-full"><Outlet /></div></main>
      {!inChat && (
        <nav aria-label="Main" className="glass safe-bottom rounded-t-3xl border-b-0">
          <ul className="flex justify-around px-1 pt-2">
            {TABS.map(({ to, label, icon: Icon }) => (
              <li key={to} className="min-w-0 flex-1 basis-0">
                <NavLink to={to} aria-label={label} className={({ isActive }) => cx("flex min-w-0 flex-col items-center gap-1 rounded-xl px-0.5 py-1.5 text-[11px] font-medium leading-none", isActive ? "text-lav-300" : "text-ink-mute")}>
                  {({ isActive }) => (<><Icon className="h-6 w-6 shrink-0" aria-hidden /><span className="block w-full truncate whitespace-nowrap text-center">{SHORT[to] ?? label}</span><span className={cx("h-0.5 w-8 rounded-full", isActive ? "bg-lav-400" : "bg-transparent")} /></>)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
