// Module 8 data access: reads the signed-in user's `sensor_reading_history` and `watering_logs`
// from Firestore. Falls back to clearly-labelled demo data when the user has no readings yet or
// Firestore is unreachable, so the screen still works before the virtual sensors have run.

import { sanitizeReading, sanitizeWateringLog, windowStart } from './analyticsMath';
import { ANALYTICS_COLLECTIONS, ANALYTICS_DATA_SOURCE, FETCH_DAYS, MAX_DOCS_PER_QUERY } from './config';
import { generateDemoHistory } from './mockAnalytics';
import type { AnalyticsDataset, SensorReading, WateringLog } from './types';

function demo(now: Date, notice: string): AnalyticsDataset {
  return { ...generateDemoHistory(FETCH_DAYS, now), source: 'demo', notice, truncated: false, loadedAt: now };
}

async function loadFromFirestore(now: Date, uid: string): Promise<AnalyticsDataset> {
  // Loaded lazily so a missing or broken Firebase setup can't crash this screen at import time.
  const fs = await import('firebase/firestore');
  const { db } = await import('../api/firebaseConfig');
  const since = windowStart(FETCH_DAYS, now).getTime();

  // Only an equality filter on ownerId: no composite index is needed, and security rules can
  // limit reads to the owner. The time window and ordering are applied here.
  async function fetchOwn<T>(name: string, timeField: string, clean: (raw: Record<string, unknown>) => T | null) {
    const q = fs.query(fs.collection(db, name), fs.where('ownerId', '==', uid), fs.limit(MAX_DOCS_PER_QUERY));
    const snap = await fs.getDocs(q);
    const items: T[] = [];
    snap.forEach((doc) => {
      const raw = doc.data() as Record<string, unknown>;
      const ts = Date.parse(String(raw[timeField]));
      if (!(ts >= since)) return;
      const v = clean(raw);
      if (v) items.push(v);
    });
    return { items, truncated: snap.size >= MAX_DOCS_PER_QUERY };
  }

  const [r, w] = await Promise.all([
    fetchOwn<SensorReading>(ANALYTICS_COLLECTIONS.readings, 'recordedAt', sanitizeReading),
    fetchOwn<WateringLog>(ANALYTICS_COLLECTIONS.watering, 'wateredAt', sanitizeWateringLog),
  ]);
  if (r.items.length === 0) {
    return demo(now, 'No sensor readings yet. Open Telemetry to start the virtual sensors. Showing demo data.');
  }
  const newestFirst = (a: string, b: string) => Date.parse(b) - Date.parse(a);
  r.items.sort((a, b) => newestFirst(a.recordedAt, b.recordedAt));
  w.items.sort((a, b) => newestFirst(a.wateredAt, b.wateredAt));
  return { readings: r.items, logs: w.items, source: 'firestore', truncated: r.truncated || w.truncated, loadedAt: now };
}

/** History of the signed-in user (`uid`), or demo data when there is none. */
export async function loadAnalyticsDataset(now: Date = new Date(), uid?: string): Promise<AnalyticsDataset> {
  if (ANALYTICS_DATA_SOURCE === 'demo') {
    return demo(now, 'Demo data · Firebase not connected yet');
  }
  if (!uid) {
    return demo(now, 'Sign in to see your own history. Showing demo data.');
  }
  try {
    const data = await loadFromFirestore(now, uid);
    // Shown in the Metro terminal, so it is clear whether the charts use live data.
    if (data.source === 'firestore') {
      console.log(`[Analytics] Firestore: ${data.readings.length} readings, ${data.logs.length} watering logs`);
    } else {
      console.warn(`[Analytics] ${data.notice}`);
    }
    return data;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn(`[Analytics] Firestore unavailable: ${msg}`);
    return demo(now, `Firestore unavailable (${msg}). Showing demo data.`);
  }
}
