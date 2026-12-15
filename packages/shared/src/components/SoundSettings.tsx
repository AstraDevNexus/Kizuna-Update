import { useState } from "react";
import { Play, Volume2 } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { getSoundPrefs, playTone, setSoundPrefs, toSync, TONES, type SoundKind, type ToneId } from "../services/sounds";

const ROWS: { kind: SoundKind; label: string }[] = [{ kind: "direct", label: "Direct messages" }, { kind: "group", label: "Group messages" }, { kind: "request", label: "Contact requests" }, { kind: "mention", label: "Mentions & group invitations" }];

/** Sound and vibration for messages that arrive while Kizuna is open. Background alerts use the phone’s own notification sound. */
export function SoundSettings() {
  const [p, setP] = useState(getSoundPrefs());
  const { updatePrefs } = useApp();
  // Saved on this device for in-app sounds, and with your notification settings so closed-app alerts use the same sounds.
  const set = (x: Partial<typeof p>) => { const n = setSoundPrefs(x); setP(n); void updatePrefs({ sound: toSync(n) }).catch(() => {}); };
  return (
    <section className="glass rounded-card p-5">
      <h2 className="mb-1 flex items-center gap-2 font-medium text-lav-300"><Volume2 className="h-4 w-4" />Sounds & vibration</h2>
      <p className="mb-2 text-xs text-ink-mute">Played when a message arrives while Kizuna is open. On Android the same sounds are used for alerts when the app is closed (they come from the Messages channels in Android’s notification settings for Kizuna). On Windows and the web, closed-app alerts use the system sound.</p>
      <label className="flex items-center justify-between py-2 text-sm"><span>Notification sounds</span><input type="checkbox" role="switch" checked={p.enabled} onChange={(e) => set({ enabled: e.target.checked })} className="h-5 w-5 accent-lav-500" /></label>
      <label className="flex items-center justify-between py-2 text-sm"><span>Vibration<span className="block text-xs text-ink-mute">Only on devices that support it</span></span><input type="checkbox" role="switch" checked={p.vibrate} onChange={(e) => { set({ vibrate: e.target.checked }); if (e.target.checked) try { navigator.vibrate?.(40); } catch { /* unsupported */ } }} className="h-5 w-5 accent-lav-500" /></label>
      <div className={p.enabled ? "" : "pointer-events-none opacity-50"}>
        {ROWS.map((r) => (
          <div key={r.kind} className="flex items-center gap-2 py-1.5 text-sm">
            <span className="min-w-0 flex-1">{r.label}</span>
            <select aria-label={`${r.label} sound`} value={p[r.kind]} onChange={(e) => { const v = e.target.value as ToneId; set({ [r.kind]: v }); playTone(v); }} className="glass-soft h-9 rounded-lg px-2 text-sm">
              {TONES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <button type="button" aria-label={`Preview ${r.label} sound`} onClick={() => playTone(p[r.kind])} className="btn-icon h-9 w-9"><Play className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </section>
  );
}
