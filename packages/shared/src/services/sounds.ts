/** In-app notification sounds, made with Web Audio (no audio files). Settings are per device and stay on it. */
export type ToneId = "chime" | "pop" | "bell" | "drop" | "soft" | "none";
export type SoundKind = "direct" | "group" | "request" | "mention";
export interface SoundPrefs { enabled: boolean; vibrate: boolean; direct: ToneId; group: ToneId; request: ToneId; mention: ToneId }
/** The part the push sender needs, so closed-app notifications use the same sounds (stored with the notification settings). */
export interface SoundSync { on: boolean; vib: boolean; direct: ToneId; group: ToneId; request: ToneId; mention: ToneId }
export const toSync = (p: SoundPrefs): SoundSync => ({ on: p.enabled, vib: p.vibrate, direct: p.direct, group: p.group, request: p.request, mention: p.mention });
/** Android channel for a tone (a channel's sound is fixed once created, so each tone/vibration pair is its own channel). */
export const channelId = (tone: ToneId, vib: boolean) => `k_${tone}_${vib ? "v" : "n"}`;
export const TONES: { id: ToneId; label: string }[] = [
  { id: "chime", label: "Chime" }, { id: "pop", label: "Pop" }, { id: "bell", label: "Bell" }, { id: "drop", label: "Water drop" }, { id: "soft", label: "Soft" }, { id: "none", label: "Silent" },
];
const KEY = "kizuna.sound.v1";
export const DEFAULT_SOUND: SoundPrefs = { enabled: true, vibrate: true, direct: "chime", group: "pop", request: "bell", mention: "bell" };
export function getSoundPrefs(): SoundPrefs {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<SoundPrefs> | null; return { ...DEFAULT_SOUND, ...(v ?? {}) }; } catch { return DEFAULT_SOUND; }
}
export function setSoundPrefs(p: Partial<SoundPrefs>): SoundPrefs { const n = { ...getSoundPrefs(), ...p }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* blocked */ } return n; }

let ctx: AudioContext | null = null;
const audio = () => { try { ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); if (ctx.state === "suspended") void ctx.resume(); return ctx; } catch { return null; } };
// Browsers only allow sound after the person has touched the page once; prime the context on the first touch.
if (typeof window !== "undefined") { const prime = () => { audio(); window.removeEventListener("pointerdown", prime); }; window.addEventListener("pointerdown", prime, { once: true }); }

const SHAPES: Record<Exclude<ToneId, "none">, { f: number; t: number; d: number; type?: OscillatorType; g?: number }[]> = {
  chime: [{ f: 880, t: 0, d: .18 }, { f: 1320, t: .12, d: .32 }],
  pop: [{ f: 520, t: 0, d: .09, type: "triangle", g: .5 }, { f: 780, t: .05, d: .1, type: "triangle", g: .4 }],
  bell: [{ f: 1046, t: 0, d: .6, g: .35 }, { f: 1568, t: 0, d: .45, g: .2 }],
  drop: [{ f: 1200, t: 0, d: .07 }, { f: 700, t: .06, d: .16 }],
  soft: [{ f: 440, t: 0, d: .3, type: "sine", g: .3 }],
};
export function playTone(id: ToneId) {
  if (id === "none") return; const c = audio(); if (!c) return;
  const now = c.currentTime;
  for (const n of SHAPES[id]) {
    const o = c.createOscillator(), g = c.createGain(); o.type = n.type ?? "sine"; o.frequency.value = n.f;
    const peak = n.g ?? .4; g.gain.setValueAtTime(0.0001, now + n.t); g.gain.exponentialRampToValueAtTime(peak, now + n.t + .015); g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
    o.connect(g).connect(c.destination); o.start(now + n.t); o.stop(now + n.t + n.d + .05);
  }
}
let last = 0;
/** Sound + vibration for a message that arrives while the app is on screen. Throttled so a burst doesn't stack up. */
export function notifySound(kind: SoundKind) {
  const p = getSoundPrefs(); if (!p.enabled || Date.now() - last < 700) return; last = Date.now();
  playTone(p[kind]); if (p.vibrate) { try { navigator.vibrate?.(kind === "request" || kind === "mention" ? [60, 40, 60] : 40); } catch { /* unsupported */ } }
}
