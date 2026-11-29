// SproutFlow Home: the selected plant at a glance, one-tap watering and a link to every module.
// Layout and colours follow the team's Home mockup.

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { loadAnalyticsDataset } from '../analytics/analyticsData';
import { aggregateDaily } from '../analytics/analyticsMath';
import { AnalyticsColors as A, cardShadow, DEFAULT_MOISTURE_RANGE } from '../analytics/config';
import type { AnalyticsDataset } from '../analytics/types';
import { firstName, useAuth, useUid } from '../auth/AuthProvider';
import HomeTabBar, { TAB_BAR_HEIGHT } from '../components/home/HomeTabBar';
import MoreSheet from '../components/home/MoreSheet';
import RingGauge from '../components/home/RingGauge';
import Sparkline from '../components/home/Sparkline';
import {
  DEFAULT_SETTINGS,
  updateSettings,
  usePlants,
  useSensorStates,
  useUserProfile,
  waterPlant,
  type GardenPlant,
  type SensorState,
  type Telemetry,
} from '../data/garden';
import { fetchWeather, useUnreadAlerts, type HomeWeather, type IconName } from '../home/homeData';

const C = {
  bg: '#F2F6F3',
  brand: '#1F5C3A',
  brandLight: '#3A9A5C',
  ring: '#3A9A5C',
  track: '#E1E9E3',
  blue: '#4A9BE0',
  blueTrack: '#DCEBFA',
  sun: '#F5B82E',
  night: '#8A9BAE',
};

/** Auto-watering starts below this soil moisture (same rule as the demo history and Module 5). */
const DRY_BELOW = DEFAULT_MOISTURE_RANGE.min;
/** One pump run fills the soil back to this level and uses this much of the tank. */
const REFILL_TO = 85;
const TANK_PER_RUN = 10;
const LITERS_PER_RUN = 0.8;
const RUN_MS = 3000;
const PLANT_EMOJI = ['🪴', '🌿', '🌱', '🌵', '🍀', '🌼'];

/** A Firestore plant with its live sensor state and 7-day daily moisture (oldest first). */
type HomePlant = GardenPlant & { state: SensorState | null; trend: (number | null)[] };
type Run = {
  plantId: string;
  plantName: string;
  phase: 'watering' | 'done';
  trigger: 'auto' | 'manual';
  /** Telemetry when the run started. */
  telemetry: Telemetry;
};
type Banner = {
  tone: 'critical' | 'warning' | 'ok';
  heading: string;
  body: string;
  action: string;
  onPress: () => void;
};

const pct = (v: number | null | undefined) => (v === null || v === undefined ? '--' : `${Math.round(v)}%`);
const count = (n: number) => (n > 99 ? '99+' : `${n}`);

