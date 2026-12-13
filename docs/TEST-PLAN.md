# Kizuna — real-world test plan (4 accounts, desktop + Android)

Everything below needs a real Firebase project, so it has **not** been run by the developer. Work through it once before trusting the app. Tick each box; write down anything unexpected, with the exact error text.

**Setup**: complete `firebase/README.md` (steps 1–9) first. Accounts: **Owner** (you), **Admin**, **Member A**, **Member B** — four real email addresses you can open. Devices: Windows app (D), Android app (A), and a second browser/computer (W) if you have one.

## 0. Automated checks (do these first)
- [ ] `npm run test:rules` — all ~40 cases pass (needs Java). **Stop and fix anything that fails.**
- [ ] `npm run preflight` → READY.

## 1. Accounts & membership
- [ ] Owner bootstrap works (seed docs → register → verify email → profile → you're Owner).
- [ ] Invite Admin, Member A, Member B from Settings → each registers with the invited email, verifies, joins.
- [ ] Settings shows **N of 20 seats**; inviting beyond the cap is blocked in the app.
- [ ] **Negative:** register a 5th/uninvited email → after verifying, "not invited" and nothing is readable.
- [ ] **Negative:** register an invited email but *don't* verify → cannot get in.
- [ ] Wrong password shows a generic message; password reset email arrives.
- [ ] Owner promotes Admin (Group settings → role). Admin can edit group name/picture; Member A can't.
- [ ] Owner removes Member B → B is signed out of all access (reads fail); re-invite works.

## 2. Messaging (use D + A together)
- [ ] Group message from D appears on A within ~2 s, and vice-versa. Order and times correct.
- [ ] Private chat Owner↔Admin is **not visible** to Member A (check chat list; try opening `dm_…` can't be listed).
- [ ] Reply, edit ("edited" label), delete ("deleted" placeholder), reaction (one per person; tap again removes).
- [ ] Unread counts: close the chat on A, send from D → badge on A; open → clears on both.
- [ ] Photo (≤10 MB) uploads with progress, appears on the other device; 12 MB file rejected; `.exe` rejected.
- [ ] File attachment downloads/opens on both.
- [ ] Search in chat finds text and highlights it; pin up to 3 messages, the 4th is refused; pins show on both devices.
- [ ] Scroll through a long chat (send ~200 messages): UI stays responsive.

## 3. Presence
- [ ] Online/offline flips within seconds when a device opens/closes the app.
- [ ] Kill the app/airplane mode on A → D shows A offline (via disconnect) and a "last seen".
- [ ] Status + custom status propagate; **Ghost Mode** hides you as offline and hides your focus/status.

## 4. Disappearing & saved messages
- [ ] Set a **1 hour** timer in a chat; send; countdown shows on both devices.
- [ ] Save (bookmark) one message → its countdown disappears and it stays.
- [ ] After the hour (or temporarily test by checking Firestore console `expiresAt`): unsaved messages vanish on both devices **and are gone from the Firestore console** within ~5 min of an app being open.
- [ ] **Negative:** a Member can't change the group timer; in a DM either person can.

## 5. Calendar, reminders, Focus Room
- [ ] Create an event with a 5-minute reminder: banner on desktop; on Android a notification (even with the app closed) within a few minutes.
- [ ] Birthday repeats next year; edit/delete permissions (creator/admin) behave.
- [ ] Focus session with a 25-min timer shows on others' devices and ends itself.

## 4b. Memories, Shared Space
- [ ] Upload a photo memory; others see it. Save a chat message; the privacy warning appears (stronger in a private chat).
- [ ] Notes edit from two devices; to-do ticks sync; only http(s) links accepted; file upload works.

## 6. Time Capsule — the important one
- [ ] Owner seals a capsule for everyone, opening in **~6 minutes**. Others see the stub but **cannot open it**.
- [ ] **Clock attack:** on Android, turn the phone's date/time forward past the unlock time → the app says "the server says this isn't open yet" (it must NOT open). Restore the clock.
- [ ] After the real unlock time: everyone sees the unlock banner (and Android alarm) and can open it.
- [ ] A capsule addressed to Member A only: Owner cannot open it (through the app).
- [ ] Only the author can delete a capsule.

## 7. Offline & reconnect
- [ ] Airplane mode on A: banner "You're offline"; send 3 messages (clock icon on each) → turn network on → they send in order, once.
- [ ] Kill Wi-Fi mid-upload → clear error, no half-sent message.
- [ ] Reopen the app offline → previously loaded chats still show; no crash.

## 8. Notifications & Android specifics
- [ ] First sign-in asks for notification permission (Android 13+).
- [ ] Message notification (app backgrounded) shows only "New message" by default; changing the setting changes the text; tapping opens that chat.
- [ ] Back button: closes a dialog → leaves a chat → (on the chat list) sends the app to background.
- [ ] Keyboard opens: composer stays visible, latest message stays in view. Rotate the phone.
- [ ] Status bar/navigation bar don't overlap content.

## 9. Desktop specifics
- [ ] Installer runs; app launches frameless with working minimise/maximise/close; second launch focuses the first.
- [ ] Shortcuts: Ctrl+K search, Ctrl+1…7 sections.
- [ ] Notification appears when the window is minimised.

## 10. Privacy checks
- [ ] Sign out → reload: no previous messages visible; DevTools/Application storage shows IndexedDB cleared.
- [ ] Android app info → no "backup"; screenshot of the recent-apps list is what you expect.
- [ ] Firebase console → Firestore: documents contain no email addresses except `invites` and `private` (owner-only).

## Result
Record: date, app version, devices, pass/fail per section, and any bugs (copy the exact message). Send failures to the developer.
