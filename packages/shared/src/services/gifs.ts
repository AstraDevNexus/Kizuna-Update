import { collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, type Unsubscribe } from "firebase/firestore";
import { fb } from "./firebase";
import { uploadToCloudinary } from "./uploads";

export const MAX_GIF_BYTES = 8 * 1024 * 1024;
export interface SavedGif { id: string; name: string; url: string; size: number }

/** GIF files only — checked by type AND by the file signature, so a renamed PNG isn’t accepted as an animation. */
export async function validateGif(f: File) {
  if (f.type !== "image/gif" && !/\.gif$/i.test(f.name)) throw new Error("Please choose a GIF file.");
  if (f.size > MAX_GIF_BYTES) throw new Error("GIFs must be 8 MB or smaller.");
  const head = new TextDecoder("latin1").decode(await f.slice(0, 6).arrayBuffer());
  if (head !== "GIF87a" && head !== "GIF89a") throw new Error("That file isn’t a valid GIF.");
}

export function watchGifs(uid: string, cb: (g: SavedGif[]) => void, onErr: (e: Error) => void): Unsubscribe {
  const { db } = fb();
  return onSnapshot(query(collection(db, "members", uid, "gifs"), orderBy("createdAt", "desc")),
    (s) => cb(s.docs.map((d) => ({ id: d.id, name: String(d.data().name), url: String(d.data().url), size: Number(d.data().size) }))), onErr);
}

/** Uploads the original file untouched (no re-encoding, so it stays animated) and adds it to the collection. */
export async function importGif(uid: string, f: File, onProgress?: (n: number) => void) {
  await validateGif(f);
  const up = await uploadToCloudinary(f, f.name, onProgress);
  const ref = doc(collection(fb().db, "members", uid, "gifs"));
  await setDoc(ref, { name: f.name.slice(0, 120), url: up.url, size: up.bytes, createdAt: serverTimestamp() });
}
export const removeGif = (uid: string, id: string) => deleteDoc(doc(fb().db, "members", uid, "gifs", id));
