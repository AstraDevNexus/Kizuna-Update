# Firebase setup (free Spark plan — no Cloud Functions, no billing)

## 1. Create the project
1. https://console.firebase.google.com → **Add project** (name it e.g. `kizuna-private`; Google Analytics **off**).
2. **Build → Authentication → Get started → Email/Password → Enable** (leave "Email link" off).
3. **Build → Firestore Database → Create database** → *Production mode* → pick a nearby region (e.g. `asia-south1`).
4. **Project settings (gear) → Your apps → Web (`</>`)** → register an app → copy the config values.
5. Copy `apps/web/.env.example` to `apps/web/.env.local` and paste the values. (Skip `DATABASE_URL` until you enable Realtime Database.)

## 2. Deploy the security rules
```bash
npx firebase login
npx firebase deploy --only firestore:rules --config firebase/firebase.json --project YOUR_PROJECT_ID
```
(Re-deploy this whenever `firestore.rules` changes — these added the chat, message and `private` rules, so **deploy again now**.)

## 3. Bootstrap the first account (you = owner)
Console writes bypass rules, so you seed two documents by hand — this is deliberate: no account is hard-coded.
1. Firestore → **Start collection** `meta` → Document ID `roster` → field `count` (**number**) = `0`.
2. **Start collection** `invites` → Document ID = **your email in lowercase** → fields:
   `role` (string) = `owner`, `invitedBy` (string) = `bootstrap`, `createdAt` (timestamp) = now.

## 4. Join
`npm run dev` → **Have an invite? Join** → use that email → click the link in the verification email → **I've confirmed my email** → pick a username/avatar. You are now the owner. Invite the others from **Settings → Circle & invitations** (they register with the invited email the same way). Maximum 20 members (set in `MAX_MEMBERS` and the rules; change both together).

## 5. Realtime Database (presence — online/offline, status, last seen)
1. **Build → Realtime Database → Create database** → pick a location → **Locked mode**. Copy the URL from the **Data** tab into `VITE_FIREBASE_DATABASE_URL` in `apps/web/.env.local`.
2. Deploy its rules: `npx firebase deploy --only database --config firebase/firebase.json --project YOUR_PROJECT_ID`
3. Seed two values in the **Data** tab (hover the root → **+**):
   - `config` → `ownerUid` = **your user ID** (Settings → *Circle & invitations* → “Your user ID”, or Authentication → Users).
   - `allow` → a child named after **your email in lowercase with every `.` replaced by `,`** (e.g. `rohan@gmail,com`) with value `true`.
4. From now on the app adds the `allow` entry itself whenever you invite someone, and removes it when you revoke an invite or remove a member.
   **Anyone who joined before this step needs their `allow` entry added by hand** (same format), or their presence won't show.

Why the `allow` list: Realtime Database rules can't look inside Firestore, so this owner-managed list stops a stranger with a verified email from reading who's online.

## 6. Cloudinary (photos & files)
1. Free account at https://cloudinary.com → note your **Cloud name** on the dashboard.
2. **Settings → Upload → Upload presets → Add upload preset**: *Signing mode* **Unsigned**, folder `kizuna`, *Unique filename* on, restrict **allowed formats** to jpg, png, webp, gif, pdf, txt, zip (and any others you want) and cap the file size at 10 MB where the console offers it.
3. **Settings → Security**: new accounts block delivery of PDF/ZIP files by default — switch **Allow delivery of PDF and ZIP files** on if you want to share those.
4. Put the cloud name and preset name in `.env.local` (`VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`). Never put the API secret anywhere in this project.

