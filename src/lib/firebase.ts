import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";
import { getMessaging, isSupported, type Messaging } from "firebase/messaging";

const WEB_APP_ID_DEFAULT = "1:550167229261:web:f647e28228cb1f85e07d04";
const WEB_API_KEY_DEFAULT = "AIzaSyBdLPbpkNkuFYztAHvgvB6pa_Abd99Be_Q";

export const FIREBASE_VAPID_KEY =
  process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ||
  "BFiWNrEQH_C_cqd5eKg_ynJh3gdyBpOhlX9mQ0Nm8WWtKw3WNqy4_3V4Xsv3pKtTWG9SHc95phUDjdadBCT156A";

const envAppId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
const resolvedAppId =
  envAppId && envAppId.includes(":web:") ? envAppId : WEB_APP_ID_DEFAULT;

const envApiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const resolvedApiKey =
  envAppId && envAppId.includes(":web:") && envApiKey
    ? envApiKey
    : WEB_API_KEY_DEFAULT;

export const firebaseConfig = {
  apiKey: resolvedApiKey,
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "cskh-33ee2.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "cskh-33ee2",
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ??
    "cskh-33ee2.firebasestorage.app",
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "550167229261",
  appId: resolvedAppId,
};

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!cachedApp) {
    const existing = getApps().find((a) => a.name === "[DEFAULT]");
    if (existing && existing.options.appId === firebaseConfig.appId) {
      cachedApp = existing;
    } else if (!existing) {
      cachedApp = initializeApp(firebaseConfig);
    } else {
      // Nếu HMR giữ app cũ mang :android: appId, tạo named app chuẩn :web: cho Web Push + Firestore
      const webNamed = getApps().find((a) => a.name === "cskh-web-admin");
      cachedApp = webNamed ?? initializeApp(firebaseConfig, "cskh-web-admin");
    }
  }
  return cachedApp;
}

export function getFirebaseAuthClient(): Auth {
  if (!cachedAuth) {
    cachedAuth = getAuth(getFirebaseApp());
  }
  return cachedAuth;
}

export function getFirebaseFirestoreClient(): Firestore {
  if (!cachedDb) {
    const app = getFirebaseApp();
    if (typeof window !== "undefined") {
      try {
        cachedDb = initializeFirestore(app, {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        });
      } catch {
        cachedDb = getFirestore(app);
      }
    } else {
      cachedDb = getFirestore(app);
    }
  }
  return cachedDb;
}

export async function getFirebaseMessagingClient(): Promise<Messaging | null> {
  if (typeof window === "undefined") return null;
  try {
    const supported = await isSupported();
    if (!supported) return null;
    return getMessaging(getFirebaseApp());
  } catch {
    return null;
  }
}
