import { Bell, X } from "lucide-react";
import { useCalendar } from "../contexts/CalendarContext";
import { useShared } from "../contexts/SharedContext";

/** In-app reminder toasts (shown whenever Kizuna is open; phones also get OS-level reminders). */
export function ReminderBanner() {
  const { due, dismissDue } = useCalendar();
  const { unlocked, dismissUnlocked } = useShared();
  const items = [...due.map((d) => ({ ...d, dismiss: dismissDue })), ...unlocked.map((u) => ({ ...u, dismiss: dismissUnlocked }))];
  if (!items.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-[60] flex flex-col items-end gap-2 pt-[env(safe-area-inset-top)]" role="status" aria-live="polite">
      {items.map((d) => (
        <div key={d.key} className="glass pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-night-900 px-4 py-3 shadow-2xl">
          <Bell className="h-5 w-5 shrink-0 text-lav-300" aria-hidden /><span className="flex-1 text-sm">{d.text}</span>
          <button className="btn-icon h-8 w-8" aria-label="Dismiss reminder" onClick={() => d.dismiss(d.key)}><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}
