import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { useUid } from '../auth/AuthProvider';
import { usePlants, useSensorStates, waterPlant } from '../data/garden';

type PumpMode = 'manual' | 'automatic';

interface WateringRule {
  enabled: boolean;
  threshold: number;
  plantId: string;
}

interface PumpState {
  enabled: boolean;
  running: boolean;
  mode: PumpMode | null;
  flowRate: number;
  tankLevel: number;
  totalLiters: number;
}

interface WateringSchedule {
  id: string;
  plantId: string;
  time: string;
  days: number[];
  durationMinutes: number;
  enabled: boolean;
}

interface ActivityItem {
  id: string;
  title: string;
  detail: string;
  createdAt: Date;
}

interface PlantOption {
  id: string;
  name: string;
  zone: string;
  moisture: number;
}

interface ScheduleForm {
  plantId: string;
  time: string;
  days: number[];
  duration: string;
}

const INITIAL_PLANTS: PlantOption[] = [
  { id: 'basil-twin-1', name: 'Basil Twin #1', zone: 'Zone A', moisture: 68 },
  { id: 'tomato-twin-2', name: 'Tomato Twin #2', zone: 'Zone B', moisture: 31 },
  { id: 'mint-twin-3', name: 'Mint Twin #3', zone: 'Zone C', moisture: 22 },
];

const WEEKDAYS = [
  { value: 1, short: 'M', label: 'Monday' },
  { value: 2, short: 'T', label: 'Tuesday' },
  { value: 3, short: 'W', label: 'Wednesday' },
  { value: 4, short: 'T', label: 'Thursday' },
  { value: 5, short: 'F', label: 'Friday' },
  { value: 6, short: 'S', label: 'Saturday' },
  { value: 0, short: 'S', label: 'Sunday' },
];

const INITIAL_SCHEDULES: WateringSchedule[] = [
  {
    id: 'demo-weekly-basil',
    plantId: 'basil-twin-1',
    time: '07:30',
    days: [1, 3, 5],
    durationMinutes: 5,
    enabled: true,
  },
];

const TANK_CAPACITY_LITERS = 20;
const FIREBASE_CONFIGURED = [
  process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
].every((value) => Boolean(value?.trim()));

const initialForm = (plantId: string): ScheduleForm => ({
  plantId,
  time: '07:30',
  days: [],
  duration: '5',
});

function isValidScheduleDocument(
  id: string,
  value: Record<string, unknown>,
): WateringSchedule | null {
  const time = value.time;
  const days = value.days;
  const durationMinutes = value.durationMinutes;
  const plantId = value.plantId;
  if (
    typeof plantId !== 'string' ||
    typeof time !== 'string' ||
    !/^\d{2}:\d{2}$/.test(time) ||
    !Array.isArray(days) ||
    !days.every((day) => typeof day === 'number' && WEEKDAYS.some((item) => item.value === day)) ||
    typeof durationMinutes !== 'number' ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1 ||
    durationMinutes > 120
  ) {
    return null;
  }
  const [hours, minutes] = time.split(':').map(Number);
  if (hours > 23 || minutes > 59 || days.length === 0) return null;
  return {
    id,
    plantId,
    time,
    days,
    durationMinutes,
    enabled: value.enabled === true,
  };
}

function nextScheduleDate(schedule: WateringSchedule, now: Date): Date | null {
  const [hours, minutes] = schedule.time.split(':').map(Number);
  for (let offset = 0; offset < 8; offset += 1) {
    const candidate = new Date(now);
    candidate.setDate(now.getDate() + offset);
    candidate.setHours(hours, minutes, 0, 0);
    if (schedule.days.includes(candidate.getDay()) && candidate.getTime() >= now.getTime()) {
      return candidate;
    }
  }
  return null;
}

function formatClock(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatNextDate(date: Date): string {
  return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatActivityTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function getDayNames(days: number[]): string {
  return WEEKDAYS.filter((day) => days.includes(day.value))
    .map((day) => day.label.slice(0, 3))
    .join(', ');
}

function ProgressBar({
  value,
  color = '#2F9E5B',
}: {
  value: number;
  color?: string;
}) {
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: color }]} />
    </View>
  );
}

