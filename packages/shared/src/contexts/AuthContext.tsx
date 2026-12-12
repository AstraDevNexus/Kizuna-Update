import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import { isFirebaseConfigured } from "../services/firebase";
import { refreshVerification, watchAuth } from "../services/auth";
import { ensurePrivateRecord, getMyProfile, watchMembers, type Profile } from "../services/members";

export type AuthStatus = "unconfigured" | "loading" | "signedOut" | "unverified" | "needsClaim" | "ready" | "demo";
interface AuthState {
  status: AuthStatus; user: User | null; profile: Profile | null; members: Profile[]; error: string;
  /** Re-reads the account from Firebase; resolves true only if Firebase says the email is verified. */
  recheck(): Promise<boolean>; enterDemo(): void;
}
const Ctx = createContext<AuthState | null>(null);
export const useAuth = () => { const c = useContext(Ctx); if (!c) throw new Error("AuthProvider missing"); return c; };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(isFirebaseConfigured ? "loading" : "unconfigured");
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [members, setMembers] = useState<Profile[]>([]);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    return watchAuth((u) => { setUser(u); setProfile(null); setMembers([]); setStatus(u ? "loading" : "signedOut"); setTick((t) => t + 1); });
  }, []);

  // Decide the stage for the signed-in user.
  useEffect(() => {
    if (!user) return;
    let off = false;
    (async () => {
      try {
        if (!user.emailVerified) { if (!off) setStatus("unverified"); return; }
        const p = await getMyProfile(user.uid);
        if (off) return;
        if (p) { setProfile(p); setStatus("ready"); if (user.email) ensurePrivateRecord(user.uid, user.email).catch(() => {}); } else setStatus("needsClaim");
      } catch { if (!off) { setError("Couldn’t load your profile. Check your connection."); setStatus("needsClaim"); } }
    })();
    return () => { off = true; };
  }, [user, tick]);

  // Live member list once I'm in.
  useEffect(() => {
    if (status !== "ready") return;
    return watchMembers(setMembers, () => setError("Couldn’t load members."));
  }, [status]);
  useEffect(() => { const me = members.find((m) => m.uid === user?.uid); if (me) setProfile(me); }, [members, user]);

  const recheck = useCallback(async () => { const verified = await refreshVerification(); setTick((t) => t + 1); return verified; }, []);
  const enterDemo = useCallback(() => setStatus("demo"), []);
  const value = useMemo(() => ({ status, user, profile, members, error, recheck, enterDemo }), [status, user, profile, members, error, recheck, enterDemo]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
