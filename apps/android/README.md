# Kizuna Android (Capacitor 8)

The Android app is the same React code as the desktop app, wrapped in a native shell. The generated native project lives in `apps/android/android/` (it is committed so you can open it directly).

## One-time setup (Windows)
1. Install **Android Studio** (https://developer.android.com/studio). It bundles JDK 21.
2. Open it once → **More Actions → SDK Manager** → *SDK Platforms*: tick **Android 16 (API 36)**; *SDK Tools*: tick **Android SDK Build-Tools** and **Platform-Tools**. Apply.
3. Set `JAVA_HOME` to Android Studio's bundled JDK, e.g. `C:\Program Files\Android\Android Studio\jbr`, and `ANDROID_HOME` to `C:\Users\<you>\AppData\Local\Android\Sdk` (only needed for command-line builds; Android Studio sets them itself).
4. Make sure `apps/web/.env.local` exists (Firebase + Cloudinary values). **These are baked into the app at build time.**

## Build and run
```bash
npm install
npm run android:sync     # builds the web app and copies it into the Android project
npm run android:open     # opens Android Studio → press ▶ Run (phone with USB debugging, or an emulator)
```
Or build an installable APK from the command line:
```bash
npm run android:apk      # Windows.  (macOS/Linux: npm run apk:unix -w @kizuna/android)
```
Output: `apps/android/android/app/build/outputs/apk/debug/app-debug.apk`. Copy it to a phone, allow "install unknown apps" for your file manager, and open it. The first Gradle build downloads dependencies and can take 5–10 minutes.

**Every time you change the web code, run `npm run android:sync` again before building.**

## What's Android-specific
- **Layout:** phones use the mobile layout (home, bottom navigation, full-screen chat), with 44 px touch targets and edge-to-edge insets handled by Capacitor's `SystemBars` plugin (`env(safe-area-inset-*)`).
- **Keyboard:** the web view is padded above the keyboard, and the message list stays pinned to the newest message.
- **Back button / gesture:** closes an open dialog or menu → returns from a chat or section to the chat list → on the chat list, sends the app to the background (you stay signed in).
- **Pickers:** the image and file buttons use Android's system photo/file picker.
- **Notifications:** asked for on first sign-in (Android 13+). Previews follow Settings → *What notifications reveal* (default: just "New message"), and lock-screen content is hidden. Tapping one opens that chat.
- **Privacy hardening:** no cloud backup of app data, no cleartext HTTP, web-view debugging off, dark splash to avoid a white flash.
- **Calendar reminders:** scheduled with Android's alarm service for the next two weeks, so they fire even when Kizuna is closed (possibly a few minutes late). Tapping one opens the calendar.
- **Time-capsule alerts:** like calendar reminders, an OS alarm is set for each capsule's unlock time, so you hear about it even if Kizuna is closed. Tapping it opens the Time Capsule tab.
- **Icons:** launcher (adaptive + round), splash and notification icons are generated from the Kizuna emblem.

## Known limits
- **Notifications only arrive while the app is running** (open, or recently backgrounded). Reliable "app closed" push needs Firebase Cloud Messaging **plus a server to send it**, which the free no-backend setup doesn't have. Android's battery saver can also stop a backgrounded app.
- The APK is **debug-signed** — fine for you and three friends, but it can't go on the Play Store. Build a properly signed release with `npm run android:release` when you are ready.
- Not yet tested on a real device (I couldn't run Android tooling in my environment) — expect a round of small fixes after your first run.

## Building on your PC: Android SDK required
`npm run android:apk` needs the Android SDK and JDK 17 or newer. Install Android Studio (it includes both), open it once so it downloads the SDK, then either set the `ANDROID_HOME` environment variable to the SDK folder (usually `C:\Users\<you>\AppData\Local\Android\Sdk`) or create `apps/android/android/local.properties` with:
```
sdk.dir=C\:\\Users\\<you>\\AppData\\Local\\Android\\Sdk
```
