interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_DATABASE_URL?: string;
  readonly VITE_CLOUDINARY_CLOUD_NAME?: string;
  readonly VITE_CLOUDINARY_UPLOAD_PRESET?: string;
  readonly VITE_UPDATE_REPO?: string;
  readonly VITE_PUSH_API_URL?: string;
  /** Address of the call service (…/api/call). Defaults to the push address with /push replaced by /call. */
  readonly VITE_CALL_API_URL?: string;
  readonly VITE_FIREBASE_VAPID_KEY?: string;
  readonly VITE_USE_EMULATORS?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
declare module "*.png" { const src: string; export default src; }
declare module "*.webp" { const src: string; export default src; }
declare module "*.mjs?url" { const src: string; export default src; }