**Be aware:** unsigned uploads mean the preset name is visible inside the app. Someone who extracts it could upload junk against your free quota (they can't read or delete your files). Files are served from long, unguessable public links — not access-controlled — so anyone *given* a link can open it. Private/signed delivery needs a server and isn't possible on the free no-backend setup. Deleting a message hides the file from the chat but doesn't delete it from Cloudinary; remove it in the Media Library if needed.

## 7. Disappearing messages & saved messages
Any chat can have a timer (Off · 1 hour · 24 hours · 7 days · 30 days) from the chat's **⋯ → Disappearing messages**. In a direct chat either person can set it; in the group, the owner or an admin.
- Every new message is stamped with an `expiresAt` time. **The rules reject a message whose expiry doesn't match the chat's timer** (±10 min), so nobody can dodge or stretch it. It applies to *new* messages only.
- Expired messages **disappear from view immediately** and are **deleted from Firestore** by whichever member's app is open (checked at start-up and every 5 minutes). The rules allow deleting a message *only after* it has expired.
- **Save** (bookmark in the message menu) removes the expiry, so that message stays — for everyone in the chat — until the person who saved it un-saves it, which restarts the timer.
- **Optional backstop for when nobody opens the app:** add a Firestore TTL policy (Google Cloud console → Firestore → *Time-to-live*, or `gcloud firestore fields ttls update expiresAt --collection-group=messages --enable-ttl --project YOUR_PROJECT_ID`). Saved messages have no `expiresAt`, so TTL never touches them. TTL deletion can lag up to ~24 h and counts toward your free delete quota; if the console asks for billing, skip it — the app-side cleanup works without it.

**Honest limits.** Firestore rules cannot hide a document by time inside a list query, so until it is deleted an expired message is hidden by the *app*, not blocked by the server — a member running a modified app could read it in that window. Files already uploaded to Cloudinary are not deleted (that needs a server; remove them in the Media Library). A reply keeps a short quote of the original message for as long as the reply itself exists. Device clocks more than ~10 minutes off will be unable to send while a timer is on.

## 8. Calendar, Focus Room & Together
**Redeploy BOTH rule sets** — these features added rules to each:
```bash
npx firebase deploy --only firestore:rules,database --config firebase/firebase.json --project YOUR_PROJECT_ID
```
- **Calendar** (`events` in Firestore): everyone in Kizuna can see every event. Anyone can add one; only its creator, or the owner/an admin, can change or delete it. Birthdays can repeat yearly. Reminders: 5 min – 1 day before.
- **Reminders:** while Kizuna is open you get an in-app banner (and a desktop notification if it's in the background). **On Android the next two weeks of reminders are handed to the phone's alarm service, so they fire even when Kizuna is closed** — they may arrive a few minutes late (exact alarms need a special Android permission). Native reminder text follows *Settings → What notifications reveal* (default: just "You have an upcoming plan"). The reminder list refreshes whenever the app is opened, so an event someone adds while your app is closed only gets a reminder once you next open it.
- **Focus Room** (`focus` inside Realtime Database presence): Studying / Working / Gaming / Taking a break, with an optional label and a 25/50/90-minute timer that ends itself. Starting a session also sets your status; ending it returns you to Available. Ghost Mode hides your session.
- **Together** shows who's around, who's in a session, the next five plans and a feed of recent activity (`activity` in Firestore, append-only; currently records when someone adds an event).

## 9. Memories, Shared Space & Time Capsules
**Redeploy the Firestore rules** (`npx firebase deploy --only firestore:rules --config firebase/firebase.json --project YOUR_PROJECT_ID`). No new setup otherwise; photos and files use the Cloudinary preset from step 6 (same limits: 10 MB, unguessable-but-public links).
- **Memories:** photos (with captions, a date and an optional collection) and saved chat messages, shown as a month-by-month timeline or by collection. Everyone in Kizuna can see every memory; only its creator or the owner/an admin can edit or delete it. Saving a chat message copies its text, so it survives disappearing-message timers — and because Memories are shared, saving a message from a *private* chat shows it to the whole circle (the app warns you first).
- **Shared Space:** notes, to-do lists, links, files and ideas. Anyone can add, edit a note, or tick/add/remove to-do items; only the creator or owner/admin can delete a whole note, list, link or file. Concurrent edits to the same note: last save wins. Links must start with `http://` or `https://`.
- **Time Capsules:** a sealed message that opens on a date you pick (≥ 1 hour away in the app; the rules require ≥ 5 minutes and ≤ 10 years), for everyone or for one member.
  - Each capsule is two documents: a public stub (`capsules`: title, recipient, unlock date) and the sealed text/photo (`capsuleContent`). The content can only be read one document at a time, and the rule compares **Google's server clock** with the unlock date, so changing the clock on a phone or modifying the app cannot open a capsule early. A capsule can't be edited after sealing; only its author can delete it.
  - The title and recipient are visible to everyone, so use a teaser. The author can re-read their own capsule any time. A capsule addressed to one member can't be read by anyone else — not even the owner — through the app.
  - **The Firebase project owner (whoever holds the Google account) can always read everything in the Firebase console**, including sealed capsules. That's inherent to any Firebase app.
  - Unlock alerts: an in-app banner when one opens, and on Android an OS alarm at the unlock moment (generic text, "A time capsule has opened").
- Recent activity on **Together** now also shows when someone adds a memory, a shared item, or seals a capsule (never the capsule's contents).

## 10. Group settings, roles, pins & search
**Redeploy the Firestore rules once more.**
- **Group settings** (chat ⋯ → info panel → *Group settings*): the owner or an admin can change the group's name, description and picture. Everyone can see the member list with role badges.
- **Roles:** only the owner can promote a member to admin or demote an admin, and can remove members. The owner role itself can never be granted, changed or removed from the app.
- **Pinned messages:** anyone in a chat can pin up to 3 messages (stored as message ids only, so a pin disappears with its message and can't outlive a disappearing message's text). A bar above the chat jumps to each pin.
- **Search:** *Search in chat* finds text and attachment names in the open conversation and highlights matches. It searches that conversation only (all of its messages are already loaded).
- **Sign-out** now also wipes the offline copy of your messages stored on the device.

## How "invitation-only, member cap" is enforced
Firebase Auth cannot block sign-ups on the free plan, so enforcement lives in **Firestore Security Rules** (evaluated by Google's servers, not the app):
- A user's data access requires a `members/{uid}` document **and** a verified email.
- That document can only be created in one atomic batch that also deletes the matching invite and raises `meta/roster.count` by exactly 1, never above 4.
- Roles can't be self-assigned (must equal the invite's role) and are immutable afterwards.
- A stranger can still create a bare sign-in account, but it can read and write nothing.

## Run the rules tests locally (needs Java 11+)
```bash
npm run test:rules
```
Spins up the Firestore emulator and runs `firebase/tests/firestore.rules.test.mjs` (about 45 cases across four files: unverified, uninvited, role escalation, skipping the counter, 5th member, owner-only invites…). For manual testing: `npm run firebase:emulators`, then set `VITE_USE_EMULATORS=true`.

## Known limits
- No server-side rate limiting beyond Firebase Auth's built-in throttling (needs Cloud Functions / paid). Optional hardening: enable **App Check**.
- Removing a member revokes access but leaves their sign-in account (deleting Auth users needs the Admin SDK).
- Owner transfer isn't built yet.
