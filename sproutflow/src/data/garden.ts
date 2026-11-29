// Firestore data shared by every module.
//
// Per user (only the owner reads/writes):
//   user_settings/{uid}         profile + settings (Module 1: fullName, email, darkMode, notificationsEnabled)
//   zones/{id}                  greenhouse zones with `userId` (Module 1)
//   users/{uid}/plants/{id}     plant twins (Module 3); the doc id is the plantId used everywhere else
// Team collections (shared Mock Telemetry contract), each doc carries `ownerId`:
//   mock_sensor_state/{plantId} latest telemetry of a plant (Module 4 writes, Modules 5–8 read)
//   sensor_reading_history      one doc per reading (Analytics history)
//   watering_logs               one doc per pump run (Modules 5 and 8)

import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { ANALYTICS_COLLECTIONS } from '../analytics/config';
import { db } from '../api/firebaseConfig';
import { useUid } from '../auth/AuthProvider';
import type { Telemetry } from '../utils/diagnosisEngine';

export type { Telemetry };

export type ZoneType = 'Indoor' | 'Outdoor';

export type Zone = {
  id: string;
  name: string;
  zoneType: ZoneType;
  temp: string;
  humidity: string;
};

export type GardenPlant = {
  id: string;
  name: string;
  species: string;
  zone: string;
  stage: string;
};

export type SensorState = {
  plantId: string;
  telemetry: Telemetry;
  /** ISO time of the last update. */
  updatedAt: string;
};

/** Fields of user_settings/{uid}; darkMode and notificationsEnabled are Module 1's, autoWatering is Home's. */
export type UserSettings = {
  autoWatering: boolean;
  darkMode: boolean;
  notificationsEnabled: boolean;
};

export type UserProfile = {
  name: string;
  email: string;
  settings: UserSettings;
};

export const DEFAULT_SETTINGS: UserSettings = { autoWatering: true, darkMode: false, notificationsEnabled: true };

export const SENSOR_STATE = 'mock_sensor_state';

/** Module 1 collections. */
const ZONES = 'zones';
const settingsRef = (uid: string) => doc(db, 'user_settings', uid);
const plantsCol = (uid: string) => collection(db, 'users', uid, 'plants');

/** Firestore Timestamp, ISO string or nothing → milliseconds (for sorting). */
function toMillis(v: unknown): number {
  if (v && typeof (v as { toMillis?: () => number }).toMillis === 'function') {
    return (v as { toMillis: () => number }).toMillis();
  }
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : 0;
}

const nowIso = () => new Date().toISOString();
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/* ---------------- First sign-in: profile and starter garden ---------------- */

const STARTER_ZONES: (Omit<Zone, 'id'> & { key: string })[] = [
  { key: 'balcony', name: 'Indoor Balcony', zoneType: 'Indoor', temp: '26°C', humidity: '60%' },
  { key: 'backyard', name: 'Backyard Garden', zoneType: 'Outdoor', temp: '30°C', humidity: '70%' },
];

const STARTER_PLANTS: (Omit<GardenPlant, 'id'> & { key: string; telemetry: Telemetry })[] = [
  {
    key: 'basil',
    name: 'Basil Twin #1',
    species: 'Sweet Basil',
    zone: 'Indoor Balcony',
    stage: 'Vegetative',
    telemetry: { soilMoisturePercent: 68, temperatureCelsius: 26, humidityPercent: 62, lightLux: 980, waterTankLevelPercent: 72 },
  },
  {
    key: 'tomato',
    name: 'Tomato Twin #2',
    species: 'Cherry Tomato',
    zone: 'Backyard Garden',
    stage: 'Flowering',
    telemetry: { soilMoisturePercent: 31, temperatureCelsius: 29, humidityPercent: 70, lightLux: 1080, waterTankLevelPercent: 72 },
  },
  {
    key: 'mint',
    name: 'Mint Twin #3',
    species: 'Spearmint',
    zone: 'Indoor Balcony',
    stage: 'Active Growth',
    telemetry: { soilMoisturePercent: 22, temperatureCelsius: 32, humidityPercent: 58, lightLux: 900, waterTankLevelPercent: 72 },
  },
];

const starterChecked = new Set<string>();

/**
 * The first time a user signs in: a starter garden (2 zones if they have none, 3 plant twins with
 * their first sensor reading) and `autoWatering` in user_settings/{uid}. Marked with
 * `starterGardenAt`, so it runs once per account. Plant ids are fixed per user, so a repeat run
 * never duplicates anything.
 */
