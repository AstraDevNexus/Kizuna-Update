/**
 * Custom fonts. Files are validated, then stored ONLY in this device's IndexedDB (never uploaded) and registered with the
 * browser's FontFace API from raw bytes. A font file is never executed as code or HTML: it is parsed by the browser's font engine only.
 */
export const MAX_FONT_BYTES = 8 * 1024 * 1024;
export interface StoredFont { id: string; name: string; family: string; format: "ttf" | "otf" | "woff2"; size: number; hash: string; addedAt: number }
interface Row extends StoredFont { data: ArrayBuffer }

/** Characters the custom font lacks fall through to these (per glyph), so Marathi/Hindi never show empty boxes. */
export const FALLBACK_STACK = `"Noto Sans Devanagari","Nirmala UI","Mangal","Kohinoor Devanagari","Noto Sans","Segoe UI",system-ui,sans-serif`;
const DB = "kizuna-fonts", STORE = "fonts";
const KEY_APP = "kizuna.font.app", KEY_CHAT = "kizuna.font.chat";

const open = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error ?? new Error("Local storage isn’t available."));
});
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try { return await new Promise<T>((res, rej) => { const q = f(db.transaction(STORE, mode).objectStore(STORE)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); } finally { db.close(); }
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const loaded = new Map<string, FontFace>();

/** Detects the real format from the first bytes, not from the file name. */
export function sniffFormat(buf: ArrayBuffer): StoredFont["format"] | null {
  const v = new DataView(buf); if (buf.byteLength < 12) return null;
  const tag = String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3));
  if (tag === "wOF2") return "woff2"; if (tag === "OTTO") return "otf";
  if (v.getUint32(0) === 0x00010000 || tag === "true") return "ttf";
  return null; // includes .ttc collections, .woff (v1), HTML, images…
}
const cleanName = (file: string) => file.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} _-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Custom font";

async function register(row: Row) {
  if (loaded.has(row.id)) return;
  const ff = new FontFace(row.family, row.data.slice(0), { display: "swap" });
  await ff.load(); document.fonts.add(ff); loaded.set(row.id, ff);
}

export async function listFonts(): Promise<StoredFont[]> {
  const rows = await tx<Row[]>("readonly", (s) => s.getAll());
  return rows.map(({ data: _d, ...m }) => m).sort((a, b) => a.addedAt - b.addedAt);
}
/** Make every stored font available for previews. */
export async function loadAllFonts() { for (const r of await tx<Row[]>("readonly", (s) => s.getAll())) await register(r).catch(() => {}); }

export async function importFont(file: File): Promise<StoredFont> {
  if (!/\.(ttf|otf|woff2)$/i.test(file.name)) throw new Error("Choose a .ttf, .otf or .woff2 font file.");
  if (file.size === 0) throw new Error("That file is empty.");
  if (file.size > MAX_FONT_BYTES) throw new Error("Font files must be 8 MB or smaller.");
  const data = await file.arrayBuffer();
  const format = sniffFormat(data); if (!format) throw new Error("That doesn’t look like a valid font file (.ttf, .otf or .woff2).");
  const hash = hex(await crypto.subtle.digest("SHA-256", data));
  const existing = (await listFonts()).find((f) => f.hash === hash); if (existing) throw new Error(`“${existing.name}” is already imported.`);
  const id = hash.slice(0, 16); const row: Row = { id, name: cleanName(file.name), family: `kz-${id}`, format, size: file.size, hash, addedAt: Date.now(), data };
  try { await register(row); } catch { throw new Error("That font file is damaged or unsupported, so it wasn’t imported."); }
  await tx("readwrite", (s) => s.put(row));
  const { data: _d, ...meta } = row; return meta;
}

export async function removeFont(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  const f = loaded.get(id); if (f) { document.fonts.delete(f); loaded.delete(id); }
  if (selected().app === id) setFont("app", null); if (selected().chat === id) setFont("chat", null);
}

export const selected = () => { try { return { app: localStorage.getItem(KEY_APP) || null, chat: localStorage.getItem(KEY_CHAT) || null }; } catch { return { app: null, chat: null }; } };
export function setFont(scope: "app" | "chat", id: string | null, fam?: string) {
  try { if (id) localStorage.setItem(scope === "app" ? KEY_APP : KEY_CHAT, id); else localStorage.removeItem(scope === "app" ? KEY_APP : KEY_CHAT); } catch { /* storage blocked */ }
  void applyFonts(fam ? { [id as string]: fam } : undefined);
}
export const restoreDefaultFonts = () => { setFont("app", null); setFont("chat", null); };

/** Applies the saved choices to the page. If a saved font can't load, the default font is used (nothing breaks). */
export async function applyFonts(_hint?: Record<string, string>) {
  const root = document.documentElement; const sel = selected();
  const rows = (sel.app || sel.chat) ? await tx<Row[]>("readonly", (s) => s.getAll()).catch(() => [] as Row[]) : [];
  const stack = async (id: string | null) => {
    const r = id ? rows.find((x) => x.id === id) : undefined; if (!r) return null;
    try { await register(r); return `"${r.family}",${FALLBACK_STACK}`; } catch { return null; }
  };
  const app = await stack(sel.app), chat = await stack(sel.chat);
  if (app) root.style.setProperty("--font-app", app); else root.style.removeProperty("--font-app");
  if (chat) { root.style.setProperty("--font-chat", chat); root.dataset.chatFont = "1"; } else { root.style.removeProperty("--font-chat"); delete root.dataset.chatFont; }
}
