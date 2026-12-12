import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User,
} from "firebase/auth";
import { clearIndexedDbPersistence, terminate } from "firebase/firestore";
import { fb } from "./firebase";

export const MIN_PASSWORD = 10;
export const watchAuth = (cb: (u: User | null) => void) => onAuthStateChanged(fb().auth, cb);
export const login = (email: string, pw: string) => signInWithEmailAndPassword(fb().auth, email.trim(), pw);
/**
 * Signs out AND wipes everything cached on this device: Firestore keeps an offline copy of messages in IndexedDB, and
 * that copy would otherwise survive a sign-out. The page reloads so the app starts clean.
 */
export async function logout() {
  const { auth, db } = fb();
  await signOut(auth);
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch { /* best effort */ }
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("kizuna.") && !["kizuna.theme"].includes(k)) localStorage.removeItem(k); } catch { /* ignore */ }
  window.location.reload();
}
export const resetPassword = (email: string) => sendPasswordResetEmail(fb().auth, email.trim());

export type RegisterResult = "created" | "signedIn" | "exists";
/**
 * Join with an invite. If the email already has an account we never touch that account: we try to sign in with the password
 * that was typed (so someone who registered earlier just gets in), and if it doesn't match we report "exists" so the UI can
 * point to sign-in / password reset. The invite itself is checked later by the security rules (verified email + matching invite).
 */
export async function register(email: string, pw: string): Promise<RegisterResult> {
  const clean = email.trim();
  try {
    const cred = await createUserWithEmailAndPassword(fb().auth, clean, pw);
    try { await sendEmailVerification(cred.user); } catch { /* the verification screen offers "Resend" */ }
    return "created";
  } catch (e) {
    if ((e as { code?: string }).code !== "auth/email-already-in-use") throw e;
    try { await signInWithEmailAndPassword(fb().auth, clean, pw); return "signedIn"; }
    catch (e2) {
      const c = (e2 as { code?: string }).code;
      if (c === "auth/invalid-credential" || c === "auth/wrong-password") return "exists";
      throw e2;
    }
  }
}
export function resendVerification() {
  const u = fb().auth.currentUser;
  if (!u) return Promise.reject(Object.assign(new Error("signed out"), { code: "auth/user-token-expired" }));
  return sendEmailVerification(u);
}

/** After the user clicks the email link: refresh the user AND the ID token so rules see email_verified=true. */
export async function refreshVerification(): Promise<boolean> {
  const u = fb().auth.currentUser;
  if (!u) throw Object.assign(new Error("signed out"), { code: "auth/user-token-expired" });
  await u.reload(); await u.getIdToken(true);
  return u.emailVerified;
}

/** Friendly messages for Firebase errors. */
export function authMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  switch (code) {
    case "auth/invalid-credential": case "auth/wrong-password": case "auth/user-not-found": case "auth/invalid-email":
      return "Email or password didn’t match.";
    case "auth/too-many-requests": return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/network-request-failed": return "Can’t reach the server. Check your connection.";
    case "auth/weak-password": return `Use at least ${MIN_PASSWORD} characters.`;
    case "auth/email-already-in-use": return "This email already has a Kizuna account. Sign in, or reset your password.";
    case "auth/user-token-expired": case "auth/requires-recent-login": case "auth/id-token-expired": return "Your session expired. Please sign in again.";
    case "auth/user-disabled": return "This account has been disabled.";
    case "permission-denied": return "That isn’t allowed. Kizuna may be full (4/4), or this email hasn’t been invited.";
    default: return "Something went wrong. Please try again.";
  }
}
