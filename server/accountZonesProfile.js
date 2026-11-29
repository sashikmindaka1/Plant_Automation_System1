const { initializeApp, getApps, getApp } = require('firebase/app');
const {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} = require('firebase/auth');
const {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} = require('firebase/firestore');

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '',
  authDomain:
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || '',
  projectId:
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '',
  storageBucket:
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    process.env.FIREBASE_STORAGE_BUCKET ||
    '',
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
    process.env.FIREBASE_MESSAGING_SENDER_ID ||
    '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || '',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const ZONE_PRESETS = {
  Indoor: { targetTemp: 26, targetHumidity: 60 },
  Outdoor: { targetTemp: 30, targetHumidity: 70 },
};

function cleanEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// --- ACCOUNT / AUTH ---
async function signIn(email, password) {
  const cred = await signInWithEmailAndPassword(auth, cleanEmail(email), password);
  return cred.user;
}

async function signUp(email, password, fullName = '') {
  const normalizedEmail = cleanEmail(email);
  const trimmedName = String(fullName || '').trim();
  const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);

  if (trimmedName) {
    await updateProfile(cred.user, { displayName: trimmedName });
  }

  await setDoc(
    doc(db, 'user_settings', cred.user.uid),
    {
      email: normalizedEmail,
      fullName: trimmedName || null,
      darkMode: false,
      notificationsEnabled: true,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return cred.user;
}

async function resetPassword(email) {
  await sendPasswordResetEmail(auth, cleanEmail(email));
  return { ok: true };
}

async function logout() {
  await signOut(auth);
  return { ok: true };
}

// --- GREENHOUSE ZONES ---
async function getZones(userId) {
  if (!userId) throw new Error('User ID is required.');
  const q = query(collection(db, 'zones'), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

async function createZone({ userId, name, zoneType }) {
  const trimmedName = String(name || '').trim();
  const type = zoneType === 'Outdoor' ? 'Outdoor' : 'Indoor';
  const preset = ZONE_PRESETS[type];

  if (!userId) throw new Error('User ID is required.');
  if (!trimmedName) throw new Error('Zone name is required.');

  const docRef = await addDoc(collection(db, 'zones'), {
    userId,
    name: trimmedName,
    zoneType: type,
    targetTemp: preset.targetTemp,
    targetHumidity: preset.targetHumidity,
    createdAt: serverTimestamp(),
  });

  return {
    id: docRef.id,
    userId,
    name: trimmedName,
    zoneType: type,
    targetTemp: preset.targetTemp,
    targetHumidity: preset.targetHumidity,
  };
}

async function deleteZone(zoneId) {
  if (!zoneId) throw new Error('Zone ID is required.');
  await deleteDoc(doc(db, 'zones', zoneId));
  return { ok: true };
}

// --- USER PROFILE & SETTINGS ---
async function getUserSettings(userId, email = '') {
  if (!userId) throw new Error('User ID is required.');
  const ref = doc(db, 'user_settings', userId);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    const defaults = {
      email: cleanEmail(email),
      darkMode: false,
      notificationsEnabled: true,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, defaults, { merge: true });
    return { darkMode: false, notificationsEnabled: true };
  }

  const data = snap.data();
  return {
    darkMode: Boolean(data.darkMode),
    notificationsEnabled: data.notificationsEnabled ?? true,
  };
}

async function updateUserSettings(userId, updates = {}) {
  if (!userId) throw new Error('User ID is required.');
  const ref = doc(db, 'user_settings', userId);
  const payload = { updatedAt: serverTimestamp() };

  if (typeof updates.darkMode === 'boolean') {
    payload.darkMode = updates.darkMode;
  }
  if (typeof updates.notificationsEnabled === 'boolean') {
    payload.notificationsEnabled = updates.notificationsEnabled;
  }
  if (typeof updates.email === 'string') {
    payload.email = cleanEmail(updates.email);
  }

  await setDoc(ref, payload, { merge: true });
  return getUserSettings(userId, updates.email);
}

module.exports = {
  ZONE_PRESETS,
  signIn,
  signUp,
  resetPassword,
  logout,
  getZones,
  createZone,
  deleteZone,
  getUserSettings,
  updateUserSettings,
};