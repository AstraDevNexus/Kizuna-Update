import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "../utils";

export function Popover({ open, onClose, children, className }: { open: boolean; onClose(): void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent | TouchEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", down); document.addEventListener("touchstart", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("touchstart", down); document.removeEventListener("keydown", key); };
  }, [open, onClose]);
  if (!open) return null;
  return <div ref={ref} role="menu" className={cx("pop-in glass !bg-night-900/95 absolute z-30 rounded-2xl p-1.5 shadow-2xl shadow-black/40", className)}>{children}</div>;
}

export function MenuItem({ icon, children, onClick }: { icon?: ReactNode; children: ReactNode; onClick(): void }) {
  return (
    <button role="menuitem" onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-ink hover:bg-lav-500/15">
      {icon && <span className="text-lav-300">{icon}</span>}{children}
    </button>
  );
}
