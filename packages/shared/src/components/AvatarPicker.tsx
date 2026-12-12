import { AVATAR_PRESETS } from "../data/avatars";
import type { AvatarSpec } from "../types";
import { cx } from "../utils";
import { AvatarArt } from "./Avatar";

export function AvatarPicker({ value, onChange }: { value: AvatarSpec; onChange(a: AvatarSpec): void }) {
  return (
    <div role="radiogroup" aria-label="Choose an avatar" className="grid grid-cols-4 gap-3">
      {AVATAR_PRESETS.map((a, i) => {
        const on = JSON.stringify(a) === JSON.stringify(value);
        return (
          <button key={i} type="button" role="radio" aria-checked={on} aria-label={`Avatar ${i + 1}`} onClick={() => onChange(a)}
            className={cx("aspect-square overflow-hidden rounded-full ring-2 transition", on ? "ring-lav-300 scale-105" : "ring-lav-400/20 opacity-80 hover:opacity-100")}>
            <AvatarArt spec={a} />
          </button>
        );
      })}
    </div>
  );
}
