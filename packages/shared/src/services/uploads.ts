/** Cloudinary UNSIGNED uploads. Only the cloud name + preset name live in the app — never the API secret. */
const cloud = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const preset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
export const isUploadConfigured = Boolean(cloud && preset);

export const MAX_BYTES = 10 * 1024 * 1024;
const IMAGE_OK = /^image\/(jpeg|png|webp|gif)$/;
const FILE_OK = /\.(pdf|txt|md|csv|json|docx?|xlsx?|pptx?|zip|7z|rar|mp3|m4a|wav|mp4|mov|webm)$/i;

/** Throws a user-facing Error if the file is not acceptable. */
export function validateFile(f: File, kind: "image" | "file") {
  if (f.size > MAX_BYTES) throw new Error("Files must be 10 MB or smaller.");
  if (kind === "image" ? !IMAGE_OK.test(f.type) : !FILE_OK.test(f.name)) throw new Error(kind === "image" ? "Please choose a JPG, PNG, WebP or GIF image." : "That file type isn't allowed.");
}

/** Downscale big photos (max 1600px, JPEG 85%) before upload. GIFs and small files are left alone. */
export async function compressImage(f: File): Promise<Blob> {
  if (f.type === "image/gif" || f.size < 300 * 1024) return f;
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
    return out && out.size < f.size ? out : f;
  } catch { return f; }
}

export function uploadToCloudinary(file: Blob, name: string, onProgress?: (pct: number) => void): Promise<{ url: string; bytes: number }> {
  if (!isUploadConfigured) return Promise.reject(new Error("Uploads aren't set up yet (see README → Cloudinary)."));
  return new Promise((resolve, reject) => {
    const form = new FormData(); form.append("file", file, name); form.append("upload_preset", preset!);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${cloud}/auto/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
    xhr.onload = () => {
      try {
        const r = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && typeof r.secure_url === "string") resolve({ url: r.secure_url, bytes: r.bytes ?? file.size });
        else reject(new Error(r?.error?.message ? `Upload rejected: ${r.error.message}` : "Upload failed."));
      } catch { reject(new Error("Upload failed.")); }
    };
    xhr.send(form);
  });
}

/** Profile pictures: centre-crop to a square, 512px, JPEG (animated GIFs are kept as they are, if small). */
export async function makeAvatarBlob(f: File): Promise<Blob> {
  validateFile(f, "image");
  if (f.type === "image/gif") { if (f.size > 2 * 1024 * 1024) throw new Error("Animated profile pictures must be 2 MB or smaller."); return f; }
  const bmp = await createImageBitmap(f).catch(() => { throw new Error("That image couldn’t be read. Try a different one."); });
  const side = Math.min(bmp.width, bmp.height), out = Math.min(512, side);
  const c = document.createElement("canvas"); c.width = c.height = out;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88));
  if (!blob) throw new Error("That image couldn’t be processed.");
  return blob;
}
