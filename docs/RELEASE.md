# Releasing Kizuna

Do this only after `docs/TEST-PLAN.md` passes.

## 0. Prepare
```bash
npm install
npm run version -- 1.0.0     # sets the version everywhere (packages, Tauri, Cargo, Android versionCode/Name, Settings screen)
npm run preflight            # must say READY (it checks config, secrets, rules, icons, typecheck)
npx firebase deploy --only firestore:rules,database --config firebase/firebase.json --project YOUR_PROJECT_ID
```
`apps/web/.env.local` is **baked into the apps at build time** — use the production Firebase project's values, `VITE_USE_EMULATORS=false`.

## 1. Windows installer
```bash
npm run desktop:build
```
Output: `apps/desktop/src-tauri/target/release/bundle/nsis/Kizuna_<version>_x64-setup.exe`.
- It is **unsigned**, so Windows SmartScreen warns ("More info → Run anyway"). Code signing needs a paid certificate; optional for four people.
- There is **no auto-update**. Send each new installer to your friends; installing over the old one keeps their data.
- Record the checksum so friends can verify it: `certutil -hashfile Kizuna_1.0.0_x64-setup.exe SHA256`.

## 2. Android — signed release APK
One-time: create your signing key and **back it up somewhere safe** (a password manager + an offline copy). If you lose it, you can never ship an update that installs over the old app — everyone would have to uninstall first.
```bash
keytool -genkeypair -v -keystore kizuna-release.jks -alias kizuna -keyalg RSA -keysize 4096 -validity 10000
```
Put the file in `apps/android/android/` and create `apps/android/android/keystore.properties` (git-ignored):
```
storeFile=kizuna-release.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=kizuna
keyPassword=YOUR_KEY_PASSWORD
```
Build:
```bash
npm run android:release            # Windows   (macOS/Linux: npm run release:unix -w @kizuna/android)
```
Output: `apps/android/android/app/build/outputs/apk/release/app-release.apk`. Verify it's signed:
`"%ANDROID_HOME%\build-tools\<ver>\apksigner" verify --print-certs app-release.apk`
Without `keystore.properties` you get `app-release-unsigned.apk`, which Android won't install.
Install: copy to the phone and open it ("install unknown apps" must be allowed for your file manager), or `adb install app-release.apk`. Each update needs a higher version — `npm run version` handles `versionCode`.

## 3. Optional hardening before you ship
- **Content Security Policy for Android/web builds** (the Windows app already has one): `KIZUNA_CSP=1 npm run android:release`. Verified against the demo UI; **not yet verified against live Firebase/Cloudinary** — test sign-in, chat, uploads and presence on a build before distributing it. If something breaks, rebuild without it.
- Turn on **Firebase App Check** and set a **budget alert** (see `SECURITY.md`).
- Turn on 2-step verification for the Google account that owns the Firebase project — it can read everything.

## 4. Rolling back
- App: reinstall the previous installer/APK (Android needs the same key; a *lower* `versionCode` won't install over a higher one — uninstall first, which deletes local data).
- Rules: `git checkout <previous-commit> -- firebase/` then deploy the rules again.

## 5. After release
- Keep the keystore, its passwords and the `.env.local` values backed up.
- Record what you shipped: version, date, git commit (`git rev-parse --short HEAD`), installer checksums.

## 6. One-repository releases with GitHub Actions
Pushing a tag builds the Windows installer and the signed Android APK and attaches both (plus `SHA256SUMS.txt`) to one GitHub Release. The in-app **Check for updates** button reads that release and offers the file for the device it runs on: the `.exe` installer on Windows, the `.apk` on Android, and "Reload to update" in the browser (Netlify redeploys the web app when you push to `main`).

One-time: in the repository, Settings → Secrets and variables → Actions, add secrets
`ENV_LOCAL` (the full contents of `apps/web/.env.local`), `ANDROID_KEYSTORE_BASE64` (`base64 -w0 kizuna-release.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
Set `VITE_UPDATE_REPO=owner/repo` in `ENV_LOCAL`.

Each release: `npm run version -- 1.0.1`, commit, push, then `git tag v1.0.1 && git push origin v1.0.1`.
The update check reads GitHub without signing in, so the repository holding the releases must be **public**. If your code repository is private, create a separate public repository for releases, set `VITE_UPDATE_REPO` to it, add the Actions variable `RELEASES_REPO` and a token secret `RELEASES_TOKEN` with write access to it.
