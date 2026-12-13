/** Small byte/base64 helpers shared by the crypto modules. */
export const b64 = (u: Uint8Array | ArrayBuffer): string => {
  const a = u instanceof Uint8Array ? u : new Uint8Array(u); let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = (s: string): Uint8Array => { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; };
export const toAB = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
export const utf8 = (s: string) => new TextEncoder().encode(s);
export const unutf8 = (u: Uint8Array | ArrayBuffer) => new TextDecoder().decode(u);
export const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export const equalBytes = (a: ArrayBuffer | Uint8Array, b: ArrayBuffer | Uint8Array) => {
  const x = new Uint8Array(a instanceof Uint8Array ? a : a), y = new Uint8Array(b instanceof Uint8Array ? b : b);
  if (x.length !== y.length) return false; let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
};
