# Notifications

How message, group and contact-request notifications work, what you set up once, and what has been tested.

## How it works (no paid Firebase plan needed)
1. When someone sends a message (or a contact request), their app asks a small **sender service** to notify the others. The service is `api/push.js`, a free Vercel serverless function (not a Firebase Cloud Function).
2. The service checks the caller's Firebase sign-in, checks they really belong to that chat (or have a pending request to that person), reads each recipient's **notification settings** and **device tokens** from Firestore, and sends through Firebase Cloud Messaging (FCM).
3. Android and browsers receive the push; tapping it opens the conversation.

Message text is never sent unless a recipient chose "Who sent it and the text". The default notification says only "New message".

| Platform | How notifications arrive |
|---|---|
| Android | FCM push (works when the app is closed). |
| Web | FCM Web Push through a service worker (works when the tab is closed, if the browser is running). |
| Windows | No push channel exists for the app. Kizuna notifies you while it is running. Closing the window keeps it running in the system tray; use **Quit** in the tray menu to stop it. |

Duplicates: one notification per message per device. Each chat's notification has a fixed tag, so a newer one replaces the older one. A device that has push turned on stops showing its own local notifications. A chat you have open on screen doesn't notify you. Muted chats and switched-off types are skipped by the sender.

## One-time setup
1. **Firebase console → Project settings → Cloud Messaging**: make sure Cloud Messaging API (V1) is enabled. For browser push, create a **Web Push certificate** and put the key in `VITE_FIREBASE_VAPID_KEY`.
2. **Firebase console → Project settings → Service accounts → Generate new private key.** In Vercel (Settings → Environment Variables) add it as `FIREBASE_SERVICE_ACCOUNT` (the whole JSON). Never commit this file.
3. Deploy the repository to Vercel. Your sender address is `https://YOUR-SITE.vercel.app/api/push`. Put it in `VITE_PUSH_API_URL` for **every** build (web, desktop, Android; in the GitHub secret `ENV_LOCAL` too).
4. **Android:** Firebase console → add an Android app with package `app.kizuna.mobile` (the `applicationId` in `apps/android/android/app/build.gradle`) → download `google-services.json` into `apps/android/android/app/`. For CI, store its contents as the GitHub secret `GOOGLE_SERVICES_JSON`.
5. Deploy rules: `firebase deploy --only firestore:rules,database --config firebase/firebase.json`.
6. In the app: **Settings → Notifications → Turn on push on this device**.

## The test button
**Send test notification** sends a real push to your own devices and then waits up to 15 seconds for it to arrive on **this** device. It says "Delivered" only if the push actually reached the device. If Firebase accepts it but the device never receives it, it says so. Where push isn't available (Windows) it sends a local notification and says that it was shown by the system.

## Tested here, and not
Type-check, the production build and the settings screen in a browser (demo mode) were checked. **Not tested:** real FCM delivery on Android, the installed Windows build (including the tray), browser push, and the Vercel function with a real service account. None of those can be run in the environment this was written in, so please test them before relying on them.

## Limits
- The sender only announces a message the caller sent in the last two minutes, so a message sent while offline (queued) won't push.
- Scheduled (time-locked) messages don't push when they unlock.
- Android shows the app icon in the notification; a dedicated monochrome status-bar icon isn't included.