function PlantChoices({
  plants,
  selectedId,
  onSelect,
}: {
  plants: PlantOption[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <View style={styles.plantChoices}>
      {plants.map((plant) => (
        <TouchableOpacity
          key={plant.id}
          accessibilityRole="button"
          accessibilityState={{ selected: selectedId === plant.id }}
          onPress={() => onSelect(plant.id)}
          style={[styles.plantChoice, selectedId === plant.id && styles.plantChoiceSelected]}
        >
          <Text style={[styles.plantChoiceName, selectedId === plant.id && styles.plantChoiceNameSelected]}>
            {plant.name}
          </Text>
          <Text style={[styles.plantChoiceZone, selectedId === plant.id && styles.plantChoiceNameSelected]}>
            {plant.zone}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export default function AutoWateringScreen() {
  const router = useRouter();
  // Plants come from Module 3 (users/{uid}/plants) and their moisture from the live sensor state.
  // INITIAL_PLANTS is only shown until the user's plants have loaded.
  const uid = useUid();
  const { plants: gardenPlants } = usePlants();
  const sensorStates = useSensorStates(gardenPlants.map((p) => p.id));
  const plants = useMemo<PlantOption[]>(
    () =>
      gardenPlants.length > 0
        ? gardenPlants.map((p) => ({
            id: p.id,
            name: p.name,
            zone: p.zone,
            moisture: Math.round(sensorStates[p.id]?.telemetry.soilMoisturePercent ?? 50),
          }))
        : INITIAL_PLANTS,
    [gardenPlants, sensorStates],
  );
  const [plantMoisture, setPlantMoisture] = useState<Record<string, number>>(
    Object.fromEntries(INITIAL_PLANTS.map((plant) => [plant.id, plant.moisture])),
  );
  const [rule, setRule] = useState<WateringRule>({
    enabled: false,
    threshold: 30,
    plantId: 'tomato-twin-2',
  });
  const [pump, setPump] = useState<PumpState>({
    enabled: true,
    running: false,
    mode: null,
    flowRate: 1.2,
    tankLevel: 72,
    totalLiters: 0,
  });
  const [schedules, setSchedules] = useState<WateringSchedule[]>(INITIAL_SCHEDULES);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [scheduleModalVisible, setScheduleModalVisible] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [form, setForm] = useState<ScheduleForm>(initialForm('tomato-twin-2'));
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const moistureRef = useRef(31);
  const tankRef = useRef(72);
  const runLitersRef = useRef(0);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedPlant = plants.find((plant) => plant.id === rule.plantId) ?? plants[0];
  const soilMoisture = plantMoisture[rule.plantId] ?? selectedPlant.moisture;
  const activeScheduleCount = schedules.filter((schedule) => schedule.enabled).length;

  const upcomingSchedules = useMemo(
    () =>
      schedules
        .filter((schedule) => schedule.enabled)
        .map((schedule) => ({ schedule, nextDate: nextScheduleDate(schedule, new Date()) }))
        .filter((item): item is { schedule: WateringSchedule; nextDate: Date } => item.nextDate !== null)
        .sort((a, b) => a.nextDate.getTime() - b.nextDate.getTime()),
    [schedules],
  );
  const scheduleCards = [
    ...upcomingSchedules,
    ...schedules
      .filter((schedule) => !schedule.enabled)
      .map((schedule) => ({ schedule, nextDate: null })),
  ];

  useEffect(() => {
    moistureRef.current = soilMoisture;
  }, [soilMoisture, rule.plantId]);

  useEffect(() => {
    tankRef.current = pump.tankLevel;
  }, [pump.tankLevel]);

  const showNotice = (message: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => setNotice(''), 4500);
  };

  const addActivity = (title: string, detail: string) => {
    setActivity((current) =>
      [{ id: `${Date.now()}-${Math.random()}`, title, detail, createdAt: new Date() }, ...current].slice(0, 8),
    );
  };

  const syncSchedule = async (schedule: WateringSchedule) => {
    if (!FIREBASE_CONFIGURED) return;
    try {
      const fs = await import('firebase/firestore');
      const { db } = await import('../api/firebaseConfig');
      const { id, ...data } = schedule;
      await fs.setDoc(fs.doc(db, 'watering_schedules', id), { ...data, ownerId: uid });
    } catch (error) {
      console.warn('[Auto watering] Schedule sync failed:', error);
      showNotice('Schedule saved in this session, but could not sync to Firestore.');
    }
  };

  const removeSyncedSchedule = async (scheduleId: string) => {
    if (!FIREBASE_CONFIGURED) return;
    try {
      const fs = await import('firebase/firestore');
      const { db } = await import('../api/firebaseConfig');
      await fs.deleteDoc(fs.doc(db, 'watering_schedules', scheduleId));
    } catch (error) {
      console.warn('[Auto watering] Schedule deletion sync failed:', error);
      showNotice('Schedule removed in this session, but could not sync its deletion.');
    }
  };

  const syncWateringLog = async (plantId: string, litersUsed: number, mode: PumpMode, finalMoisture: number) => {
    if (!FIREBASE_CONFIGURED) return;
    try {
      const plant = gardenPlants.find((p) => p.id === plantId);
      const state = sensorStates[plantId];
      if (plant && state) {
        // Real plant: update its live sensor state too, so Home, Garden and Analytics see the run.
        await waterPlant(uid, { id: plant.id, name: plant.name }, state.telemetry, {
          trigger: mode === 'automatic' ? 'auto' : 'manual',
          targetMoisture: finalMoisture,
          liters: litersUsed,
          tankUse: (litersUsed / TANK_CAPACITY_LITERS) * 100,
        });
        return;
      }
      const fs = await import('firebase/firestore');
      const { db } = await import('../api/firebaseConfig');
      await fs.addDoc(fs.collection(db, 'watering_logs'), {
        plantId,
        ownerId: uid,
        wateredAt: new Date().toISOString(),
        litersUsed: Math.round(litersUsed * 1000) / 1000,
        trigger: mode === 'automatic' ? 'auto' : 'manual',
      });
    } catch (error) {
      console.warn('[Auto watering] Watering log sync failed:', error);
      showNotice('Watering completed, but its log could not sync to Firestore.');
    }
  };

  useEffect(() => {
    if (!FIREBASE_CONFIGURED || !uid) return undefined;
    let active = true;
    const loadSchedules = async () => {
      try {
        const fs = await import('firebase/firestore');
        const { db } = await import('../api/firebaseConfig');
        // Only this user's schedules.
        const snapshot = await fs.getDocs(
          fs.query(fs.collection(db, 'watering_schedules'), fs.where('ownerId', '==', uid)),
        );
        const loaded = snapshot.docs
          .map((document) => isValidScheduleDocument(document.id, document.data()))
          .filter((item): item is WateringSchedule => item !== null);
        if (active) setSchedules(loaded);
      } catch (error) {
        console.warn('[Auto watering] Schedule load failed:', error);
        if (active) showNotice('Firestore is unavailable. Schedules are running locally.');
      }
    };
    void loadSchedules();
    return () => {
      active = false;
    };
  }, [uid]);

  // Live moisture from Firestore, except for the plant the pump is watering right now.
  useEffect(() => {
    setPlantMoisture((current) => {
      const next = { ...current };
      for (const [id, state] of Object.entries(sensorStates)) {
        if (pump.running && id === rule.plantId) continue;
        next[id] = state.telemetry.soilMoisturePercent;
      }
      return next;
    });
  }, [sensorStates]);

  // Keep the selected plant valid once the user's plants have loaded.
  useEffect(() => {
    if (plants.length > 0 && !plants.some((p) => p.id === rule.plantId)) {
      setRule((current) => ({ ...current, plantId: plants[0].id }));
    }
  }, [plants, rule.plantId]);

  useEffect(() => {
    // Local drying only for plants without a virtual sensor; the Telemetry engine dries real ones.
    if (!pump.running && !sensorStates[rule.plantId]) {
      const decayTimer = setInterval(() => {
        const nextMoisture = Math.max(0, moistureRef.current - 1);
        moistureRef.current = nextMoisture;
        setPlantMoisture((current) => ({ ...current, [rule.plantId]: nextMoisture }));
      }, 10000);
      return () => clearInterval(decayTimer);
    }
    return undefined;
  }, [pump.running, rule.plantId, sensorStates]);

  const stopPump = (completed = false, notification?: string) => {
    if (!pump.running) return;
    const mode = pump.mode ?? 'manual';
    const targetName = selectedPlant.name;
    const used = runLitersRef.current;
    runLitersRef.current = 0;
    setPump((current) => ({ ...current, running: false, mode: null }));
    const message = completed ? 'Automatic watering finished.' : 'Virtual pump stopped.';
    addActivity(completed ? 'Automatic watering complete' : 'Pump stopped', `${targetName} · ${used.toFixed(2)} L used`);
    showNotice(notification ?? message);
    if (used > 0) void syncWateringLog(rule.plantId, used, mode, moistureRef.current);
  };

  const startPump = (mode: PumpMode) => {
    if (pump.running) return;
    if (!pump.enabled) {
      showNotice('Turn on the virtual pump before starting a watering run.');
      return;
    }
    if (tankRef.current <= 0) {
      showNotice('The virtual water tank is empty. Refill it before watering.');
      return;
    }
    runLitersRef.current = 0;
    setPump((current) => ({ ...current, running: true, mode }));
    addActivity(mode === 'automatic' ? 'Automatic watering started' : 'Manual watering started', selectedPlant.name);
    showNotice(mode === 'automatic' ? 'Automatic watering started.' : 'Virtual pump started manually.');
  };

  useEffect(() => {
    if (!pump.running || !pump.mode) return undefined;
    const targetPlantId = rule.plantId;
    const activeMode = pump.mode;
    const runTimer = setInterval(() => {
      const availableLiters = (tankRef.current / 100) * TANK_CAPACITY_LITERS;
      const litersUsed = Math.min(pump.flowRate / 30, availableLiters);
      if (litersUsed <= 0) {
        stopPump();
        return;
      }

      runLitersRef.current += litersUsed;
      const nextTank = Math.max(0, tankRef.current - (litersUsed / TANK_CAPACITY_LITERS) * 100);
      tankRef.current = nextTank;
      setPump((current) => ({
        ...current,
        tankLevel: nextTank,
        totalLiters: current.totalLiters + litersUsed,
      }));

      const nextMoisture = Math.min(100, moistureRef.current + 1.5);
      moistureRef.current = nextMoisture;
      setPlantMoisture((current) => ({ ...current, [targetPlantId]: nextMoisture }));

      if (nextTank <= 0) {
        stopPump(false, 'The virtual tank is empty. The pump stopped automatically.');
      } else if (activeMode === 'automatic' && nextMoisture >= Math.min(100, rule.threshold + 10)) {
        stopPump(true);
      }
    }, 2000);
    return () => clearInterval(runTimer);
  }, [pump.running, pump.mode, pump.flowRate, rule.plantId, rule.threshold]);

  useEffect(() => {
    if (!rule.enabled || pump.running || soilMoisture >= rule.threshold) return;
    if (!pump.enabled || pump.tankLevel <= 0) return;
    startPump('automatic');
  }, [rule.enabled, rule.threshold, soilMoisture, pump.enabled, pump.running, pump.tankLevel]);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const setPumpPower = (enabled: boolean) => {
    setPump((current) => ({ ...current, enabled }));
    if (!enabled && pump.running) stopPump();
    else if (!enabled) showNotice('Virtual pump disabled.');
    else showNotice('Virtual pump enabled and ready.');
  };

  const selectPlant = (plantId: string) => {
    if (pump.running) stopPump();
    setRule((current) => ({ ...current, plantId }));
  };

  const openNewSchedule = () => {
    setEditingScheduleId(null);
    setForm(initialForm(rule.plantId));
    setFormError('');
    setScheduleModalVisible(true);
  };

  const openEditSchedule = (schedule: WateringSchedule) => {
    setEditingScheduleId(schedule.id);
    setForm({
      plantId: schedule.plantId,
      time: schedule.time,
      days: [...schedule.days],
      duration: String(schedule.durationMinutes),
    });
    setFormError('');
    setScheduleModalVisible(true);
  };

  const saveSchedule = () => {
    const [hours, minutes] = form.time.split(':').map(Number);
    const duration = Number(form.duration);
    if (!plants.some((plant) => plant.id === form.plantId)) {
      setFormError('Choose a plant or garden zone.');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(form.time) || hours > 23 || minutes > 59) {
      setFormError('Enter a valid 24-hour time, such as 07:30 or 18:45.');
      return;
    }
    if (form.days.length === 0) {
      setFormError('Select at least one watering day.');
      return;
    }
    if (!Number.isInteger(duration) || duration < 1 || duration > 120) {
      setFormError('Duration must be a whole number between 1 and 120 minutes.');
      return;
    }
    const schedule: WateringSchedule = {
      id: editingScheduleId ?? `schedule-${Date.now()}`,
      plantId: form.plantId,
      time: form.time,
      days: [...form.days].sort((a, b) => a - b),
      durationMinutes: duration,
      enabled: editingScheduleId
        ? schedules.find((item) => item.id === editingScheduleId)?.enabled ?? true
        : true,
    };
    setSchedules((current) =>
      editingScheduleId
        ? current.map((item) => (item.id === editingScheduleId ? schedule : item))
        : [...current, schedule],
    );
    setScheduleModalVisible(false);
    setFormError('');
    showNotice(editingScheduleId ? 'Watering schedule updated.' : 'Watering schedule created.');
    void syncSchedule(schedule);
  };

  const toggleSchedule = (schedule: WateringSchedule) => {
    const updated = { ...schedule, enabled: !schedule.enabled };
    setSchedules((current) => current.map((item) => (item.id === schedule.id ? updated : item)));
    void syncSchedule(updated);
    showNotice(updated.enabled ? 'Schedule enabled.' : 'Schedule paused.');
  };

  const deleteSchedule = (schedule: WateringSchedule) => {
    setSchedules((current) => current.filter((item) => item.id !== schedule.id));
    void removeSyncedSchedule(schedule.id);
    showNotice('Watering schedule deleted.');
  };

  const refillTank = () => {
    if (pump.running) return;
    tankRef.current = 100;
    setPump((current) => ({ ...current, tankLevel: 100 }));
    addActivity('Virtual tank refilled', 'Tank level restored to 100%');
    showNotice('Virtual water tank refilled.');
  };

  const automationStatus = !rule.enabled
    ? 'Automation is paused'
    : !pump.enabled
      ? 'Waiting for the pump to be enabled'
      : pump.running && pump.mode === 'automatic'
        ? 'Watering automatically'
        : pump.tankLevel <= 0
          ? 'Waiting for a tank refill'
          : soilMoisture < rule.threshold
            ? 'Soil is below threshold'
            : 'Monitoring soil moisture';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <LinearGradient
            colors={['#2F9E5B', '#1B5E34', '#0F3D22']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <View style={[styles.heroCircle, styles.heroCircleLarge]} />
            <View style={[styles.heroCircle, styles.heroCircleSmall]} />
            <View style={styles.heroTopRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={() => router.back()}
                style={styles.backButton}
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <View style={styles.heroBrand}>
                <Ionicons name="leaf" size={15} color="#A7F3D0" />
                <Text style={styles.brandLabel}>SPROUTFLOW · SMART GARDEN</Text>
              </View>
              <View style={styles.heroSpacer} />
            </View>
            <Text style={styles.heroTitle}>Automated Watering</Text>
            <Text style={styles.heroSubtitle}>Healthy plants, watered at the right moment.</Text>
            <View style={styles.virtualTag}>
              <Ionicons name="hardware-chip-outline" size={14} color="#C9F5D7" />
              <Text style={styles.virtualTagText}>VIRTUAL SIMULATION · NO HARDWARE CONTROL</Text>
            </View>
          </LinearGradient>

          {notice ? (
            <View style={styles.notice}>
              <Ionicons name="information-circle" size={19} color="#17603A" />
              <Text style={styles.noticeText}>{notice}</Text>
              <TouchableOpacity accessibilityLabel="Dismiss notification" onPress={() => setNotice('')}>
                <Ionicons name="close" size={18} color="#17603A" />
              </TouchableOpacity>
            </View>
          ) : null}

          <View style={[styles.statusCard, notice ? styles.statusCardAfterNotice : null]}>
            <View style={styles.statusIcon}>
              <Ionicons name={rule.enabled ? 'sparkles-outline' : 'pause-outline'} size={23} color="#FFFFFF" />
            </View>
            <View style={styles.statusInfo}>
              <Text style={styles.eyebrowLight}>AUTOMATION STATUS</Text>
              <Text style={styles.statusTitle}>{automationStatus}</Text>
              <Text style={styles.statusDescription}>
                {rule.enabled
                  ? `Water ${selectedPlant.name} below ${rule.threshold}% moisture`
                  : 'Enable the rule to monitor your selected plant'}
              </Text>
            </View>
            <Switch
              accessibilityLabel="Enable automatic watering"
              value={rule.enabled}
              onValueChange={(enabled) => {
                setRule((current) => ({ ...current, enabled }));
                if (!enabled && pump.running && pump.mode === 'automatic') stopPump();
                showNotice(enabled ? 'Automatic watering enabled.' : 'Automatic watering paused.');
              }}
              trackColor={{ false: '#567362', true: '#91D6A9' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeadingRow}>
              <View style={styles.headingIcon}>
                <Ionicons name="leaf-outline" size={19} color="#247744" />
              </View>
              <View style={styles.headingCopy}>
                <Text style={styles.cardTitle}>Soil moisture</Text>
                <Text style={styles.cardSubtitle}>Choose a plant and set its watering point</Text>
              </View>
              <View style={styles.liveTag}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>LIVE</Text>
              </View>
            </View>

            <PlantChoices plants={plants} selectedId={rule.plantId} onSelect={selectPlant} />

            <View style={styles.moistureReadout}>
              <View>
                <Text style={styles.metricLabel}>CURRENT SOIL MOISTURE</Text>
                <Text style={styles.moistureValue}>
                  {soilMoisture}<Text style={styles.percent}>%</Text>
                </Text>
              </View>
              <View style={[styles.moistureBadge, soilMoisture < rule.threshold ? styles.badgeDry : styles.badgeHealthy]}>
                <Ionicons
                  name={soilMoisture < rule.threshold ? 'alert-circle-outline' : 'checkmark-circle-outline'}
                  size={15}
                  color={soilMoisture < rule.threshold ? '#B45309' : '#237542'}
                />
                <Text style={[styles.moistureBadgeText, soilMoisture < rule.threshold && styles.dryText]}>
                  {soilMoisture < rule.threshold ? 'NEEDS WATER' : 'IN RANGE'}
                </Text>
              </View>
            </View>
            <ProgressBar value={soilMoisture} color={soilMoisture < rule.threshold ? '#E6A23C' : '#2F9E5B'} />

            <View style={styles.thresholdPanel}>
              <View style={styles.thresholdCopy}>
                <Text style={styles.thresholdTitle}>Watering threshold</Text>
                <Text style={styles.thresholdHint}>Start watering when soil drops below this level</Text>
              </View>
              <View style={styles.thresholdControls}>
                <TouchableOpacity
                  accessibilityLabel="Decrease threshold by five percent"
                  onPress={() => setRule((current) => ({ ...current, threshold: Math.max(10, current.threshold - 5) }))}
                  style={styles.stepButton}
                >
                  <Ionicons name="remove" size={19} color="#28633D" />
                </TouchableOpacity>
                <Text style={styles.thresholdValue}>{rule.threshold}%</Text>
                <TouchableOpacity
                  accessibilityLabel="Increase threshold by five percent"
                  onPress={() => setRule((current) => ({ ...current, threshold: Math.min(80, current.threshold + 5) }))}
                  style={styles.stepButton}
                >
                  <Ionicons name="add" size={19} color="#28633D" />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeadingRow}>
              <View style={[styles.headingIcon, styles.waterIcon]}>
                <Ionicons name="water-outline" size={19} color="#287B8A" />
              </View>
              <View style={styles.headingCopy}>
                <Text style={styles.cardTitle}>Virtual water pump</Text>
                <Text style={styles.cardSubtitle}>A safe, on-screen pump simulation</Text>
              </View>
              <View style={[styles.pumpStatus, pump.running ? styles.pumpStatusOn : styles.pumpStatusOff]}>
                <View style={[styles.pumpDot, pump.running && styles.pumpDotOn]} />
                <Text style={[styles.pumpStatusText, pump.running && styles.pumpStatusTextOn]}>
                  {pump.running ? 'ON' : 'OFF'}
                </Text>
              </View>
            </View>

            <View style={styles.pumpPowerRow}>
              <View style={styles.powerCopy}>
                <Text style={styles.powerTitle}>Pump power</Text>
                <Text style={styles.powerHint}>{pump.enabled ? 'Ready for manual or automatic watering' : 'Pump disabled'}</Text>
              </View>
              <Switch
                accessibilityLabel="Enable virtual pump"
                value={pump.enabled}
                onValueChange={setPumpPower}
                trackColor={{ false: '#D5DED8', true: '#9CD9AE' }}
                thumbColor={pump.enabled ? '#2F9E5B' : '#FFFFFF'}
              />
            </View>

            <View style={styles.metricGrid}>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>FLOW RATE</Text>
                <Text style={styles.metricValue}>{pump.flowRate.toFixed(1)} <Text style={styles.metricUnit}>L/min</Text></Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>TOTAL WATER USED</Text>
                <Text style={styles.metricValue}>{pump.totalLiters.toFixed(2)} <Text style={styles.metricUnit}>L</Text></Text>
              </View>
            </View>

            <View style={styles.tankHeader}>
              <View style={styles.tankLabelRow}>
                <Ionicons name="water" size={16} color="#32889A" />
                <Text style={styles.tankLabel}>Virtual tank level</Text>
              </View>
              <Text style={[styles.tankPercent, pump.tankLevel < 20 && styles.dryText]}>
                {Math.round(pump.tankLevel)}%
              </Text>
            </View>
            <ProgressBar value={pump.tankLevel} color={pump.tankLevel < 20 ? '#E6A23C' : '#41AFC0'} />
            <View style={styles.tankActionRow}>
              <Text style={styles.tankHint}>
                {pump.tankLevel < 20 ? 'Low tank · refill before the next run' : `${((pump.tankLevel / 100) * TANK_CAPACITY_LITERS).toFixed(1)} L remaining`}
              </Text>
              <TouchableOpacity onPress={refillTank} disabled={pump.running} style={styles.refillButton}>
                <Ionicons name="refresh-outline" size={14} color={pump.running ? '#AAB5AE' : '#247744'} />
                <Text style={[styles.refillText, pump.running && styles.disabledText]}>Refill tank</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.pumpActions}>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={!pump.enabled || pump.running || pump.tankLevel <= 0}
                onPress={() => startPump('manual')}
                style={[styles.startButton, (!pump.enabled || pump.running || pump.tankLevel <= 0) && styles.buttonDisabled]}
              >
                <Ionicons name="play" size={16} color="#FFFFFF" />
                <Text style={styles.startButtonText}>Start manually</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={!pump.running}
                onPress={() => stopPump()}
                style={[styles.stopButton, !pump.running && styles.stopButtonDisabled]}
              >
                <Ionicons name="stop" size={16} color={pump.running ? '#A43B37' : '#AAB5AE'} />
                <Text style={[styles.stopButtonText, !pump.running && styles.disabledText]}>Stop pump</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.virtualDisclaimer}>This virtual pump only updates the app simulation; it does not control physical equipment.</Text>
          </View>

          <View style={styles.sectionHeading}>
            <View>
              <Text style={styles.sectionTitle}>Watering schedules</Text>
              <Text style={styles.sectionSubtitle}>{activeScheduleCount} active · {schedules.length} total</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" onPress={openNewSchedule} style={styles.addScheduleButton}>
              <Ionicons name="add" size={18} color="#FFFFFF" />
              <Text style={styles.addScheduleText}>Add schedule</Text>
            </TouchableOpacity>
          </View>

          {schedules.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Ionicons name="calendar-outline" size={23} color="#43845A" />
              </View>
              <Text style={styles.emptyTitle}>No watering schedules yet</Text>
              <Text style={styles.emptyDescription}>Set a time and days to create a routine for your plants.</Text>
            </View>
          ) : (
            scheduleCards.map(({ schedule, nextDate }) => {
              const plant = plants.find((item) => item.id === schedule.plantId);
              return (
                <View key={schedule.id} style={styles.scheduleCard}>
                  <View style={styles.scheduleIcon}>
                    <Ionicons name="calendar-outline" size={19} color="#287846" />
                  </View>
                  <View style={styles.scheduleDetails}>
                    <View style={styles.scheduleTopLine}>
                      <Text style={styles.schedulePlant} numberOfLines={1}>{plant?.name ?? 'Garden zone'}</Text>
                      <View style={[styles.scheduleState, schedule.enabled ? styles.scheduleStateActive : styles.scheduleStateInactive]}>
                        <Text style={[styles.scheduleStateText, !schedule.enabled && styles.inactiveText]}>
                          {schedule.enabled ? 'ACTIVE' : 'INACTIVE'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.scheduleMeta}>
                      {plant?.zone ? `${plant.zone} · ` : ''}{formatClock(schedule.time)} · {schedule.durationMinutes} min · {getDayNames(schedule.days)}
                    </Text>
                    {nextDate ? <Text style={styles.nextRun}>Next · {formatNextDate(nextDate)}</Text> : null}
                    <View style={styles.scheduleActions}>
                      <TouchableOpacity onPress={() => openEditSchedule(schedule)} style={styles.textAction}>
                        <Ionicons name="create-outline" size={15} color="#287846" />
                        <Text style={styles.textActionLabel}>Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => toggleSchedule(schedule)} style={styles.textAction}>
                        <Ionicons name={schedule.enabled ? 'pause-outline' : 'play-outline'} size={15} color="#287846" />
                        <Text style={styles.textActionLabel}>{schedule.enabled ? 'Pause' : 'Enable'}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => deleteSchedule(schedule)} style={styles.textAction}>
                        <Ionicons name="trash-outline" size={15} color="#B4534E" />
                        <Text style={styles.deleteActionLabel}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })
          )}

          <View style={styles.activityHeading}>
            <View style={styles.activityHeadingIcon}>
              <Ionicons name="time-outline" size={17} color="#247744" />
            </View>
            <View>
              <Text style={styles.sectionTitle}>Recent activity</Text>
              <Text style={styles.sectionSubtitle}>Virtual pump history</Text>
            </View>
          </View>
          <View style={styles.activityCard}>
            {activity.length === 0 ? (
              <View style={styles.noActivity}>
                <Text style={styles.noActivityText}>Pump activity will appear here when a watering run starts.</Text>
              </View>
            ) : (
              activity.slice(0, 5).map((item, index) => (
                <View key={item.id} style={[styles.activityRow, index < Math.min(activity.length, 5) - 1 && styles.activityRowBorder]}>
                  <View style={styles.activityDotWrap}>
                    <View style={styles.activityDot} />
                  </View>
                  <View style={styles.activityCopy}>
                    <Text style={styles.activityTitle}>{item.title}</Text>
                    <Text style={styles.activityDetail}>{item.detail}</Text>
                  </View>
                  <Text style={styles.activityTime}>{formatActivityTime(item.createdAt)}</Text>
                </View>
              ))
            )}
          </View>
          <Text style={styles.footerNote}>
            {FIREBASE_CONFIGURED ? 'Schedules and pump run logs sync to your configured Firebase project.' : 'Local simulation · Firebase is not configured in this environment.'}
          </Text>
        </View>
      </ScrollView>

      <Modal
        animationType="slide"
        transparent
        visible={scheduleModalVisible}
        onRequestClose={() => setScheduleModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{editingScheduleId ? 'Edit schedule' : 'New watering schedule'}</Text>
                <Text style={styles.modalSubtitle}>Build a routine that works for your garden</Text>
              </View>
              <TouchableOpacity
                accessibilityLabel="Close schedule form"
                onPress={() => setScheduleModalVisible(false)}
                style={styles.modalClose}
              >
                <Ionicons name="close" size={20} color="#52635A" />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.formLabel}>PLANT OR ZONE</Text>
              <PlantChoices
                plants={plants}
                selectedId={form.plantId}
                onSelect={(plantId) => setForm((current) => ({ ...current, plantId }))}
              />

              <View style={styles.formRow}>
                <View style={styles.formColumn}>
                  <Text style={styles.formLabel}>START TIME</Text>
                  <View style={styles.inputWrap}>
                    <Ionicons name="time-outline" size={17} color="#43845A" />
                    <TextInput
                      accessibilityLabel="Schedule start time"
                      value={form.time}
                      onChangeText={(time) => setForm((current) => ({ ...current, time }))}
                      placeholder="07:30"
                      maxLength={5}
                      keyboardType="numbers-and-punctuation"
                      style={styles.textInput}
                    />
                  </View>
                </View>
                <View style={styles.formColumn}>
                  <Text style={styles.formLabel}>DURATION</Text>
                  <View style={styles.inputWrap}>
                    <TextInput
                      accessibilityLabel="Watering duration in minutes"
                      value={form.duration}
                      onChangeText={(duration) => setForm((current) => ({ ...current, duration }))}
                      placeholder="5"
                      keyboardType="number-pad"
                      maxLength={3}
                      style={styles.textInput}
                    />
                    <Text style={styles.inputUnit}>min</Text>
                  </View>
                </View>
              </View>

              <Text style={styles.formLabel}>WATERING DAYS</Text>
              <View style={styles.dayChoices}>
                {WEEKDAYS.map((day) => {
                  const selected = form.days.includes(day.value);
                  return (
                    <TouchableOpacity
                      key={day.label}
                      accessibilityRole="button"
                      accessibilityLabel={day.label}
                      accessibilityState={{ selected }}
                      onPress={() =>
                        setForm((current) => ({
                          ...current,
                          days: selected
                            ? current.days.filter((value) => value !== day.value)
                            : [...current.days, day.value],
                        }))
                      }
                      style={[styles.dayChoice, selected && styles.dayChoiceSelected]}
                    >
                      <Text style={[styles.dayChoiceText, selected && styles.dayChoiceTextSelected]}>{day.short}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {formError ? (
                <View style={styles.formError}>
                  <Ionicons name="alert-circle-outline" size={17} color="#B54740" />
                  <Text style={styles.formErrorText}>{formError}</Text>
                </View>
              ) : null}
              <TouchableOpacity onPress={saveSchedule} style={styles.saveButton}>
                <Text style={styles.saveButtonText}>{editingScheduleId ? 'Save changes' : 'Create schedule'}</Text>
                <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F3F7F4' },
  scrollContent: { flexGrow: 1, paddingBottom: 28 },
  page: { width: '100%', alignSelf: 'stretch', paddingHorizontal: 20 },
  hero: {
    marginHorizontal: -20,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 86,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
  },
  heroCircle: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.07)' },
  heroCircleLarge: { width: 180, height: 180, top: -50, right: -50 },
  heroCircleSmall: { width: 110, height: 110, top: 76, left: -42 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, zIndex: 1 },
  backButton: { width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  heroBrand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandLabel: { color: '#B8E8C8', fontSize: 10, fontWeight: '800', letterSpacing: 1.15 },
  heroSpacer: { width: 36 },
  heroTitle: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', letterSpacing: -0.5, zIndex: 1 },
  heroSubtitle: { color: '#DDECDF', fontSize: 13, marginTop: 5, zIndex: 1 },
  virtualTag: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, marginTop: 12, paddingVertical: 6, paddingHorizontal: 9, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 8, zIndex: 1 },
  virtualTagText: { color: '#C9F5D7', fontSize: 9, fontWeight: '800', letterSpacing: 0.55 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E8F5EC', borderColor: '#C8E6D0', borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, marginTop: 12, marginBottom: 12, zIndex: 2 },
  noticeText: { flex: 1, color: '#235C37', fontSize: 12, fontWeight: '600', lineHeight: 17 },
  statusCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#205C38', borderRadius: 20, padding: 16, marginTop: -64, marginBottom: 14, zIndex: 2, shadowColor: '#0F3D22', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  statusCardAfterNotice: { marginTop: 0 },
  statusIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center' },
  statusInfo: { flex: 1 },
  eyebrowLight: { color: '#B7E5C5', fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  statusTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', marginTop: 3 },
  statusDescription: { color: '#D2E8D8', fontSize: 11, marginTop: 3 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4EBE6', borderRadius: 22, padding: 20, marginBottom: 14, shadowColor: '#183B27', shadowOpacity: 0.055, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  cardHeadingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15, gap: 10 },
  headingIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EAF5ED', alignItems: 'center', justifyContent: 'center' },
  waterIcon: { backgroundColor: '#E8F5F7' },
  headingCopy: { flex: 1 },
  cardTitle: { color: '#1C2C22', fontSize: 16, fontWeight: '800' },
  cardSubtitle: { color: '#7A8980', fontSize: 11, marginTop: 3 },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#EDF8F0', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 20 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#2F9E5B' },
  liveText: { color: '#257344', fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  plantChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  plantChoice: { minWidth: 97, flexGrow: 1, backgroundColor: '#F7F9F7', borderWidth: 1, borderColor: '#E4EBE6', borderRadius: 11, paddingHorizontal: 10, paddingVertical: 9 },
  plantChoiceSelected: { backgroundColor: '#EAF5ED', borderColor: '#74B687' },
  plantChoiceName: { color: '#435248', fontSize: 11, fontWeight: '700' },
  plantChoiceZone: { color: '#89958D', fontSize: 10, marginTop: 2 },
  plantChoiceNameSelected: { color: '#24683D' },
  moistureReadout: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 19, marginBottom: 10 },
  metricLabel: { color: '#849189', fontSize: 9, fontWeight: '800', letterSpacing: 0.75 },
  moistureValue: { color: '#1D3928', fontSize: 34, fontWeight: '800', marginTop: 2 },
  percent: { fontSize: 20, color: '#63816C' },
  moistureBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 6 },
  badgeHealthy: { backgroundColor: '#EAF6ED' },
  badgeDry: { backgroundColor: '#FFF3DF' },
  moistureBadgeText: { color: '#237542', fontSize: 9, fontWeight: '800', letterSpacing: 0.3 },
  dryText: { color: '#B45309' },
  progressTrack: { height: 8, borderRadius: 8, backgroundColor: '#E8EEE9', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 8 },
  thresholdPanel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 12, backgroundColor: '#F6F9F6', borderRadius: 12, marginTop: 16 },
  thresholdCopy: { flex: 1 },
  thresholdTitle: { color: '#35473B', fontSize: 12, fontWeight: '800' },
  thresholdHint: { color: '#829087', fontSize: 10, lineHeight: 14, marginTop: 3 },
  thresholdControls: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  stepButton: { width: 30, height: 30, borderRadius: 9, borderWidth: 1, borderColor: '#D5E4D9', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  thresholdValue: { minWidth: 36, textAlign: 'center', color: '#23663B', fontSize: 16, fontWeight: '800' },
  pumpStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 20, backgroundColor: '#F1F4F2' },
  pumpStatusOn: { backgroundColor: '#E7F5EB' },
  pumpStatusOff: { backgroundColor: '#F1F4F2' },
  pumpDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#9AA69D' },
  pumpDotOn: { backgroundColor: '#2F9E5B' },
  pumpStatusText: { color: '#77837B', fontSize: 10, fontWeight: '800' },
  pumpStatusTextOn: { color: '#237542' },
  pumpPowerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 11, paddingHorizontal: 12, backgroundColor: '#F7F9F7', borderRadius: 12, marginBottom: 13 },
  powerCopy: { flex: 1 },
  powerTitle: { color: '#34463A', fontSize: 12, fontWeight: '800' },
  powerHint: { color: '#849189', fontSize: 10, marginTop: 3 },
  metricGrid: { flexDirection: 'row', gap: 9, marginBottom: 16 },
  metricBox: { flex: 1, borderWidth: 1, borderColor: '#E8EEE9', borderRadius: 11, padding: 11, backgroundColor: '#FCFDFC' },
  metricValue: { color: '#1F3E2A', fontSize: 19, fontWeight: '800', marginTop: 5 },
  metricUnit: { color: '#728077', fontSize: 11, fontWeight: '600' },
  tankHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  tankLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tankLabel: { color: '#435248', fontSize: 12, fontWeight: '700' },
  tankPercent: { color: '#267B89', fontSize: 13, fontWeight: '800' },
  tankActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 7 },
  tankHint: { flex: 1, color: '#89958D', fontSize: 10 },
  refillButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 6 },
  refillText: { color: '#247744', fontSize: 10, fontWeight: '700' },
  disabledText: { color: '#AAB5AE' },
  pumpActions: { flexDirection: 'row', gap: 9, marginTop: 15 },
  startButton: { flex: 1, minHeight: 43, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, backgroundColor: '#278248', borderRadius: 11 },
  startButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  buttonDisabled: { backgroundColor: '#A8C6B0' },
  stopButton: { flex: 1, minHeight: 43, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, backgroundColor: '#FFF1EF', borderWidth: 1, borderColor: '#F2D8D5', borderRadius: 11 },
  stopButtonDisabled: { backgroundColor: '#F7F8F7', borderColor: '#E8ECE9' },
  stopButtonText: { color: '#A43B37', fontSize: 12, fontWeight: '800' },
  virtualDisclaimer: { color: '#9AA59E', fontSize: 9, lineHeight: 13, textAlign: 'center', marginTop: 11 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 11, gap: 8 },
  sectionTitle: { color: '#1C2C22', fontSize: 17, fontWeight: '800' },
  sectionSubtitle: { color: '#86928A', fontSize: 11, marginTop: 3 },
  addScheduleButton: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#278248', paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10 },
  addScheduleText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  emptyCard: { alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4EBE6', borderRadius: 16, paddingHorizontal: 20, paddingVertical: 24, marginBottom: 17 },
  emptyIcon: { width: 46, height: 46, backgroundColor: '#EAF5ED', borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { color: '#33473A', fontSize: 14, fontWeight: '800' },
  emptyDescription: { color: '#829087', fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 5, maxWidth: 260 },
  scheduleCard: { flexDirection: 'row', gap: 11, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4EBE6', borderRadius: 15, padding: 13, marginBottom: 9 },
  scheduleIcon: { width: 37, height: 37, borderRadius: 12, backgroundColor: '#EAF5ED', alignItems: 'center', justifyContent: 'center' },
  scheduleDetails: { flex: 1 },
  scheduleTopLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  schedulePlant: { flex: 1, color: '#26392D', fontSize: 13, fontWeight: '800' },
  scheduleState: { borderRadius: 20, paddingHorizontal: 7, paddingVertical: 4 },
  scheduleStateActive: { backgroundColor: '#E8F5EC' },
  scheduleStateInactive: { backgroundColor: '#F0F2F1' },
  scheduleStateText: { color: '#287744', fontSize: 8, fontWeight: '800', letterSpacing: 0.3 },
  inactiveText: { color: '#78837C' },
  scheduleMeta: { color: '#748178', fontSize: 11, marginTop: 5 },
  nextRun: { color: '#408253', fontSize: 10, fontWeight: '700', marginTop: 4 },
  scheduleActions: { flexDirection: 'row', gap: 17, marginTop: 10 },
  textAction: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  textActionLabel: { color: '#287846', fontSize: 10, fontWeight: '700' },
  deleteActionLabel: { color: '#B4534E', fontSize: 10, fontWeight: '700' },
  activityHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10, marginBottom: 10 },
  activityHeadingIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#EAF5ED', alignItems: 'center', justifyContent: 'center' },
  activityCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4EBE6', borderRadius: 15, paddingHorizontal: 13, marginBottom: 12 },
  noActivity: { paddingVertical: 17 },
  noActivityText: { color: '#89958D', fontSize: 11, lineHeight: 16, textAlign: 'center' },
  activityRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 9 },
  activityRowBorder: { borderBottomWidth: 1, borderBottomColor: '#EDF1EE' },
  activityDotWrap: { width: 9, alignItems: 'center' },
  activityDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#46A267' },
  activityCopy: { flex: 1 },
  activityTitle: { color: '#35473B', fontSize: 11, fontWeight: '800' },
  activityDetail: { color: '#849189', fontSize: 10, marginTop: 3 },
  activityTime: { color: '#9AA59E', fontSize: 9 },
  footerNote: { color: '#95A098', fontSize: 9, textAlign: 'center', marginBottom: 8 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12, 31, 19, 0.45)' },
  modalCard: { maxHeight: '90%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 23, borderTopRightRadius: 23, paddingHorizontal: 18, paddingTop: 20, paddingBottom: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 19 },
  modalTitle: { color: '#1D3325', fontSize: 19, fontWeight: '800' },
  modalSubtitle: { color: '#7E8C83', fontSize: 11, marginTop: 4 },
  modalClose: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#F1F5F2', alignItems: 'center', justifyContent: 'center' },
  formLabel: { color: '#718077', fontSize: 9, fontWeight: '800', letterSpacing: 0.75, marginBottom: 8, marginTop: 11 },
  formRow: { flexDirection: 'row', gap: 10, marginTop: 3 },
  formColumn: { flex: 1 },
  inputWrap: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: '#DDE7E0', borderRadius: 10, paddingHorizontal: 10, backgroundColor: '#FBFCFB' },
  textInput: { flex: 1, color: '#26392D', fontSize: 13, paddingVertical: 8 },
  inputUnit: { color: '#849189', fontSize: 11 },
  dayChoices: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  dayChoice: { width: 37, height: 37, borderRadius: 12, backgroundColor: '#F4F7F4', borderWidth: 1, borderColor: '#E4EBE6', alignItems: 'center', justifyContent: 'center' },
  dayChoiceSelected: { backgroundColor: '#278248', borderColor: '#278248' },
  dayChoiceText: { color: '#66756B', fontSize: 12, fontWeight: '800' },
  dayChoiceTextSelected: { color: '#FFFFFF' },
  formError: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, backgroundColor: '#FFF1EF', borderRadius: 9, padding: 9 },
  formErrorText: { flex: 1, color: '#A43B37', fontSize: 11, lineHeight: 15 },
  saveButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, backgroundColor: '#278248', borderRadius: 12, marginTop: 18 },
  saveButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
