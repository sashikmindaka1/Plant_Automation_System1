import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, getReactNativePersistence, initializeAuth, type Auth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Safely loads the API keys from your .env file
const firebaseConfig = {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase once (Fast Refresh re-runs this module).
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Firebase Authentication; the session is kept in AsyncStorage so users stay signed in.
function createAuth(): Auth {
    try {
        return initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
    } catch {
        // Already initialized (Fast Refresh).
        return getAuth(app);
    }
}
export const auth = createAuth();

// Initialize Cloud Firestore and export it so your UI screens can use it
export const db = getFirestore(app);
