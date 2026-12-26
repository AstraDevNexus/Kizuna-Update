import { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { callApi, type CallUsage } from "../services/calls";

/** Owner-only diagnostics. The numbers come from the call service's own records, not from this device. They are estimates (see docs/CALLS.md). */
export function CallUsageCard() {
  const [u, setU] = useState<CallUsage | null>(null); const [err, setErr] = useState("");
  useEffect(() => { let off = false; callApi<CallUsage>("usage").then((r) => !off && setU(r)).catch((e) => !off && setErr(e instanceof Error ? e.message : "Couldn’t load usage.")); return () => { off = true; }; }, []);
  const pct = u ? Math.min(100, Math.round((u.total / u.limit) * 100)) : 0;
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-1 flex items-center gap-2 font-medium text-lav-300"><Activity className="h-4 w-4" />Call usage (owner)</h2>
      {err && <p className="text-sm text-busy" role="alert">{err}</p>}
      {!u && !err && <p className="text-sm text-ink-mute">Loading…</p>}
      {u && (
        <div className="space-y-3 text-sm">
          <p className="text-ink-soft">Estimated for {u.month}: <b className="text-ink">{u.total}</b> participant-minutes of a safety limit of {u.limit} (LiveKit’s free plan is expected to include about {u.freeAllowance.toLocaleString()}; check your LiveKit dashboard).</p>
          <div className="h-2 overflow-hidden rounded-full bg-night-700" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Share of the safety limit used"><div className={`h-full ${u.state === "ok" ? "bg-lav-300" : u.state === "warning" ? "bg-warn" : "bg-busy"}`} style={{ width: `${pct}%` }} /></div>
          <p className="text-ink-mute">Voice calls {u.audioMinutes} min · video calls {u.videoMinutes} min · {u.calls} calls started. Last month: {u.previous.total} min.</p>
          {u.state === "warning" && <p className="text-warn" role="status">Usage has passed {Math.round((u.warnAt / u.limit) * 100)}% of the safety limit.</p>}
          {u.state === "paused" && <p className="text-busy" role="alert">New calls are paused for the rest of this month.</p>}
          <p className="text-xs text-ink-mute">This is an estimate kept by Kizuna’s own server, not LiveKit’s own meter. Check your LiveKit dashboard for the real figure.</p>
        </div>
      )}
    </section>
  );
}
