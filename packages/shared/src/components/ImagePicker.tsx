import { useEffect, useMemo } from "react";
import { Camera } from "lucide-react";

/** File picker with an instant local preview. `value`: undefined = untouched, null = removed, File = chosen. */
export function PhotoField({ value, current, onChange, label = "Picture", children }: {
  value: File | null | undefined; current?: string; onChange(f: File | null | undefined): void; label?: string; children(preview: string | undefined): React.ReactNode;
}) {
  const preview = useMemo(() => (value ? URL.createObjectURL(value) : value === null ? undefined : current), [value, current]);
  useEffect(() => () => { if (value && preview) URL.revokeObjectURL(preview); }, [value, preview]);
  return (
    <div className="flex items-center gap-4">
      {children(preview)}
      <div className="flex flex-wrap gap-2">
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-lav-400/30 px-3 py-2 text-sm hover:bg-lav-500/10"><Camera className="h-4 w-4" />{preview ? "Change picture" : "Add picture"}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" aria-label={label} onChange={(e) => { const f = e.target.files?.[0]; if (f) onChange(f); e.target.value = ""; }} /></label>
        {preview && <button type="button" onClick={() => onChange(null)} className="rounded-xl border border-lav-400/30 px-3 py-2 text-sm">Remove</button>}
      </div>
    </div>
  );
}
