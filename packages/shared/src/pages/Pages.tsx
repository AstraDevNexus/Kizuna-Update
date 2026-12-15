import type { LucideIcon } from "lucide-react";
import { Moon, Palette, ShieldCheck, Sun, Sunset } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "../components/Avatar";
import { UsernameContacts } from "../components/UsernameContacts";
import { InviteManager, PresenceSettings, ProfileSettings } from "../components/ProfileAdmin";
import { StatusPicker } from "../components/StatusPicker";
import { NotificationSettings } from "../components/NotificationSettings";
import { SecurityPanel } from "../components/SecurityPanel";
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
  { id: "midnight", label: "Midnight", icon: Moon }, { id: "violet", label: "Deep Violet", icon: Sunset }, { id: "day", label: "Sakura Day", icon: Sun },
];
export function SettingsPage() {
  const { theme, setTheme, me, isLive } = useApp();
  return (
    <PageFrame title="Settings">
      <div className="max-w-xl space-y-5">
        {isLive && <ProfileSettings />}
        {isLive && <UsernameContacts />}
        {isLive && <PresenceSettings />}
        {isLive && <InviteManager />}
        <section className="glass rounded-card p-5">
          <h2 className="mb-3 flex items-center gap-2 font-medium text-lav-300"><Palette className="h-4 w-4" />Appearance · Theme</h2>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
            {THEMES.map(({ id, label, icon: Icon }) => (
              <button key={id} role="radio" aria-checked={theme === id} onClick={() => setTheme(id)}
                className={cx("flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm", theme === id ? "border-lav-400 bg-lav-500/20" : "border-lav-400/15 hover:bg-lav-500/10")}>
                <Icon className="h-5 w-5" />{label}
              </button>
            ))}
          </div>
        </section>
        <FontSettings />
        <section className="glass relative z-20 rounded-card p-5">
          <h2 className="mb-3 font-medium text-lav-300">My status</h2>
          <div className="flex items-center gap-3"><Avatar size={44} spec={me.avatar} status={me.status} /><div className="flex-1"><StatusPicker direction="down" /></div></div>
        </section>
        <UpdateCard />
        <LegalLink />
        <NotificationSettings />
        <SoundSettings />
        <SecurityPanel />
        <section className="glass rounded-card p-5">
          <h2 className="mb-2 flex items-center gap-2 font-medium text-lav-300"><ShieldCheck className="h-4 w-4" />Privacy</h2>
          <p className="text-sm text-ink-soft">Kizuna uses no analytics or tracking. Access is limited to invited members through server-enforced security rules. Messages are protected in transit and at rest by Firebase, but are not end-to-end encrypted. </p>
        </section>
        <p className="text-center text-xs text-ink-mute">Kizuna {APP_VERSION}{isLive ? "" : " · demo data only"}</p>
      </div>
    </PageFrame>
  );
}

