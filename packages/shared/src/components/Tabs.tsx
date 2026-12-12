import type { ReactNode } from "react";
import { cx } from "../utils";

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; icon?: ReactNode }[]; value: T; onChange(v: T): void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-5 flex gap-2 overflow-x-auto pb-1">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cx("flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium", value === t.id ? "border-lav-400 bg-lav-500 text-white" : "border-lav-400/20 text-ink-soft hover:bg-lav-500/10")}>{t.icon}{t.label}</button>
      ))}
    </div>
  );
}
