import { initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectDatabaseEmulator, getDatabase, type Database } from "firebase/database";
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from "firebase/firestore";

const e = import.meta.env;
const config = {
  apiKey: e.VITE_FIREBASE_API_KEY,
  authDomain: e.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: e.VITE_FIREBASE_PROJECT_ID,
  storageBucket: e.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: e.VITE_FIREBASE_APP_ID,
  databaseURL: e.VITE_FIREBASE_DATABASE_URL,
};

export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

export const isPresenceConfigured = Boolean(config.databaseURL);

let app: FirebaseApp | undefined, auth: Auth | undefined, db: Firestore | undefined, rtdb: Database | undefined;

/** Lazily initialised so the app can still boot (in demo mode) without a Firebase project. */
export function fb() {
  if (!isFirebaseConfigured) throw new Error("Firebase is not configured");
  if (!app) {
    app = initializeApp(config);
    auth = getAuth(app);
    // Local cache = instant loads and offline reads; multi-tab manager keeps tabs consistent.
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    if (e.VITE_USE_EMULATORS === "true") {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(db, "127.0.0.1", 8080);
    }
    if (config.databaseURL) {
      rtdb = getDatabase(app);
      if (e.VITE_USE_EMULATORS === "true") connectDatabaseEmulator(rtdb, "127.0.0.1", 9000);
    }
  }
  return { app: app!, auth: auth!, db: db!, rtdb };
}
