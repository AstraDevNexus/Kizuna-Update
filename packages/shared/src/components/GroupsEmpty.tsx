import { Plus } from "lucide-react";
import logo from "../assets/kizuna-emblem.webp";

/** Shown when you haven't created or joined any group. */
export function GroupsEmpty({ onCreate, compact }: { onCreate(): void; compact?: boolean }) {
  return (
    <div className={`glass-soft relative overflow-hidden rounded-2xl text-center ${compact ? "mx-0 p-4" : "p-8"}`}>
      <div aria-hidden className="pointer-events-none absolute -top-10 left-1/2 h-40 w-40 -translate-x-1/2 rounded-full bg-lav-500/25 blur-3xl" />
      <img src={logo} alt="" width={compact ? 56 : 88} height={compact ? 56 : 88} className="relative mx-auto select-none opacity-90" draggable={false} />
      <h3 className={`relative mt-2 font-semibold ${compact ? "text-base" : "text-xl"}`}>No groups yet</h3>
      <p className="relative mx-auto mt-1 max-w-xs text-sm text-ink-soft">Start a little world of your own — pick a name, add the people you want, and chat together.</p>
      <button onClick={onCreate} className="relative mt-4 inline-flex items-center gap-2 rounded-xl bg-lav-500 px-4 py-2.5 text-sm font-medium text-white"><Plus className="h-4 w-4" />Create group</button>
    </div>
  );
}
