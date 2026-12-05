import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getAnalytics } from "firebase/analytics";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getFirestore(app);

const rawGeminiProxyUrl = import.meta.env.VITE_GEMINI_PROXY_URL;
export const GEMINI_PROXY_URL =
  typeof rawGeminiProxyUrl === "string" && rawGeminiProxyUrl.trim().length > 0
    ? rawGeminiProxyUrl.trim().replace(/\/+$/, "")
    : "/api/gemini";

export async function getAuthIdToken(): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Authentication required. Please sign in to continue.");
  }
  return currentUser.getIdToken();
}

export { app, analytics, auth, db };
