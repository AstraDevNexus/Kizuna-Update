# Kizuna calls (Daily)

Voice and video calls between members of a Kizuna chat: one-to-one or group, **at most 5 people in total including the caller**.
Daily moves the audio and video. Kizuna draws every screen itself (no Daily Prebuilt), decides who may call whom, and keeps its own usage records.

## How it works

1. A member taps the phone or camera button in a chat (live accounts only; the buttons don't exist in demo mode or when calling isn't set up).
2. The app checks that a microphone (and camera, for video) can be opened **before** anything is created, so nobody is rung by a call that can't start.
3. The app calls `api/call.js` with the person's Firebase ID token. The server verifies the token, the verified email, the Kizuna membership and the chat membership, checks the monthly usage guard, creates a **private** Daily room (max 5 participants, expires in 2 hours and ejects everyone then, no recording, no chat, no screen sharing), writes `calls/{callId}` and one invitation per invitee (`callInvites/{uid}/items/{callId}`), sends a generic "Incoming voice/video call" push, and returns a Daily meeting token for the caller.
4. Invitees' apps listen to their own invitation list and show the incoming-call screen with a ring tone. Accepting asks the server for a token (`join`); the server re-checks membership, that the call is still open and not expired, that the person isn't already in it, and that fewer than 5 are in it.
5. Declining, cancelling, hanging up and "no answer" also go through the server. Calls are never written to from the app: `firestore.rules` allows members to *read* their invitation and the participant list and nothing else.

Meeting tokens: one per person, valid 10 minutes, used immediately, never stored. The Daily API key exists only as the Vercel environment variable `DAILY_API_KEY`.

### Call states
`ringing → active → ended`, or `ringing → cancelled` (caller hung up first), `ringing → missed` (nobody answered within 45 s; the server checks the time itself and sends a generic "Missed call" push), `ended` with reason `declined` / `busy` / `left` / `expired`. A call that is still open when its room expires is closed by the server's sweep, which runs at the start of every call request.

## Setup

1. Create a Daily account (daily.co). Do **not** add a payment method unless you want to go past the free allowance. Developers → copy the API key.
2. Vercel → Settings → Environment Variables (Production, then redeploy): `DAILY_API_KEY`; the optional `CALL_MONTHLY_LIMIT_MINUTES` and `CALL_WARN_FRACTION`; `FIREBASE_SERVICE_ACCOUNT` is already there for push. A template is in `api/.env.example`. The function is `api/call.js` (already listed in `vercel.json`).
3. Deploy the rules: `npx firebase-tools deploy --only firestore:rules --project kizuna-ab65b --config firebase/firebase.json`.
4. Optional housekeeping: in Firebase console → Firestore → TTL, add a policy for collection group `items`, field `expireAt` (old invitations are then removed automatically).
5. `npm install`, then build as usual. The app finds the call service by replacing `/push` with `/call` in `VITE_PUSH_API_URL`; set `VITE_CALL_API_URL` only if it lives elsewhere. If the push address is not set, there are no call buttons.
6. Windows only: the app's Content-Security-Policy (`tauri.conf.json`) allows `*.daily.co` and `*.vercel.app`. If your site uses a **custom domain**, add it to `connect-src`.
7. Android: the manifest asks for camera, microphone and audio-settings permissions; Android shows its normal permission prompt the first time.

## Platforms

* **Windows (Tauri 2 / WebView2):** the official `@daily-co/daily-js` runs in the WebView. WebView2 asks for camera/microphone permission itself.
* **Android (Capacitor):** Daily's React Native SDK can't be used in Capacitor. Two options exist: `daily-js` inside the Android WebView, or Daily's native Android SDK through a custom plugin. I used `daily-js` in the WebView (no native media code to maintain) plus a tiny native plugin, `KizunaCallAudio`, that puts Android in call-audio mode and switches loudspeaker/earpiece. Capacitor's WebView forwards camera/microphone requests to Android's permission prompt. **This has not been run on a phone.** If real devices show problems (audio routing, camera, background behaviour), the native SDK route is the fallback and would be a larger piece of work.
* Screen sharing is intentionally not offered (it can't be made reliable on both platforms, and it is switched off in rooms and tokens).

## Security and privacy

* Only signed-in, email-verified Kizuna members who are in the chat can start or join; the server decides, never the app.
* No recording is enabled, nothing is stored of the audio or video, and the server logs only short error messages (never tokens, names or media).
* The camera and microphone are released when a call ends: the Daily client is left and destroyed, and the phone's audio mode is restored.
* **Transport encryption is not end-to-end encryption.** Daily's media is encrypted between each device and Daily's servers (DTLS-SRTP/TLS); Daily's servers can in principle access it. Kizuna does not claim calls are end-to-end encrypted. (Kizuna's chat encryption feature has been removed in this version.)
* Notification text is generic ("Incoming video call"); no names or message content are put in pushes.