function sunlight(
  lux: number | undefined,
  hour: number,
  weather: HomeWeather | null,
): { level: string; icon: IconName; color: string; detail: string } {
  if (lux === undefined) {
    if (!weather) return { level: '--', icon: 'sunny-outline', color: C.sun, detail: '' };
    if (!weather.isDay) return { level: 'Low', icon: 'moon', color: C.night, detail: 'Night' };
    return weather.clear
      ? { level: 'High', icon: 'sunny', color: C.sun, detail: weather.text }
      : { level: 'Medium', icon: 'partly-sunny', color: C.sun, detail: weather.text };
  }
  const detail = `${Math.round(lux).toLocaleString()} lux`;
  if (lux >= 1000) return { level: 'High', icon: 'sunny', color: C.sun, detail };
  if (lux >= 200) return { level: 'Medium', icon: 'partly-sunny', color: C.sun, detail };
  const night = hour < 6 || hour >= 19;
  return { level: 'Low', icon: night ? 'moon' : 'cloud', color: C.night, detail };
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const alerts = useUnreadAlerts();

  const uid = useUid();
  const { user } = useAuth();
  const profile = useUserProfile();
  // Plants and their live sensor state come from Firestore (users/{uid}/plants, mock_sensor_state).
  const { plants: gardenPlants, loading: plantsLoading } = usePlants();
  const states = useSensorStates(gardenPlants.map((p) => p.id));

  const [history, setHistory] = useState<AnalyticsDataset | null>(null);
  const [weather, setWeather] = useState<HomeWeather | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const autoTried = useRef(new Set<string>());
  // Saved in Firestore (users/{uid}.settings.autoWatering).
  const autoWater = profile?.settings.autoWatering ?? DEFAULT_SETTINGS.autoWatering;
  const setAutoWater = (value: boolean) => {
    updateSettings(uid, { autoWatering: value }).catch((e) =>
      Alert.alert('Could not save the setting', e instanceof Error ? e.message : String(e)),
    );
  };

  // Reading history (7-day trend) and weather load independently, so a slow one never holds back the other.
  const load = useCallback(async () => {
    await Promise.all([
      loadAnalyticsDataset(new Date(), uid).then(setHistory),
      fetchWeather()
        .then(setWeather)
        .catch((e) => console.warn('[Home] Weather unavailable:', e instanceof Error ? e.message : e)),
    ]);
  }, [uid]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const plants = useMemo<HomePlant[]>(() => {
    const readings = history?.readings ?? [];
    const now = history?.loadedAt ?? new Date();
    return gardenPlants.map((p) => ({
      ...p,
      state: states[p.id] ?? null,
      trend: aggregateDaily(readings.filter((r) => r.plantId === p.id), 7, now).map((d) => d.moisture),
    }));
  }, [gardenPlants, states, history]);
  const plant = plants.find((p) => p.id === selectedId) ?? plants[0] ?? null;

  const view = (p: HomePlant) => ({
    moisture: p.state?.telemetry.soilMoisturePercent ?? null,
    tank: p.state?.telemetry.waterTankLevelPercent ?? null,
  });

  const water = (p: HomePlant, trigger: 'auto' | 'manual') => {
    if (run?.phase === 'watering') return;
    const t = p.state?.telemetry;
    if (!t) {
      if (trigger === 'manual') {
        Alert.alert('No sensor data yet', `${p.name} has no reading yet. Open Telemetry to start its virtual sensor.`, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Telemetry', onPress: () => router.push('/simulator_call') },
        ]);
      }
      return;
    }
    const tank = t.waterTankLevelPercent;
    if (tank < TANK_PER_RUN) {
      if (trigger === 'manual') {
        Alert.alert('Water tank is low', `Only ${Math.round(tank)}% left. Refill the tank before watering.`, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Auto Watering', onPress: () => router.push('/auto-watering') },
        ]);
      }
      return;
    }
    setRun({ plantId: p.id, plantName: p.name, phase: 'watering', trigger, telemetry: t });
  };

  // The pump run is driven by `run`, so its timer is re-created if the effect re-runs.
  useEffect(() => {
    if (!run) return;
    if (run.phase === 'done') {
      const t = setTimeout(() => setRun(null), 1800);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      // Saved to Firestore: live sensor state, reading history and watering_logs (Analytics, Water Usage).
      waterPlant(uid, { id: run.plantId, name: run.plantName }, run.telemetry, {
        trigger: run.trigger,
        targetMoisture: REFILL_TO,
        liters: LITERS_PER_RUN,
        tankUse: TANK_PER_RUN,
      })
        .then(() => setRun({ ...run, phase: 'done' }))
        .catch((e) => {
          setRun(null);
          Alert.alert('Watering not saved', e instanceof Error ? e.message : String(e));
        });
    }, RUN_MS);
    return () => clearTimeout(t);
  }, [run, uid]);

  // Auto-watering: water each plant once when it drops below the threshold (one pump run at a time).
  // Home stays mounted under the other screens, so this keeps running while the app is open.
  useEffect(() => {
    if (!autoWater || run) return;
    for (const p of plants) {
      const m = view(p).moisture;
      if (m === null) continue;
      if (m >= DRY_BELOW) {
        autoTried.current.delete(p.id);
        continue;
      }
      if (autoTried.current.has(p.id)) continue;
      autoTried.current.add(p.id);
      water(p, 'auto');
      return;
    }
  });

  const current = plant ? view(plant) : null;
  const t = plant?.state?.telemetry ?? null;
  const dryPlants = plants.filter((p) => {
    const m = view(p).moisture;
    return m !== null && m < DRY_BELOW;
  });
  const badge = alerts.length + dryPlants.length;
  const hasSensor = plant?.state != null;
  const humidity = t?.humidityPercent ?? weather?.humidity ?? null;
  const sun = sunlight(
    t?.lightLux,
    plant?.state?.updatedAt ? new Date(plant.state.updatedAt).getHours() : new Date().getHours(),
    weather,
  );
  const greetingName = profile?.name?.trim().split(/\s+/)[0] || firstName(user);
  const trend = plant?.trend ?? [];
  const trendNums = trend.filter((x): x is number => x !== null);
  const trendAvg = trendNums.length > 0 ? Math.round(trendNums.reduce((a, b) => a + b, 0) / trendNums.length) : null;
  const myPhase = run && plant && run.plantId === plant.id ? run.phase : null;
  const pumpBusy = run?.phase === 'watering' && myPhase === null;
  const isDry = current?.moisture != null && current.moisture < DRY_BELOW;

  let banner: Banner;
  if (alerts.length > 0) {
    const critical = alerts.filter((a) => a.severity === 'critical').length;
    const n = critical || alerts.length;
    const first = alerts[0];
    banner = {
      tone: critical > 0 ? 'critical' : 'warning',
      heading: `${count(n)} ${critical > 0 ? 'Critical ' : ''}Alert${n > 1 ? 's' : ''}:`,
      body: first.subtitle ? `${first.title} · ${first.subtitle}` : first.title,
      action: 'Resolve',
      onPress: () => router.push('/weather-alerts'),
    };
  } else if (dryPlants.length > 0) {
    const p = dryPlants[0];
    banner = {
      tone: 'critical',
      heading: `${dryPlants.length} Critical Alert${dryPlants.length > 1 ? 's' : ''}:`,
      body: `Low moisture in ${p.name} (${pct(view(p).moisture)})`,
      action: 'Resolve',
      onPress: () => {
        setSelectedId(p.id);
        water(p, 'manual');
      },
    };
  } else if (current?.tank !== null && current?.tank !== undefined && current.tank < 20) {
    banner = {
      tone: 'warning',
      heading: 'Water tank low',
      body: `${pct(current.tank)} left. Refill it soon.`,
      action: 'Refill',
      onPress: () => router.push('/auto-watering'),
    };
  } else {
    banner = {
      tone: 'ok',
      heading: 'All good',
      body: plantsLoading ? 'Checking your plants…' : 'No alerts right now',
      action: 'Alerts',
      onPress: () => router.push('/weather-alerts'),
    };
  }
  const toneColor = banner.tone === 'ok' ? A.success : banner.tone === 'warning' ? A.amber : A.danger;

  const waterLabel =
    myPhase === 'watering'
      ? 'Watering…'
      : myPhase === 'done'
        ? 'Watered!'
        : pumpBusy
          ? 'Pump busy…'
          : 'Tap to Water Now (Idle)';

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <LinearGradient
        colors={['#D7EFDF', '#E8F4EC', C.bg]}
        locations={[0, 0.55, 1]}
        style={[styles.topGlow, { height: 300 + insets.top }]}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: TAB_BAR_HEIGHT + insets.bottom + 28,
          paddingHorizontal: 16,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[A.primary]}
            tintColor={A.primary}
            progressViewOffset={insets.top}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Ionicons name="leaf" size={30} color={C.brandLight} />
            <Text style={styles.brand}>
              Sprout<Text style={{ color: C.brandLight }}>Flow</Text>
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/weather-alerts')}
            hitSlop={8}
            style={styles.bell}
            accessibilityRole="button"
            accessibilityLabel={`Alerts, ${badge} unread`}
          >
            <Ionicons name="notifications-outline" size={25} color={A.text} />
            {badge > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
              </View>
            )}
          </Pressable>
          <View style={styles.greeting}>
            <Text style={styles.hello} numberOfLines={1}>
              {greetingName ? `Ayubowan, ${greetingName}! 👋` : 'Ayubowan! 👋'}
            </Text>
            <Text style={styles.place} numberOfLines={1}>
              {weather?.place ?? 'Colombo, Sri Lanka'}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/profile')}
            accessibilityRole="button"
            accessibilityLabel="Profile and settings"
          >
            <LinearGradient colors={['#3A9A5C', '#1F5C3A']} style={styles.avatar}>
              <Ionicons name="person" size={20} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
        </View>

        {/* Plant chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipScroll}
          contentContainerStyle={styles.chips}
        >
          {plantsLoading && <ActivityIndicator color={A.primary} style={{ marginVertical: 10 }} />}
          {!plantsLoading && plants.length === 0 && (
            <Pressable onPress={() => router.push('/garden-dashboard')} style={styles.chip} accessibilityRole="button">
              <Text style={styles.chipText}>+ Add your first plant</Text>
            </Pressable>
          )}
          {plants.map((p) => {
            const on = p.id === plant?.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => setSelectedId(p.id)}
                style={[styles.chip, on && styles.chipOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{p.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Weather + most important alert */}
        <View style={[styles.card, styles.statusCard]}>
          <Pressable
            onPress={() => router.push('/weather-alerts')}
            style={styles.weatherCol}
            accessibilityRole="button"
            accessibilityLabel="Open weather"
          >
            <View style={styles.row}>
              <Ionicons name={weather?.icon ?? 'partly-sunny-outline'} size={30} color={weather?.iconColor ?? C.sun} />
              <Text style={styles.temp}>{weather ? `${weather.temp}°C` : '--°C'}</Text>
            </View>
            <Text style={styles.weatherText} numberOfLines={1}>
              {weather ? `${weather.text}, ${weather.city}` : 'Loading weather…'}
            </Text>
          </Pressable>
          <View style={styles.vDivider} />
          <View style={styles.alertCol}>
            <View style={styles.row}>
              <Ionicons name={banner.tone === 'ok' ? 'checkmark-circle' : 'warning'} size={17} color={toneColor} />
              <Text style={styles.alertHeading} numberOfLines={1} adjustsFontSizeToFit>
                {banner.heading}
              </Text>
            </View>
            <Text style={styles.alertBody} numberOfLines={2}>
              {banner.body}
            </Text>
          </View>
          <Pressable
            onPress={banner.onPress}
            style={({ pressed }) => [styles.resolveBtn, banner.tone === 'ok' && styles.resolveBtnOk, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={[styles.resolveText, banner.tone === 'ok' && { color: A.primary }]}>{banner.action}</Text>
          </Pressable>
        </View>

        {/* Live telemetry */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Live Telemetry</Text>
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: plantsLoading ? A.faint : hasSensor ? A.success : A.amber }]} />
            <Text style={styles.sectionMeta}>{plantsLoading ? 'Connecting…' : hasSensor ? 'Connected' : 'No sensor data'}</Text>
          </View>
        </View>
        <View style={styles.grid}>
          <Tile label="Soil Moisture" value={pct(current?.moisture)} valueColor={isDry ? A.danger : undefined}>
            <RingGauge value={current?.moisture ?? null} color={isDry ? A.danger : C.ring} track={C.track}>
              <Text style={styles.ringText}>{pct(current?.moisture)}</Text>
            </RingGauge>
          </Tile>
          <Tile label="Humidity" value={pct(humidity)}>
            <RingGauge value={humidity} color={C.ring} track={C.track}>
              <Text style={styles.ringText}>{pct(humidity)}</Text>
            </RingGauge>
          </Tile>
        </View>
        <View style={styles.grid}>
          <Tile label="Sunlight" value={sun.level} detail={sun.detail}>
            <Ionicons name={sun.icon} size={44} color={sun.color} />
          </Tile>
          <Tile label="Water Tank" value={pct(current?.tank)} valueColor={current?.tank != null && current.tank < 20 ? A.amber : undefined}>
            <RingGauge value={current?.tank ?? null} color={C.blue} track={C.blueTrack}>
              <Ionicons name="water" size={22} color={C.blue} />
            </RingGauge>
          </Tile>
        </View>

        {/* Automation & irrigation */}
        <LinearGradient
          colors={['#173F28', '#1F5536', '#2A6643']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.autoCard, cardShadow]}
        >
          <Ionicons name="leaf" size={150} color="rgba(255,255,255,0.05)" style={styles.autoLeaf} />
          <View style={styles.rowBetween}>
            <Text style={styles.autoTitle}>Automation & Irrigation</Text>
            <Pressable
              onPress={() => router.push('/auto-watering')}
              hitSlop={10}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel="Manage auto watering"
            >
              <Text style={styles.autoLink}>Manage</Text>
              <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.8)" />
            </Pressable>
          </View>
          <View style={styles.autoRow}>
            <View style={styles.autoBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.autoLabel} numberOfLines={1}>
                  Auto-Watering
                </Text>
                <Switch
                  value={autoWater}
                  onValueChange={setAutoWater}
                  trackColor={{ false: 'rgba(255,255,255,0.25)', true: '#3FB86B' }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel="Auto-watering"
                />
              </View>
              <Text style={styles.autoHint}>
                {autoWater ? `Water when moisture < ${DRY_BELOW}%` : 'Off · water manually'}
              </Text>
            </View>
            <View style={styles.waterCol}>
              <Pressable
                onPress={() => plant && water(plant, 'manual')}
                disabled={!plant || run?.phase === 'watering'}
                style={({ pressed }) => [styles.waterBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={plant ? `Water ${plant.name} now` : 'Water now'}
              >
                <View style={styles.dropCircle}>
                  {myPhase === 'watering' ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Ionicons name={myPhase === 'done' ? 'checkmark' : 'water'} size={20} color="#FFFFFF" />
                  )}
                </View>
                <Text style={styles.waterText} numberOfLines={2}>
                  {waterLabel}
                </Text>
              </Pressable>
              <Text style={styles.waterHint}>Manual Override</Text>
            </View>
          </View>
        </LinearGradient>

        {/* My Garden + AI Symptom Checker */}
        <View style={styles.grid}>
          <Pressable
            onPress={() => router.push('/garden-dashboard')}
            style={({ pressed }) => [styles.card, styles.half, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Open My Garden"
          >
            <Text style={styles.cardTitle}>My Garden</Text>
            <View style={styles.twins}>
              {plants.slice(0, 3).map((p, i) => (
                <Text key={p.id} style={styles.twinEmoji}>
                  {PLANT_EMOJI[i % PLANT_EMOJI.length]}
                </Text>
              ))}
            </View>
            <Text style={styles.twinCount}>
              {plants.length} Active Plant Twin{plants.length === 1 ? '' : 's'}
            </Text>
            <View style={styles.twins}>
              {plants.slice(0, 3).map((p) => {
                const m = view(p).moisture;
                const ok = m === null || m >= DRY_BELOW;
                return (
                  <View key={p.id} style={styles.twinValue}>
                    <Ionicons name={ok ? 'checkmark-circle' : 'close-circle'} size={13} color={ok ? A.success : A.danger} />
                    <Text style={[styles.twinValueText, { color: ok ? A.success : A.danger }]}>{pct(m)}</Text>
                  </View>
                );
              })}
            </View>
          </Pressable>

          <View style={[styles.card, styles.half]}>
            <Text style={styles.cardTitle} numberOfLines={1} adjustsFontSizeToFit>
              AI Symptom Checker
            </Text>
            <Pressable
              onPress={() => router.push('/symptom-checker')}
              style={({ pressed }) => [styles.checkBox, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Check plant illness"
            >
              <Text style={styles.checkText}>Check Plant Illness</Text>
              <Pressable
                onPress={() => router.push('/plant-camera')}
                hitSlop={6}
                style={({ pressed }) => pressed && styles.pressed}
                accessibilityRole="button"
                accessibilityLabel="Take a photo of your plant"
              >
                <LinearGradient colors={['#2E7A50', '#1B4A2F']} style={styles.cameraBtn}>
                  <Ionicons name="camera-outline" size={22} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>
            </Pressable>
          </View>
        </View>

        {/* Moisture insights */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Moisture & Growth Insights</Text>
          <Pressable onPress={() => router.push('/analytics')} hitSlop={10} style={styles.row} accessibilityRole="button">
            <Text style={styles.sectionMeta}>30-day history</Text>
            <Ionicons name="chevron-forward" size={14} color={A.muted} />
          </Pressable>
        </View>
        <Pressable
          onPress={() => router.push('/analytics')}
          style={({ pressed }) => [styles.card, styles.insight, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Open analytics"
        >
          <View style={styles.insightLeft}>
            <Text style={styles.insightTitle}>7-Day Moisture Trend</Text>
            <Text style={styles.insightValue}>
              {trendAvg !== null ? `${trendAvg}%` : '--'}
              <Text style={styles.insightUnit}> avg</Text>
            </Text>
            <Text style={styles.insightSub} numberOfLines={1}>
              {plant?.name ?? ''}
            </Text>
          </View>
          <View style={styles.insightChart}>
            <Sparkline values={trend} color={C.ring} height={62} />
          </View>
        </Pressable>
      </ScrollView>

      {/* Keeps the status bar icons readable while content scrolls under them (edge-to-edge). */}
      <View pointerEvents="none" style={[styles.statusShade, { height: insets.top }]} />

      <HomeTabBar bottomInset={insets.bottom} onMore={() => setMoreOpen(true)} />
      <MoreSheet visible={moreOpen} bottomInset={insets.bottom} onClose={() => setMoreOpen(false)} />
    </View>
  );
}

function Tile({
  label,
  value,
  valueColor,
  detail,
  children,
}: {
  label: string;
  value: string;
  valueColor?: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <View style={[styles.card, styles.tile]}>
      <View style={styles.tileText}>
        <Text style={styles.tileLabel} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[styles.tileValue, valueColor ? { color: valueColor } : null]} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        {detail ? (
          <Text style={styles.tileDetail} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  topGlow: { position: 'absolute', left: 0, right: 0, top: 0 },
  statusShade: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: 'rgba(219, 240, 226, 0.95)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pressed: { opacity: 0.8 },

  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  brandRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  brand: { fontSize: 25, fontWeight: '800', color: C.brand, letterSpacing: -0.3 },
  bell: { padding: 2 },
  badge: {
    position: 'absolute',
    top: -4,
    right: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: A.danger,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#E6F3EA',
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  greeting: { alignItems: 'flex-end', maxWidth: 130 },
  hello: { fontSize: 14, fontWeight: '700', color: A.text },
  place: { fontSize: 12, color: A.muted, marginTop: 1 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },

  chipScroll: { marginHorizontal: -16, marginBottom: 14 },
  chips: { paddingHorizontal: 16, gap: 10 },
  chip: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: A.primary,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  chipOn: { backgroundColor: C.brand, borderColor: C.brand },
  chipText: { fontSize: 15, fontWeight: '600', color: C.brand },
  chipTextOn: { color: '#FFFFFF' },

  card: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, ...cardShadow },
  statusCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  weatherCol: { width: 112 },
  temp: { fontSize: 25, fontWeight: '800', color: A.text },
  weatherText: { fontSize: 12.5, color: A.muted, marginTop: 3 },
  vDivider: { width: 1, alignSelf: 'stretch', backgroundColor: A.border },
  alertCol: { flex: 1 },
  alertHeading: { flexShrink: 1, fontSize: 14, fontWeight: '800', color: A.text },
  alertBody: { fontSize: 12.5, color: A.muted, marginTop: 3, lineHeight: 17 },
  resolveBtn: {
    backgroundColor: A.success,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 20,
    shadowColor: A.success,
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  resolveBtnOk: { backgroundColor: A.primaryTint, elevation: 0, shadowOpacity: 0 },
  resolveText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: A.text, flexShrink: 1 },
  sectionMeta: { fontSize: 13, color: A.muted },
  dot: { width: 8, height: 8, borderRadius: 4 },

  grid: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 92 },
  tileText: { flex: 1, paddingRight: 4 },
  tileLabel: { fontSize: 14, color: A.text, fontWeight: '500' },
  tileValue: { fontSize: 28, fontWeight: '800', color: A.text, marginTop: 2 },
  tileDetail: { fontSize: 11, color: A.faint, marginTop: 1 },
  ringText: { fontSize: 13, fontWeight: '800', color: A.text },

  autoCard: { borderRadius: 20, padding: 14, marginTop: 4, marginBottom: 12, overflow: 'hidden' },
  autoLeaf: { position: 'absolute', right: -30, top: -34, transform: [{ rotate: '-25deg' }] },
  autoTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  autoLink: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '600' },
  autoRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  autoBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  autoLabel: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '600', flexShrink: 1 },
  autoHint: { color: 'rgba(255,255,255,0.78)', fontSize: 12, marginTop: 4 },
  waterCol: { flex: 1, alignItems: 'stretch' },
  waterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#5FE08F',
    backgroundColor: 'rgba(63, 184, 107, 0.32)',
    shadowColor: '#5FE08F',
    shadowOpacity: 0.6,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  dropCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waterText: { flex: 1, color: '#FFFFFF', fontSize: 14, fontWeight: '700', lineHeight: 18 },
  waterHint: { color: 'rgba(255,255,255,0.75)', fontSize: 12, textAlign: 'center', marginTop: 6 },

  half: { flex: 1 },
  cardTitle: { fontSize: 15.5, fontWeight: '700', color: A.text },
  twins: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 8 },
  twinEmoji: { fontSize: 28 },
  twinCount: { fontSize: 13.5, color: A.text, textAlign: 'center', marginTop: 6 },
  twinValue: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  twinValueText: { fontSize: 12, fontWeight: '700' },
  checkBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F1F5F2',
  },
  checkText: { flex: 1, fontSize: 14.5, color: A.text, lineHeight: 19 },
  cameraBtn: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },

  insight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  insightLeft: { width: 150 },
  insightTitle: { fontSize: 14.5, fontWeight: '600', color: A.text },
  insightValue: { fontSize: 26, fontWeight: '800', color: A.text, marginTop: 4 },
  insightUnit: { fontSize: 13, fontWeight: '600', color: A.muted },
  insightSub: { fontSize: 12, color: A.faint, marginTop: 1 },
  insightChart: { flex: 1 },
});
