// Module 8: fills one account's Analytics with 30 days of sensor history and pump logs,
// for that account's own plant twins (users/{uid}/plants). Live sensor state is not touched.
//
// Run from the repo root (Node 20.6+):
//   node --env-file=sproutflow/.env server/seedMyAnalytics.js                 (lists accounts with plants)
//   node --env-file=sproutflow/.env server/seedMyAnalytics.js --uid <uid>     (adds 30 days of history)
//   node --env-file=sproutflow/.env server/seedMyAnalytics.js --uid <uid> --remove
//
// Every document gets `seedTag: "m8-demo-history"` so it can be removed with --remove.

const { initializeApp } = require('firebase/app');
const {
  getFirestore, collection, doc, getDocs, query, where, writeBatch,
} = require('firebase/firestore');

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};
if (Object.values(config).some((v) => !v)) {
  console.error('Missing EXPO_PUBLIC_FIREBASE_* settings. Run with --env-file=sproutflow/.env');
  process.exit(1);
}

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const UID = arg('--uid');
const REMOVE = process.argv.includes('--remove');
const DAYS = 30;
const TICK_HOURS = 2;
const AUTO_THRESHOLD = 30;
const REFILL_TO = 85;
const MANUAL_CHANCE = 0.015;
const SEED_TAG = 'm8-demo-history';
const BATCH_LIMIT = 450;

const db = getFirestore(initializeApp(config));

async function listOwners() {
  const snap = await getDocs(collection(db, 'mock_sensor_state'));
  const owners = new Map();
  snap.forEach((d) => {
    const v = d.data();
    if (!v.ownerId) return;
    const list = owners.get(v.ownerId) ?? [];
    list.push(v.plantNickname ?? d.id);
    owners.set(v.ownerId, list);
  });
  const settings = await getDocs(collection(db, 'user_settings'));
  const names = new Map();
  settings.forEach((d) => names.set(d.id, `${d.data().fullName ?? ''} <${d.data().email ?? ''}>`));
  for (const [uid, plants] of owners) console.log(`${uid}  ${names.get(uid) ?? ''}  plants: ${plants.join(', ')}`);
  if (owners.size === 0) console.log('No accounts with plant twins found.');
}

function generate(plants, now) {
  const readings = [];
  const logs = [];
  const end = new Date(now);
  end.setMinutes(0, 0, 0);
  end.setHours(end.getHours() - 1); // stop before the live readings of the last hour
  const ticks = Math.floor((DAYS * 24) / TICK_HOURS);

  plants.forEach((p, pi) => {
    let moisture = 55 + pi * 10;
    let tank = 90;
    for (let i = ticks; i >= 0; i--) {
      const t = new Date(end.getTime() - i * TICK_HOURS * 3600e3);
      const hour = t.getHours();
      moisture = Math.max(5, moisture - (1 + Math.random() + (hour >= 11 && hour <= 16 ? 0.8 : 0)));
      const dayN = Math.floor(t.getTime() / 864e5);
      const drift = 2.5 * Math.sin(dayN * 0.9) + 1.5 * Math.sin(dayN * 0.37);
      const temp = 27 + drift + 3.5 * Math.sin(((hour - 9) / 24) * 2 * Math.PI) + (Math.random() - 0.5) * 1.2;
      const humDrift = 9 * Math.sin(dayN * 0.8 + 1.3) + 4 * Math.sin(dayN * 2.1);
      const humidity = 63 + humDrift + 6 * Math.cos(((hour - 4) / 24) * 2 * Math.PI) + (Math.random() - 0.5) * 8;
      readings.push({
        plantId: p.id,
        plantNickname: p.name,
        ownerId: UID,
        recordedAt: t.toISOString(),
        soilMoisturePercent: Math.round(moisture * 10) / 10,
        temperatureCelsius: Math.round(temp * 10) / 10,
        humidityPercent: Math.round(Math.min(98, Math.max(20, humidity))),
        lightLux: hour >= 7 && hour <= 18 ? Math.round(600 + Math.random() * 500) : Math.round(Math.random() * 40),
        waterTankLevelPercent: tank,
        seedTag: SEED_TAG,
      });
      let log = null;
      if (moisture < AUTO_THRESHOLD && tank >= 10) {
        log = { trigger: 'auto', litersUsed: Math.round((0.8 + Math.random() * 0.6) * 10) / 10 };
      } else if (Math.random() < MANUAL_CHANCE && tank >= 10) {
        log = { trigger: 'manual', litersUsed: Math.round((0.5 + Math.random() * 0.7) * 10) / 10 };
      }
      if (log) {
        logs.push({ plantId: p.id, ownerId: UID, wateredAt: t.toISOString(), ...log, seedTag: SEED_TAG });
        moisture = REFILL_TO;
        tank -= 10;
      }
      if (tank < 20) tank = 95;
    }
  });
  return { readings, logs };
}

async function writeAll(name, docs) {
  for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const d of docs.slice(i, i + BATCH_LIMIT)) batch.set(doc(collection(db, name)), d);
    await batch.commit();
    console.log(`  ${name}: ${Math.min(i + BATCH_LIMIT, docs.length)}/${docs.length}`);
  }
}

async function removeSeeded(name) {
  const snap = await getDocs(query(collection(db, name), where('ownerId', '==', UID), where('seedTag', '==', SEED_TAG)));
  for (let i = 0; i < snap.docs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    snap.docs.slice(i, i + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  console.log(`  ${name}: removed ${snap.size}`);
}

(async () => {
  if (!UID) {
    await listOwners();
    process.exit(0);
  }
  if (REMOVE) {
    await removeSeeded('sensor_reading_history');
    await removeSeeded('watering_logs');
    process.exit(0);
  }
  const plantSnap = await getDocs(collection(db, 'users', UID, 'plants'));
  const plants = plantSnap.docs.map((d) => ({ id: d.id, name: d.data().name ?? d.id }));
  if (plants.length === 0) {
    console.error('This account has no plant twins (users/{uid}/plants).');
    process.exit(1);
  }
  const { readings, logs } = generate(plants, new Date());
  console.log(`Plants: ${plants.map((p) => p.name).join(', ')}`);
  console.log(`Adding ${DAYS} days: ${readings.length} readings, ${logs.length} watering logs`);
  await writeAll('sensor_reading_history', readings);
  await writeAll('watering_logs', logs);
  console.log('Done.');
  process.exit(0);
})().catch((e) => {
  console.error('Failed:', e.message || e);
  process.exit(1);
});