## Usage and cost

Daily advertises 10,000 free participant-minutes per month, then per-minute prices (about $0.00099 for audio-only and $0.004 for video at the time of writing; check Daily's pricing page).

* The server keeps a monthly ledger (`callUsage/YYYY-MM`, readable by nobody from the app). When someone's time in a call ends, minutes are added **once** (rounded up per person), split into voice and video. A call is capped at its room life of 2 hours; forgotten calls are closed by the sweep and counted up to the room expiry, never beyond.
* New calls (and joins) are refused with a clear message once the estimate reaches `CALL_MONTHLY_LIMIT_MINUTES` (default 6000, i.e. 60% of the free allowance). The owner sees a warning in Settings → About Kizuna → Call usage from 80% of that limit.
* **Limitations:** this is an *estimate* from Kizuna's own records, not Daily's invoice, and not a billing cap. Daily may count time slightly differently (for example from the moment a device connects, or a person who joins from two places), a call in progress when the limit is reached continues until it ends, and time not reported by a crashed app is only counted when the sweep closes the call. Daily's free allowance is not a hard provider-side cap, and nothing in Kizuna adds a payment method or upgrades the account. Check your Daily dashboard for the real figure, and consider setting Daily's own usage alerts.

## Known limitations

* **Android background:** a call keeps going while the app is open. Android restricts microphone and camera use by apps in the background and Kizuna has no foreground service for calls, so audio may stop shortly after you leave the app. Calls also can't ring a phone reliably when the OS has suspended the app (battery saver, Doze); the push is best effort.
* The incoming-call screen appears while the app is open (and on tapping the notification). It is not a full-screen "phone ringing" screen over the lock screen.
* Windows has no push channel, so an incoming call rings only while Kizuna is running.
* A person who closes the app abruptly stays "in the call" until the call ends or the room expires, and can't rejoin from another device meanwhile ("already in this call").
* A group call is limited to 5 people in the room. Everyone in the chat is invited; the sixth to join is told the call is full.
* Speaker choice: Android has a loudspeaker/earpiece switch (Bluetooth and wired headsets are chosen by Android itself, not verified); Windows lists output devices when more than one exists.
* There is no call history screen yet; the call records (`calls`) are kept server-side for diagnostics.

## Testing report

Tested here (no Daily account, no devices):
* `api/tests/call.test.cjs` (16 tests, against fakes of Firebase and Daily): private room settings, no recording, 5-person limit, token handling and expiry, strangers/unverified/unknown actions refused, duplicate start returns the same call, decline/cancel/missed/expired handling, invitation documents, usage counted once and capped at room expiry, usage threshold and warning, owner-only usage, cleanup when token creation fails, the Daily key sent only to Daily.
* TypeScript type-check and production build.
* Call screens in Chromium with stand-in video: 1:1 voice and video, 4-person voice, 5-person video grid, the incoming-call card, mute/camera/participant-list/end buttons, no horizontal overflow on a phone-sized window.

**Not tested (needs a Daily key and real devices):** a real call on Windows or Android, camera/microphone permission prompts, audio routing, camera switching, notification delivery, network interruption, leave/rejoin, Windows↔Android, a five-person call, and the Firestore rules tests in `firebase/tests/calls.rules.test.mjs` (the emulator can't be downloaded in the build sandbox; run `npm run test:rules` on your computer). Please don't treat calling as finished until those have been run.