export async function ensureStarterGarden(user: User): Promise<void> {
  if (starterChecked.has(user.uid)) return;
  starterChecked.add(user.uid);
  try {
    const settings = await getDoc(settingsRef(user.uid));
    if (settings.data()?.starterGardenAt) return;
    const existingZones = await getDocs(
      query(collection(db, ZONES), where('userId', '==', user.uid), limit(1)),
    );

    const at = nowIso();
    const batch = writeBatch(db);
    // merge: Module 1's sign-up writes fullName/darkMode/notificationsEnabled to the same doc.
    batch.set(
      settingsRef(user.uid),
      {
        email: (user.email ?? '').trim().toLowerCase(),
        autoWatering: settings.data()?.autoWatering ?? DEFAULT_SETTINGS.autoWatering,
        starterGardenAt: at,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    if (existingZones.empty) {
      for (const { key: _key, ...zone } of STARTER_ZONES) {
        batch.set(doc(collection(db, ZONES)), { ...zone, userId: user.uid, createdAt: serverTimestamp() });
      }
    }
    for (const { key, telemetry, ...plant } of STARTER_PLANTS) {
      const plantId = `${user.uid}_${key}`;
      batch.set(doc(plantsCol(user.uid), plantId), { ...plant, createdAt: at });
      addTelemetryWrites(batch, db, user.uid, { id: plantId, name: plant.name }, telemetry, at);
    }
    await batch.commit();
  } catch (error) {
    starterChecked.delete(user.uid);
    console.warn('[Firebase] Starter garden not created:', error instanceof Error ? error.message : error);
  }
}

/* ---------------- Live hooks ---------------- */

function useCollection<T>(uid: string, col: (uid: string) => ReturnType<typeof collection>, label: string) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) return undefined;
    setLoading(true);
    return onSnapshot(
      query(col(uid), orderBy('createdAt', 'asc')),
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T));
        setLoading(false);
      },
      (error) => {
        console.warn(`[Firebase] ${label} unavailable:`, error.message);
        setLoading(false);
      },
    );
  }, [uid, col, label]);

  return { items, loading };
}

/** The user's zones from Module 1's `zones` collection, oldest first. */
export function useZones() {
  const uid = useUid();
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) return undefined;
    setLoading(true);
    return onSnapshot(
      query(collection(db, ZONES), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const v = d.data();
          return {
            zone: {
              id: d.id,
              name: String(v.name ?? 'Unnamed Zone'),
              zoneType: (v.zoneType === 'Outdoor' ? 'Outdoor' : 'Indoor') as ZoneType,
              temp: String(v.temp ?? ''),
              humidity: String(v.humidity ?? ''),
            },
            created: toMillis(v.createdAt),
          };
        });
        list.sort((a, b) => a.created - b.created);
        setZones(list.map((x) => x.zone));
        setLoading(false);
      },
      (error) => {
        console.warn('[Firebase] Zones unavailable:', error.message);
        setLoading(false);
      },
    );
  }, [uid]);

  return { zones, loading };
}

export function usePlants() {
  const { items, loading } = useCollection<GardenPlant>(useUid(), plantsCol, 'Plants');
  return { plants: items, loading };
}

export function useUserProfile(): UserProfile | null {
  const uid = useUid();
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (!uid) return undefined;
    return onSnapshot(
      settingsRef(uid),
      (snap) => {
        const v = snap.data() ?? {};
        setProfile({
          name: String(v.fullName ?? ''),
          email: String(v.email ?? ''),
          settings: {
            autoWatering: v.autoWatering ?? DEFAULT_SETTINGS.autoWatering,
            darkMode: v.darkMode ?? DEFAULT_SETTINGS.darkMode,
            notificationsEnabled: v.notificationsEnabled ?? DEFAULT_SETTINGS.notificationsEnabled,
          },
        });
      },
      (error) => console.warn('[Firebase] Profile unavailable:', error.message),
    );
  }, [uid]);

  return profile;
}

/** Latest telemetry for each plant id, kept live. Plants without sensor data are missing from the map. */
export function useSensorStates(plantIds: string[]): Record<string, SensorState> {
  const [states, setStates] = useState<Record<string, SensorState>>({});
  const key = plantIds.join('|');

  useEffect(() => {
    const ids = key ? key.split('|') : [];
    const unsubscribers = ids.map((id) =>
      onSnapshot(
        doc(db, SENSOR_STATE, id),
        (snap) => {
          const v = snap.data();
          setStates((prev) => {
            const next = { ...prev };
            if (v && v.telemetry) {
              next[id] = { plantId: id, telemetry: v.telemetry as Telemetry, updatedAt: String(v.updatedAt ?? '') };
            } else {
              delete next[id];
            }
            return next;
          });
        },
        (error) => console.warn(`[Firebase] Sensor state for ${id} unavailable:`, error.message),
      ),
    );
    return () => unsubscribers.forEach((u) => u());
  }, [key]);

  return states;
}

