import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import type { PresenceStatus } from "../types";
import { statusEmoji, statusLabel } from "../utils";
import { MenuItem, Popover } from "./Popover";

const options: PresenceStatus[] = ["available", "busy", "studying", "gaming", "away"];

export function StatusPicker({ direction = "up" }: { direction?: "up" | "down" }) {
  const { me, setMyStatus } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-xl px-1 py-1 text-left text-lg font-medium">
        <span>{statusLabel[me.status]} {statusEmoji[me.status]}</span><ChevronDown className="h-5 w-5 text-lav-300" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className={direction === "up" ? "bottom-full left-0 mb-2 w-56" : "left-0 top-full mt-2 w-56"}>
        {options.map((s) => (
          <MenuItem key={s} onClick={() => { setMyStatus(s); setOpen(false); }} icon={me.status === s ? <Check className="h-4 w-4" /> : <span className="w-4" />}>
            {statusEmoji[s]} {statusLabel[s]}
          </MenuItem>
        ))}
      </Popover>
    </div>
  );
}
