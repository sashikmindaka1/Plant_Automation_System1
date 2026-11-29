// Connects the Telemetry simulator screen (Module 4) to Firestore without changing its UI:
//  - the screen's slider values show the selected plant's latest reading (mock_sensor_state),
//  - moving a slider saves a new reading for that plant,
//  - while the mock engine is active, every plant gets a new drifted reading each tick,
//  - crossing the low soil / low tank thresholds adds a Module 6 alert (if that alert switch is on).

import { useEffect, useRef, useState } from 'react';

import { useUid } from '../auth/AuthProvider';
import {
  addNotification,
  publishTelemetry,
  usePlants,
  useSensorStates,
  type GardenPlant,
  type SensorState,
  type Telemetry,
} from './garden';

/** The values the simulator screen edits. */
export type SensorValues = Pick<
  Telemetry,
  'soilMoisturePercent' | 'waterTankLevelPercent' | 'temperatureCelsius' | 'lightLux'
>;

export type VirtualSensor = {
  plants: GardenPlant[];
  selectedId: string | null;
  select: (plantId: string) => void;
  /** One line for the screen: sync state or what to do next. */
  status: string;
  error: boolean;
};

/** How often the mock engine sends a new reading for every plant (ms). */
export const ENGINE_TICK_MS = 30000;
/** Same thresholds the simulator screen uses for its own low-soil / low-tank warnings. */
const SOIL_ALERT_BELOW = 30;
const TANK_ALERT_BELOW = 25;
const DEFAULT_HUMIDITY = 65;

const pick = (t: Telemetry): SensorValues => ({
  soilMoisturePercent: Math.round(t.soilMoisturePercent),
  waterTankLevelPercent: Math.round(t.waterTankLevelPercent),
  temperatureCelsius: Math.round(t.temperatureCelsius),
  lightLux: Math.round(t.lightLux),
});

const keyOf = (v: SensorValues) =>
  [v.soilMoisturePercent, v.waterTankLevelPercent, v.temperatureCelsius, v.lightLux].map(Math.round).join('|');

/** One engine tick: soil dries a little (faster in the afternoon), air values drift. */
function drift(t: Telemetry): Telemetry {
  const hour = new Date().getHours();
  const day = hour >= 7 && hour <= 18;
  const dry = 1 + Math.random() + (hour >= 11 && hour <= 16 ? 0.8 : 0);
  return {
    soilMoisturePercent: Math.max(5, t.soilMoisturePercent - dry),
    temperatureCelsius: t.temperatureCelsius + (Math.random() - 0.5) * 0.6,
    humidityPercent: Math.min(98, Math.max(20, t.humidityPercent + (Math.random() - 0.5) * 3)),
    lightLux: day ? 600 + Math.random() * 500 : Math.random() * 40,
    waterTankLevelPercent: t.waterTankLevelPercent,
  };
}

export function useVirtualSensorSync(opts: {
  engineActive: boolean;
  values: SensorValues;
  apply: (values: SensorValues) => void;
  alerts: { soil: boolean; tank: boolean };
}): VirtualSensor {
  const uid = useUid();
  const { plants } = usePlants();
  const states = useSensorStates(plants.map((p) => p.id));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const plant = plants.find((p) => p.id === selectedId) ?? plants[0] ?? null;
  const state: SensorState | undefined = plant ? states[plant.id] : undefined;

  // Values last loaded from / saved to Firestore, so the screen's own state changes are not echoed back.
  const syncedKey = useRef('');
  const latest = useRef({ uid, plants, states, alerts: opts.alerts, apply: opts.apply });
  useEffect(() => {
    latest.current = { uid, plants, states, alerts: opts.alerts, apply: opts.apply };
  });

  const publish = async (p: GardenPlant, prev: Telemetry, next: Telemetry) => {
    const { uid: owner, alerts } = latest.current;
    try {
      await publishTelemetry(owner, { id: p.id, name: p.name }, next);
      if (alerts.soil && prev.soilMoisturePercent >= SOIL_ALERT_BELOW && next.soilMoisturePercent < SOIL_ALERT_BELOW) {
        await addNotification(owner, {
          title: 'Critically Dry Soil',
          subtitle: p.name,
          detail: `Soil moisture dropped to ${Math.round(next.soilMoisturePercent)}%.`,
          severity: 'critical',
          action: 'Water Now',
        });
      }
      if (alerts.tank && prev.waterTankLevelPercent >= TANK_ALERT_BELOW && next.waterTankLevelPercent < TANK_ALERT_BELOW) {
        await addNotification(owner, {
          title: 'Water Tank Low',
          subtitle: p.name,
          detail: `Tank level dropped to ${Math.round(next.waterTankLevelPercent)}%. Refill required for auto-watering.`,
          severity: 'warning',
          action: 'Refill Tank',
        });
      }
      setLastSync(new Date().toLocaleTimeString());
      setSyncError(null);
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : String(error));
    }
  };

  // Firestore → screen: show the selected plant's latest reading.
  useEffect(() => {
    if (!state) return;
    const v = pick(state.telemetry);
    syncedKey.current = keyOf(v);
    latest.current.apply(v);
  }, [state?.updatedAt, plant?.id]);

  // Screen → Firestore: save slider changes for the selected plant (debounced while dragging).
  const valuesKey = keyOf(opts.values);
  useEffect(() => {
    if (!plant || valuesKey === syncedKey.current) return undefined;
    const values = opts.values;
    const timer = setTimeout(() => {
      const prev = latest.current.states[plant.id]?.telemetry ?? { ...values, humidityPercent: DEFAULT_HUMIDITY };
      syncedKey.current = valuesKey;
      publish(plant, prev, { ...prev, ...values });
    }, 700);
    return () => clearTimeout(timer);
  }, [valuesKey, plant?.id]);

  // Mock engine: a new reading for every plant each tick while the screen is open.
  useEffect(() => {
    if (!opts.engineActive || !uid) return undefined;
    const timer = setInterval(() => {
      const { plants: list, states: map } = latest.current;
      for (const p of list) {
        const prev = map[p.id]?.telemetry;
        if (prev) publish(p, prev, drift(prev));
      }
    }, ENGINE_TICK_MS);
    return () => clearInterval(timer);
  }, [opts.engineActive, uid]);

  const status = syncError
    ? `Firebase sync failed: ${syncError}`
    : plants.length === 0
      ? 'Add a plant in My Garden to start the virtual sensors.'
      : lastSync
        ? `Synced to Firebase at ${lastSync}`
        : opts.engineActive
          ? `Live: every plant gets a new reading each ${ENGINE_TICK_MS / 1000}s.`
          : 'Engine paused: move a slider to send a reading.';

  return { plants, selectedId: plant?.id ?? null, select: setSelectedId, status, error: syncError !== null };
}
