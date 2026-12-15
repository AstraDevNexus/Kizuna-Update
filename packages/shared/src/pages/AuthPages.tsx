import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { TermsCheck } from "../components/LegalDialog";
import { AvatarPicker } from "../components/AvatarPicker";
import { Logo, NightScene } from "../components/Scenery";
import { AVATAR_PRESETS } from "../data/avatars";
import { useAuth } from "../contexts/AuthContext";
import { authMessage, login, logout, MIN_PASSWORD, register, resendVerification, resetPassword } from "../services/auth";
import { claimInvite, getMyInvite, isInviteExpired } from "../services/members";
import type { AvatarSpec } from "../types";

function Layout({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="relative flex min-h-full flex-col items-center justify-center overflow-y-auto px-5 py-8">
      <NightScene />
      <main className={`relative w-full ${wide ? "max-w-lg" : "max-w-sm"}`}>
        <div className="mb-7 flex flex-col items-center text-center">
          <Logo size={88} />
          <p className="mt-2 font-serif text-4xl font-medium tracking-wide">Kizuna</p>
          <p className="mt-1 text-xs tracking-[0.22em] text-ink-mute">Together, always.</p>
        </div>
        <div className="glass rounded-[1.5rem] p-6 shadow-2xl shadow-black/50">
          <h1 className="mb-4 text-xl font-semibold">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
function Field({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block text-sm"><span className="mb-1 block text-ink-soft">{label}</span>
      <input {...p} className="glass-soft h-12 w-full rounded-xl px-4 text-kz15 text-ink outline-none placeholder:text-ink-mute focus:border-lav-400/60" />
    </label>
  );
}
const Primary = ({ busy, children }: { busy?: boolean; children: ReactNode }) => (
  <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-lav-500 font-medium text-white transition-opacity disabled:opacity-60">{busy ? "Please wait…" : children}</button>
);
const Link = ({ onClick, children }: { onClick(): void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="text-sm text-lav-300 underline-offset-2 hover:underline">{children}</button>
);
const Err = ({ m }: { m: string }) => (m ? <p role="alert" className="rounded-lg bg-busy/15 px-3 py-2 text-sm text-busy">{m}</p> : null);
const Ok = ({ m }: { m: string }) => (m ? <p role="status" className="rounded-lg bg-ok/15 px-3 py-2 text-sm text-ok">{m}</p> : null);

/** Signed-out flow: sign in · register (invite-only) · reset password. */
export function SignedOutFlow() {
  const [view, setView] = useState<"login" | "register" | "forgot">("login");
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [err, setErr] = useState(""); const [info, setInfo] = useState(""); const [busy, setBusy] = useState(false);
  const [exists, setExists] = useState(false); const [agree, setAgree] = useState(false);
  const go = (v: typeof view) => { setView(v); setErr(""); setInfo(""); setExists(false); if (v !== "register") setPw2(""); setPw(""); };
  const run = async (e: FormEvent, fn: () => Promise<unknown>, after?: () => void) => {
    e.preventDefault(); setErr(""); setInfo(""); setBusy(true);
    try { await fn(); after?.(); } catch (x) { setErr(authMessage(x)); } finally { setBusy(false); }
  };

  if (view === "forgot") return (
    <Layout title="Reset password">
      <form className="space-y-4" onSubmit={(e) => run(e, () => resetPassword(email), () => setInfo("If that email has an account, a reset link is on its way."))}>
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Err m={err} /><Ok m={info} /><Primary busy={busy}>Send reset link</Primary>
        <div className="text-center"><Link onClick={() => go("login")}>Back to sign in</Link></div>
      </form>
    </Layout>
  );

  if (view === "register") {
    const mismatch = pw2.length > 0 && pw !== pw2;
    return (
      <Layout title="Join with your invite">
        <p className="mb-4 text-sm text-ink-soft">Kizuna is private. Use the email address the owner invited, then confirm it from the link we send.</p>
        <form className="space-y-4" onSubmit={(e) => { if (!agree) { e.preventDefault(); setErr("Please agree to the Terms of Use & Privacy to continue."); return; } if (pw.length < MIN_PASSWORD || pw !== pw2) { e.preventDefault(); setErr(mismatch ? "Passwords don’t match." : `Use at least ${MIN_PASSWORD} characters.`); return; } run(e, async () => { setExists(false); if ((await register(email, pw)) === "exists") setExists(true); }); }}>
          <Field label="Invited email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field label={`Password (${MIN_PASSWORD}+ characters)`} type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} />
          <Field label="Confirm password" type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {exists && (
            <div role="alert" className="space-y-2 rounded-lg bg-warn/15 px-3 py-3 text-sm text-ink">
              <p><b>{email.trim()}</b> already has a Kizuna account, and that account’s password is different from the one you just typed. Nothing was changed.</p>
              <p className="flex flex-wrap gap-x-4 gap-y-1"><Link onClick={() => { const e = email; go("login"); setEmail(e); }}>Sign in with your existing password</Link><Link onClick={() => { const e = email; go("forgot"); setEmail(e); }}>Reset password</Link></p>
            </div>)}
          <TermsCheck checked={agree} onChange={setAgree} />
          <Err m={err} /><Primary busy={busy}>Create account</Primary>
          <div className="text-center"><Link onClick={() => go("login")}>I already have an account</Link></div>
        </form>
      </Layout>
    );
  }
  return (
    <Layout title="Welcome back">
      <form className="space-y-4" onSubmit={(e) => run(e, () => login(email, pw))}>
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} />
        <Err m={err} /><Primary busy={busy}>Sign in</Primary>
        <div className="flex justify-between"><Link onClick={() => go("forgot")}>Forgot password?</Link><Link onClick={() => go("register")}>Have an invitation? Create an account</Link></div>
      </form>
    </Layout>
  );
}

export function VerifyEmail() {
  const { user, recheck } = useAuth();
  const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0); const [expired, setExpired] = useState(false);
  const last = useRef(0);
  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown((c) => c - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  const fail = (x: unknown) => { const code = (x as { code?: string })?.code ?? ""; setExpired(/token-expired|requires-recent-login|user-disabled/.test(code)); setErr(authMessage(x)); };
  /** Asks Firebase (not local state) whether the email is verified. Success changes the screen by itself. */
  const check = async (silent = false) => {
    if (!silent) { setBusy(true); setErr(""); setMsg(""); }
    last.current = Date.now();
    try {
      const verified = await recheck();
      if (!verified && !silent) setMsg(`Not verified yet. Open the link in the email we sent to ${user?.email}, then check again. (Look in spam too.)`);
    } catch (x) { if (!silent) fail(x); } finally { if (!silent) setBusy(false); }
  };
  // Coming back from the mail app: ask Firebase again, quietly.
  useEffect(() => {
    const f = () => { if (document.visibilityState === "visible" && Date.now() - last.current > 8000) void check(true); };
    document.addEventListener("visibilitychange", f); window.addEventListener("focus", f);
    return () => { document.removeEventListener("visibilitychange", f); window.removeEventListener("focus", f); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const resend = async () => {
    setBusy(true); setErr(""); setMsg("");
    try { await resendVerification(); setMsg(`Verification email sent to ${user?.email}.`); setCooldown(60); } catch (x) { fail(x); } finally { setBusy(false); }
  };
  return (
    <Layout title="Verify your email">
      <p className="mb-1 text-sm text-ink-soft">We sent a verification link to</p>
      <p className="mb-4 break-all rounded-lg bg-night-800/60 px-3 py-2 text-sm font-medium text-ink">{user?.email}</p>
      <p className="mb-4 text-sm text-ink-soft">Open the email, tap the link, then come back and check your status. Kizuna only continues once Firebase confirms the address.</p>
      <div className="space-y-3">
        <Err m={err} />{msg && <p role="status" className="rounded-lg bg-lav-500/15 px-3 py-2 text-sm text-ink-soft">{msg}</p>}
        {expired
          ? <button onClick={() => void logout()} className="h-12 w-full rounded-xl bg-lav-500 font-medium text-white">Sign in again</button>
          : (<>
            <button disabled={busy} onClick={() => void check()} className="h-12 w-full rounded-xl bg-lav-500 font-medium text-white disabled:opacity-60">{busy ? "Checking…" : "Check verification status"}</button>
            <button disabled={busy || cooldown > 0} onClick={() => void resend()} className="h-11 w-full rounded-xl border border-lav-400/30 text-sm disabled:opacity-60">{cooldown > 0 ? `Resend verification email (${cooldown}s)` : "Resend verification email"}</button>
          </>)}
        <div className="text-center"><Link onClick={() => void logout()}>Use a different account</Link></div>
      </div>
    </Layout>
  );
}

/** Verified but not yet a member: needs an invite + a free seat, then picks a name and avatar. */
export function ClaimInvite() {
  const { user, recheck, error } = useAuth();
  const [username, setUsername] = useState("");
  const [avatar, setAvatar] = useState<AvatarSpec>(AVATAR_PRESETS[0]);
  const [err, setErr] = useState(error); const [busy, setBusy] = useState(false); const [agree, setAgree] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!user?.email) return; if (!agree) { setErr("Please agree to the Terms of Use & Privacy to join."); return; } setErr(""); setBusy(true);
    try {
      const invite = await getMyInvite(user.email);
      if (!invite) { setErr(`${user.email} hasn’t been invited. Ask the owner to invite this exact address, then try again — or sign out and use the invited one.`); return; }
      if (isInviteExpired(invite)) { setErr("This invitation has expired. Ask the owner to send you a new one."); return; }
      await claimInvite(user.uid, user.email, username, avatar, invite.role);
      await recheck();
    } catch (x) { setErr(authMessage(x)); } finally { setBusy(false); }
  };
  return (
    <Layout title="Set up your profile" wide>
      <form className="space-y-5" onSubmit={submit}>
        <Field label="Username (2–24 characters)" required minLength={2} maxLength={24} value={username} onChange={(e) => setUsername(e.target.value)} />
        <div><p className="mb-2 text-sm text-ink-soft">Avatar</p><AvatarPicker value={avatar} onChange={setAvatar} /></div>
        <TermsCheck checked={agree} onChange={setAgree} />
        <Err m={err} /><Primary busy={busy}>Join Kizuna</Primary>
        <div className="text-center"><Link onClick={() => void logout()}>Sign out</Link></div>
      </form>
    </Layout>
  );
}

export function SetupRequired() {
  const { enterDemo } = useAuth();
  return (
    <Layout title="Connect your Firebase project" wide>
      <p className="mb-3 text-sm text-ink-soft">No Firebase settings were found. Copy <code className="rounded bg-night-800 px-1">apps/web/.env.example</code> to <code className="rounded bg-night-800 px-1">apps/web/.env.local</code>, fill in your project’s values, and restart. The README has the full step-by-step.</p>
      <button onClick={enterDemo} className="h-12 w-full rounded-xl border border-lav-400/30 text-sm font-medium">Preview the interface in demo mode</button>
      <p className="mt-2 text-xs text-ink-mute">Demo mode uses made-up people and messages stored only in this window. Nothing is saved or sent.</p>
    </Layout>
  );
}