/* ---------------- Writes ---------------- */

/** Saves settings in user_settings/{uid} (same doc Module 1's Profile screen uses). */
export async function updateSettings(uid: string, patch: Partial<UserSettings>) {
  await setDoc(settingsRef(uid), { ...patch, updatedAt: serverTimestamp() }, { merge: true });
}

/** Adds a plant twin and its first sensor reading (the virtual sensor starts with these values). */
export async function addPlant(uid: string, plant: Omit<GardenPlant, 'id'>, telemetry: Telemetry) {
  const ref = doc(plantsCol(uid));
  const at = nowIso();
  const batch = writeBatch(db);
  batch.set(ref, { ...plant, createdAt: at });
  addTelemetryWrites(batch, db, uid, { id: ref.id, name: plant.name }, telemetry, at);
  await batch.commit();
}

export async function deletePlant(uid: string, plantId: string) {
  const batch = writeBatch(db);
  batch.delete(doc(plantsCol(uid), plantId));
  batch.delete(doc(db, SENSOR_STATE, plantId));
  await batch.commit();
}

function addTelemetryWrites(
  batch: ReturnType<typeof writeBatch>,
  firestore: Firestore,
  uid: string,
  plant: { id: string; name: string },
  t: Telemetry,
  at: string,
) {
  batch.set(doc(firestore, SENSOR_STATE, plant.id), {
    plantId: plant.id,
    plantNickname: plant.name,
    ownerId: uid,
    telemetry: t,
    updatedAt: at,
  });
  batch.set(doc(collection(firestore, ANALYTICS_COLLECTIONS.readings)), {
    plantId: plant.id,
    plantNickname: plant.name,
    ownerId: uid,
    recordedAt: at,
    ...t,
  });
}

/** Saves new telemetry for a plant: updates its live state and adds one history reading. */
export async function publishTelemetry(uid: string, plant: { id: string; name: string }, t: Telemetry) {
  const batch = writeBatch(db);
  addTelemetryWrites(batch, db, uid, plant, roundTelemetry(t), nowIso());
  await batch.commit();
}

export function roundTelemetry(t: Telemetry): Telemetry {
  return {
    soilMoisturePercent: Math.round(clamp(t.soilMoisturePercent, 0, 100) * 10) / 10,
    temperatureCelsius: Math.round(t.temperatureCelsius * 10) / 10,
    humidityPercent: Math.round(clamp(t.humidityPercent, 0, 100)),
    lightLux: Math.round(Math.max(0, t.lightLux)),
    waterTankLevelPercent: Math.round(clamp(t.waterTankLevelPercent, 0, 100)),
  };
}

/**
 * One virtual pump run: soil moisture goes up, the tank goes down, and the run is logged in
 * `watering_logs` (Analytics → Water Usage) and `sensor_reading_history`.
 */
export async function waterPlant(
  uid: string,
  plant: { id: string; name: string },
  current: Telemetry,
  opts: { trigger: 'auto' | 'manual'; liters: number; tankUse: number; targetMoisture?: number; addMoisture?: number },
) {
  const soil =
    opts.targetMoisture ?? clamp(current.soilMoisturePercent + (opts.addMoisture ?? 0), 0, 100);
  const next = roundTelemetry({
    ...current,
    soilMoisturePercent: soil,
    waterTankLevelPercent: current.waterTankLevelPercent - opts.tankUse,
  });
  const at = nowIso();
  const batch = writeBatch(db);
  addTelemetryWrites(batch, db, uid, plant, next, at);
  batch.set(doc(collection(db, ANALYTICS_COLLECTIONS.watering)), {
    plantId: plant.id,
    ownerId: uid,
    wateredAt: at,
    litersUsed: Math.round(opts.liters * 1000) / 1000,
    trigger: opts.trigger,
  });
  await batch.commit();
  return next;
}

/** Light in % (0–100) as used by the plant twin cards, from lux. */
export const lightPercent = (lux: number) => Math.round(clamp(lux / 12, 0, 100));

/** Adds an unread alert to Module 6's `notifications` collection (same fields as server/sensorSimulator.js). */
export async function addNotification(
  uid: string,
  n: { title: string; subtitle: string; detail: string; severity: 'critical' | 'warning'; action: string },
) {
  await setDoc(doc(collection(db, 'notifications')), {
    ...n,
    ownerId: uid,
    is_read: false,
    created_at: nowIso(),
  });
}
