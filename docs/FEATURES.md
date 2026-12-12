# Kizuna feature notes: what is built, what needs setup, what is untested

## Needs one-time setup
- **Deploy rules and indexes:** `firebase deploy --only firestore:rules,firestore:indexes` (usernames, contacts, GIFs and scheduled messages need the new rules).
- **Scheduled messages:** free, no server. The text is stored in a separate document that the security rules release to the sender only, until the unlock time passes. Recipients see "a message is waiting" and then the text appears when they have Kizuna open after that time. Re-deploy the rules.
- **PDF/ZIP viewing:** in Cloudinary → Settings → Security, enable **Allow delivery of PDF and ZIP files**. Without it PDFs return 401/403 and the viewer shows a clear "can't be opened" message.
- **Update checks:** set `VITE_UPDATE_REPO=owner/repo` in `apps/web/.env.local`.

## Known limits
- Scheduled messages appear as their own cards at the bottom of the chat, not inside the normal message list: no notification at unlock time, no replies, reactions or chat-list preview.
- Without a server, sign-up for an uninvited email cannot be blocked; the invite is enforced when joining (verified email, matching, unexpired invite, free seat).
- Desktop notifications cannot report clicks (Tauri plugin limit).
- Update flow: the app finds the new release and opens the installer/APK download; you confirm the install. It does not verify a cryptographic signature itself; the SHA-256 from a `SHA256SUMS.txt` release asset is shown for manual comparison. Tauri's signed auto-updater is not wired in.
- Attachment URLs are unguessable Cloudinary links, not access-controlled.

## Tested vs not
Tested here: type-check, production build, splash behaviour in a browser, copy fallback, demo-mode group creation.
Not run here: Firestore rules tests (`npm run test:rules`; emulator can't be downloaded in this sandbox), real Firebase sign-in/verification, real uploads, the Windows build, the Inno Setup installer, Android build, native notifications/file saving.
