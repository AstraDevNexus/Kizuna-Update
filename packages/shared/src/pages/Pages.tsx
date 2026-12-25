import { CallUsageCard } from "../components/CallUsageCard";
import { callsConfigured } from "../services/calls";
import type { LucideIcon } from "lucide-react";
import { Bell, Info, Moon, Palette, ShieldCheck, Sun, Sunset, UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Avatar } from "../components/Avatar";
import { UsernameContacts } from "../components/UsernameContacts";
import { InviteManager, PresenceSettings, ProfileSettings } from "../components/ProfileAdmin";
import { StatusPicker } from "../components/StatusPicker";
import { NotificationSettings } from "../components/NotificationSettings";
import { FontSettings } from "../components/FontSettings";
import { SoundSettings } from "../components/SoundSettings";
import { UpdateCard } from "../components/UpdateCard";
import { LegalLink } from "../components/LegalDialog";
import { APP_VERSION } from "../version";
import { useApp } from "../contexts/AppContext";
import { useIsDesktop } from "../hooks/useMediaQuery";
import type { ThemeName } from "../types";
import { cx } from "../utils";

export function PageFrame({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  const desktop = useIsDesktop();
  return (
    <div className={cx("scroll-y h-full", desktop ? "glass-soft rounded-2xl" : "bg-night-950")}>
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(1.25rem,env(safe-area-inset-top))] md:px-6"><h1 className="text-2xl font-semibold">{title}</h1>{actions}</div>
      <div className="px-4 pb-8 md:px-6">{children}</div>
    </div>
  );
}

const THEMES: { id: ThemeName; label: string; icon: LucideIcon }[] = [
  { id: "midnight", label: "Obsidian", icon: Moon }, { id: "violet", label: "Deep Violet", icon: Sunset }, { id: "day", label: "Silver Day", icon: Sun },
];
const SECTIONS = [
  { id: "account", label: "Account", icon: UserRound },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "privacy", label: "Privacy & Security", icon: ShieldCheck },
  { id: "about", label: "About Kizuna", icon: Info },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

export function SettingsPage() {
  const { theme, setTheme, me, isLive } = useApp();
  const [tab, setTab] = useState<SectionId>(() => { try { return (SECTIONS.find((x) => x.id === sessionStorage.getItem("kizuna.settings.tab"))?.id) ?? "account"; } catch { return "account"; } });
  const pick = (id: SectionId) => { setTab(id); try { sessionStorage.setItem("kizuna.settings.tab", id); } catch { /* ignore */ } };
  return (
    <PageFrame title="Settings">
      <div className="mx-auto flex max-w-4xl flex-col gap-5 md:flex-row md:items-start">
        <nav aria-label="Settings sections" className="-mx-1 flex shrink-0 gap-1.5 overflow-x-auto px-1 pb-1 md:sticky md:top-0 md:mx-0 md:w-56 md:flex-col md:overflow-visible md:px-0">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => pick(id)} aria-current={tab === id ? "page" : undefined}
              className={cx("flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl border px-3.5 py-2.5 text-sm transition-colors", tab === id ? "border-lav-300/30 bg-lav-500/20 text-ink" : "border-transparent text-ink-soft hover:bg-lav-500/10")}>
              <Icon className="h-4 w-4" aria-hidden />{label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 flex-1 space-y-5">
          {tab === "account" && <>
            {isLive && <ProfileSettings />}
            {isLive && <UsernameContacts />}
            <section className="glass relative z-20 rounded-card p-5">
              <h2 className="mb-3 font-medium text-lav-300">My status</h2>
              <div className="flex items-center gap-3"><Avatar size={44} spec={me.avatar} status={me.status} /><div className="flex-1"><StatusPicker direction="down" /></div></div>
            </section>
            {isLive && <PresenceSettings />}
            {isLive && <InviteManager />}
          </>}
          {tab === "notifications" && <><NotificationSettings /><SoundSettings /></>}
          {tab === "appearance" && <>
            <section className="glass rounded-card p-5">
              <h2 className="mb-3 flex items-center gap-2 font-medium text-lav-300"><Palette className="h-4 w-4" />Theme</h2>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
                {THEMES.map(({ id, label, icon: Icon }) => (
                  <button key={id} role="radio" aria-checked={theme === id} onClick={() => setTheme(id)}
                    className={cx("flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm", theme === id ? "border-lav-300/50 bg-lav-500/20" : "border-lav-300/15 hover:bg-lav-500/10")}>
                    <Icon className="h-5 w-5" />{label}
                  </button>
                ))}
              </div>
            </section>
            <FontSettings />
          </>}
          {tab === "privacy" && <>
            <section className="glass rounded-card p-5">
              <h2 className="mb-2 flex items-center gap-2 font-medium text-lav-300"><ShieldCheck className="h-4 w-4" />Privacy</h2>
              <p className="text-sm text-ink-soft">Kizuna uses no analytics or tracking. Access is limited to invited members through server-enforced security rules. Messages are protected in transit and at rest by Firebase; they are not end-to-end encrypted, so Kizuna’s host can technically read them.</p>
            </section>
            <LegalLink />
          </>}
          {tab === "about" && <>
            <UpdateCard />
            {isLive && callsConfigured && me.role === "owner" && <CallUsageCard />}
            <p className="text-center text-xs text-ink-mute">Kizuna {APP_VERSION}{isLive ? "" : " · demo data only"}</p>
          </>}
        </div>
      </div>
    </PageFrame>
  );
}

