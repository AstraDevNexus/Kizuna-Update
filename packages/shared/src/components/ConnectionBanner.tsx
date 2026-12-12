import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/** Shown while the device has no network. Messages and edits queue up and send when you're back online. */
export function ConnectionBanner() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  if (online) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 lg:bottom-4">
      <div className="glass flex items-center gap-2 rounded-full bg-night-900 px-4 py-2 text-sm shadow-2xl"><WifiOff className="h-4 w-4 text-warn" aria-hidden />You’re offline — messages will send when you’re back.</div>
    </div>
  );
}
