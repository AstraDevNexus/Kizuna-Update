import type { Message } from "../types";
import type { Payload } from "./e2ee";

export interface OpenedItem { m: Message; p?: Payload }
const EMOJI_MAX = 16;

/**
 * Edits and reactions in encrypted chats are small encrypted events stored next to the messages.
 * This folds them into the messages they point at. An edit only counts if its author wrote the original message;
 * a reaction counts from any member (latest one per person wins). Events that can't be read, or point at nothing, are ignored.
 */
export function applyEvents(items: OpenedItem[]): Message[] {
  const out = new Map<string, Message>(); const order: string[] = [];
  for (const { m } of items) if (!m.ev) { out.set(m.id, m); order.push(m.id); }
  const own = new Set<string>(); // messages already copied, so the originals from the snapshot are never mutated
  const mine = (id: string) => { const t = out.get(id); if (!t) return undefined; if (!own.has(id)) { const c = { ...t, reactions: { ...(t.reactions ?? {}) } }; out.set(id, c); own.add(id); return c; } return t; };
  for (const { m, p } of items) {
    if (!m.ev || !p || p.v !== 1 || typeof p.target !== "string") continue;
    const t = mine(p.target); if (!t) continue;
    if (p.t === "edit") {
      if (p.s !== t.senderId || t.deleted || t.locked || typeof p.text !== "string" || !p.text.trim()) continue;
      t.text = p.text; t.edited = true;
    } else if (p.t === "react") {
      const r: Record<string, string[]> = {};
      for (const [e, who] of Object.entries(t.reactions ?? {})) { const w = who.filter((u) => u !== p.s); if (w.length) r[e] = w; }
      if (typeof p.emoji === "string" && p.emoji && p.emoji.length <= EMOJI_MAX) r[p.emoji] = [...(r[p.emoji] ?? []), p.s];
      t.reactions = r;
    }
  }
  return order.map((id) => out.get(id)!);
}
