import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({ title, onClose, children, wide }: { title: string; onClose(): void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="scrim-in fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className={`sheet-in glass my-auto w-full ${wide ? "max-w-2xl" : "max-w-md"} space-y-4 rounded-[1.5rem] bg-night-900 p-5 shadow-2xl`}>
        <div className="flex items-center gap-2"><h2 className="flex-1 text-lg font-semibold">{title}</h2>
          <button type="button" className="btn-icon h-8 w-8" aria-label="Close" onClick={onClose}><X className="h-4 w-4" /></button></div>
        {children}
      </div>
    </div>
  );
}
