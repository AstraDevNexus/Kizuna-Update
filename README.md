# Kizuna — Together, always.

A private, anime-inspired hangout for a small circle of up to 20 people. One shared React codebase → Windows (Tauri 2) and Android (Capacitor).

**Status: release candidate (needs real-world testing).** Everything is built; read `SECURITY.md`, run `docs/TEST-PLAN.md` on real accounts, then follow `docs/RELEASE.md`. Without a Firebase project the app offers a clearly-labelled demo mode.

## Run it
Requires Node 20+ and npm.
```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run build
```
Resize the window: ≥1024px shows the desktop layout (sidebar · chat list · chat · info panel); below that, the mobile layout (home, bottom nav, full-screen chat).

## Structure
```
apps/web/              Vite host app (Tauri and Capacitor will both wrap its build)
apps/desktop/          reserved for Tauri 2
apps/android/          Capacitor 8 Android shell (see apps/android/README.md)
packages/shared/src/   components · pages · hooks · services · contexts · types · utils · styles · data
```
Desktop shell: see `apps/desktop/README.md`.
Platform APIs go through `services/platform.ts` (`PlatformAdapter`); shared components never import Tauri/Capacitor directly.

## Themes
Midnight (default), Deep Violet, Sakura Day — CSS variables in `styles/index.css`, switchable in Settings.

## Not yet built (by design)
Firebase auth/rules/invites (3), real messaging, presence, uploads (4), Capacitor/APK (5), Memories/Shared Space/Calendar/Time Capsule/Focus Room (6). No end-to-end encryption is claimed anywhere.

## Documents
- `firebase/README.md` — Firebase, Cloudinary, rules, every feature's backend setup
- `apps/desktop/README.md`, `apps/android/README.md` — build the Windows and Android apps
- `SECURITY.md` — what is and isn't protected, known limits
- `docs/TEST-PLAN.md` — the four-account test checklist
- `docs/RELEASE.md` — versioning, signing, building the final EXE and APK
- `npm run preflight` — pre-release checks · `npm run version -- X.Y.Z` — bump every version
