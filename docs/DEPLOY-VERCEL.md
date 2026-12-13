# Deploying the web app and the push sender on Vercel

`vercel.json` at the repository root already sets the build (`npm run build`, output `apps/web/dist`), the single-page fallback and security headers. The `api/` folder becomes the push sender at `/api/push`.

1. Vercel → **Add New → Project** → import the GitHub repository. Leave the build settings as detected.
2. **Settings → Environment Variables** (Production), add:
   - every `VITE_…` value from `apps/web/.env.local`, including `VITE_PUSH_API_URL` (`https://YOUR-SITE.vercel.app/api/push`), `VITE_FIREBASE_VAPID_KEY` and `VITE_UPDATE_REPO`
   - `FIREBASE_SERVICE_ACCOUNT`: the service-account JSON (this one IS a secret: mark it **Sensitive**). Do not give it a `VITE_` name.
3. Deploy. Add the Vercel address under Firebase console → Authentication → Settings → **Authorized domains**.
4. After changing an environment variable, redeploy so it takes effect.

The `VITE_…` values are public client settings. `FIREBASE_SERVICE_ACCOUNT` is only ever read by the server function.
