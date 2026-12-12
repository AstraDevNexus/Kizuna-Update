import { useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, Info } from "lucide-react";

type Kind = "success" | "error" | "info";
interface Item { id: number; kind: Kind; text: string }
let seq = 0; const subs = new Set<(i: Item) => void>();
/** Show a short message from anywhere (no provider needed). */
export const toast = (text: string, kind: Kind = "info") => { const i = { id: ++seq, kind, text }; subs.forEach((f) => f(i)); };

export function ToastHost() {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    const f = (i: Item) => { setItems((x) => [...x.slice(-2), i]); window.setTimeout(() => setItems((x) => x.filter((y) => y.id !== i.id)), i.kind === "error" ? 6000 : 3000); };
    subs.add(f); return () => { subs.delete(f); };
  }, []);
  const Icon = { success: CheckCircle2, error: CircleAlert, info: Info };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[1100] flex flex-col items-center gap-2 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]" aria-live="polite">
      {items.map((i) => { const I = Icon[i.kind]; return (
        <div key={i.id} role={i.kind === "error" ? "alert" : "status"} className="glass pointer-events-auto flex max-w-md items-start gap-2 rounded-xl px-4 py-2.5 text-sm shadow-lg">
          <I className={i.kind === "error" ? "mt-0.5 h-4 w-4 shrink-0 text-busy" : i.kind === "success" ? "mt-0.5 h-4 w-4 shrink-0 text-ok" : "mt-0.5 h-4 w-4 shrink-0 text-lav-300"} /><span>{i.text}</span>
        </div>); })}
    </div>
  );
}
