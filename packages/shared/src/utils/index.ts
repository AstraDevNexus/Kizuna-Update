import type { PresenceStatus } from "../types";
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export const fmtTime = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export const statusLabel: Record<PresenceStatus, string> = {
  available: "Available", busy: "Busy", studying: "Studying", gaming: "Gaming", away: "Away", offline: "Offline",
};
export const statusEmoji: Record<PresenceStatus, string> = {
  available: "🟢", busy: "⛔", studying: "📚", gaming: "🎮", away: "🌙", offline: "⚫",
};
export const statusColor: Record<PresenceStatus, string> = {
  available: "bg-ok", busy: "bg-busy", studying: "bg-ok", gaming: "bg-ok", away: "bg-warn", offline: "bg-ink-mute",
};
export const isOnline = (s: PresenceStatus) => s !== "offline" && s !== "away";
export const timeAgo = (t: number) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString([], { day: "numeric", month: "short" });
};
export const timerLabel = (sec: number) => (sec === 0 ? "Off" : sec === 3600 ? "1 hour" : sec === 86400 ? "24 hours" : `${Math.round(sec / 86400)} days`);
export const leftLabel = (until: number, now: number) => {
  const s = Math.max(0, Math.round((until - now) / 1000));
  // minutes round up; hours/days round to nearest so a fresh 1-hour message reads "1h", not "2h"
  return s < 3600 ? `${Math.max(1, Math.ceil(s / 60))}m` : s < 86400 ? `${Math.max(1, Math.round(s / 3600))}h` : `${Math.max(1, Math.round(s / 86400))}d`;
};
export const durationLabel = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
export const focusMeta = {
  studying: { label: "Studying", emoji: "📚" }, working: { label: "Working", emoji: "💼" },
  gaming: { label: "Gaming", emoji: "🎮" }, break: { label: "Taking a break", emoji: "☕" },
} as const;
export const fmtBytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export const untilLabel = (ms: number) => {
  const m = Math.ceil(ms / 60000);
  if (m < 60) return `${Math.max(1, m)} min`;
  const h = Math.ceil(m / 60); if (h < 48) return `${h} hours`;
  const d = Math.ceil(h / 24); if (d < 60) return `${d} days`;
  return `${Math.round(d / 30)} months`;
};
export const monthLabel = (t: number) => new Date(t).toLocaleDateString([], { month: "long", year: "numeric" });

/** Turns a failed Firebase write into something a person can act on. A "permission-denied" usually means the newest rules haven't been deployed. */
export function explainWrite(e: unknown, fallback: string): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === "permission-denied") return "Firebase refused this change. The newest security rules probably aren’t deployed yet. Deploy firebase/firestore.rules (see the setup guide) and try again.";
  if (code === "unavailable") return "No connection to Firebase. Check your internet and try again.";
  return e instanceof Error && !code ? e.message : fallback;
}
