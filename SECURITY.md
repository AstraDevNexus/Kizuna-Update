# Kizuna — security notes

Kizuna is a private space for a small circle of up to 20 people. This is an honest description of what protects it, what doesn't, and what has and hasn't been verified.

## What Kizuna does NOT claim
- **It is not end-to-end encrypted.** Messages are protected in transit (TLS) and at rest by Google, and access is limited by security rules, but Google and **whoever owns the Firebase project's Google account can read everything in the Firebase console**, including sealed Time Capsules. Do not describe Kizuna as E2EE.
- Files and photos are **not** access-controlled (see below).

## How access is controlled (all enforced by Google's servers, not by the app)
| Rule | Enforced by |
|---|---|
| Only invited, email-verified people become members; at most 4 | Firestore rules: one atomic batch (member + invite consumed + seat counter) |
| Non-members read and write nothing | every collection requires a `members/{uid}` document and a verified email |
| Private chats are visible only to their two people | `dm_<uidA>_<uidB>` ids checked by the rules; participants only |
| Roles can't be self-assigned; the owner role can't be granted or removed from the app | rules (`members` update) |
| Members can only edit/delete their own messages; hard delete only after a message has expired | rules |
| Disappearing-message timers can't be dodged or stretched | rules check `expiresAt` against the chat's timer (±10 min) |
| **Time Capsule contents can't be read before the unlock date** | content doc readable one at a time, compared with **Google's server clock** (`request.time`) |
| Presence is visible only to members | Realtime Database rules + an owner-managed email allow-list |
| Attachments can only point at your Cloudinary account; links must be http(s) | rules (`cloudUrl`, URL regex) |

## Review status
The rules (~400 lines) were written and **self-reviewed**, with ~40 automated test cases in `firebase/tests/`. **They have not been executed** in the environment they were written in (the Firebase emulator couldn't be downloaded). Treat them as untested until `npm run test:rules` passes on your machine. This is the single most important thing to do before relying on the app.

## Known limitations and residual risks
1. **Unapproved sign-up accounts can exist.** The free Firebase plan can't block sign-ups; strangers can create a bare account, but it can read and write nothing. Nothing is hard-coded to prevent this.
2. **No server-side rate limiting.** Only Firebase Auth's built-in throttling. Optional hardening: Firebase **App Check**. Set a **budget alert** on the Google Cloud project.
3. **Expired messages** are hidden by the app immediately and deleted from the database by members' apps (or an optional TTL policy). Until deleted, a member running a *modified* client could read them. Reply quotes keep a short copy of the original text for as long as the reply exists. Cloudinary files are not deleted.
4. **Cloudinary links are public-but-unguessable.** Anyone given a link can open it. The unsigned upload preset's name is in the app, so a determined person could upload junk to your free quota (not read or delete anything).
5. **Cached data on devices.** Firestore keeps an offline copy of messages on each device (browser/WebView storage, **not encrypted**). **Signing out wipes it**; the Android app also disables cloud backup. Use a device lock screen, and don't leave Kizuna signed in on shared computers.
6. **Self-asserted fields.** Unread counters and the Together activity feed can be written by any participant (cosmetic impact only). To-do list entries aren't validated item by item.
7. **Notifications:** previews are hidden by default ("New message"). Android notifications arrive only while the app is running; reminders and capsule alerts use the OS alarm service and may be a few minutes late.
8. **Presence setup is manual:** `config/ownerUid` and the owner's `allow` entry in the Realtime Database. If skipped, presence silently doesn't work (the app tells you).
9. **Removing a member** revokes access but leaves their sign-in account (deleting Auth users needs the Admin SDK). Their content stays unless deleted.
10. **Debug vs release builds:** a debug-signed APK is fine for four people. Keep your release keystore safe — see `docs/RELEASE.md`.
11. **No audit log** beyond the activity feed.

## If something goes wrong
- **A device is lost/stolen:** sign out remotely isn't possible on the free plan. In Firebase console → Authentication, **disable** that user (or reset their password), and remove them from the circle (Settings → Circle & invitations).
- **Someone shouldn't be in the circle:** owner removes them (Settings), which also removes their presence access.
- **Cloudinary abuse:** in the Cloudinary console, rotate the upload preset (create a new one, update `.env.local`, rebuild, delete the old).
- **Suspected rules mistake:** deploy a lockdown (`allow read, write: if false;` everywhere) while you investigate.

## Reporting
This is a personal project; if you find a hole, fix the rule and add a test to `firebase/tests/`.
