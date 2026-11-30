import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Switch,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import Svg, { Circle } from 'react-native-svg';

import { auth } from '../api/firebaseConfig';
import SensorPlantPicker from '../components/telemetry/SensorPlantPicker';
import { useVirtualSensorSync } from '../data/virtualSensor';

const API_BASE_URL = 'http://localhost:3001';
const POLL_INTERVAL_MS = 2000;
const DEFAULT_LOW_ALERT_BELOW = 20;

interface SimulatorPayload {
  ownerEmail?: string;
  isEngineActive?: boolean;
  isMasterOverride?: boolean;
  overrides?: {
    soil?: boolean;
    tank?: boolean;
    temp?: boolean;
  };
  telemetry?: {
    soilMoisture?: number;
    waterTank?: number;
    temperature?: number;
    light?: number;
  };
  alerts?: {
    soilMoistureAlert?: boolean;
    waterTankAlert?: boolean;
    activeBanner?: string | null;
  };
}

interface ProgressGaugeProps {
  value: number;
  min?: number;
  max?: number;
  trackColor: string;
  progressColor: string;
  children: React.ReactNode;
}

function ProgressGauge({
  value,
  min = 0,
  max = 100,
  trackColor,
  progressColor,
  children,
}: ProgressGaugeProps) {
  const size = 88;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const span = max - min || 1;
  const ratio = Math.min(1, Math.max(0, (value - min) / span));
  const strokeDashoffset = circumference - ratio * circumference;

  return (
    <View style={styles.gaugeRingWrap}>
      <Svg width={size} height={size} style={styles.gaugeSvg}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {ratio > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={progressColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="none"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={styles.gaugeCenterContent}>{children}</View>
    </View>
  );
}

export default function MockSimulatorScreen() {
  const userEmail = auth.currentUser?.email?.trim().toLowerCase() || 'guest@sproutflow.local';

  // Master simulation & override states
  const [isEngineActive, setIsEngineActive] = useState(true);
  const [isMasterOverride, setIsMasterOverride] = useState(true);

  // Individual slider override toggles
  const [soilOverride, setSoilOverride] = useState(true);
  const [tankOverride, setTankOverride] = useState(true);
  const [tempOverride, setTempOverride] = useState(false);

  // Sensor telemetry values
  const [soilMoisture, setSoilMoisture] = useState(56);
  const [waterTank, setWaterTank] = useState(78);
  const [temperature, setTemperature] = useState(28);
  const [light, setLight] = useState(650);

  // Backend rules & alert states (< 20% alerts only)
  const [lowAlertBelow, setLowAlertBelow] = useState(DEFAULT_LOW_ALERT_BELOW);
  const [checkIntervalMinutes, setCheckIntervalMinutes] = useState(30);
  const [soilMoistureAlert, setSoilMoistureAlert] = useState(false);
  const [waterTankAlert, setWaterTankAlert] = useState(false);
  const [activeAlertBanner, setActiveAlertBanner] = useState<string | null>(null);
  const [serverConnected, setServerConnected] = useState(true);

  // Firebase virtual sensor sync (Home, Garden, Auto Watering & Analytics)
  const sensor = useVirtualSensorSync({
    engineActive: isEngineActive,
    values: {
      soilMoisturePercent: soilMoisture,
      waterTankLevelPercent: waterTank,
      temperatureCelsius: temperature,
      lightLux: light,
    },
    apply: (v) => {
      setSoilMoisture(v.soilMoisturePercent);
      setWaterTank(v.waterTankLevelPercent);
      setTemperature(v.temperatureCelsius);
      setLight(v.lightLux);
    },
    alerts: { soil: soilMoistureAlert, tank: waterTankAlert },
  });

  const applyBackendResponse = useCallback((json: any) => {
    if (json?.thresholds) {
      if (typeof json.thresholds.lowAlertBelow === 'number') {
        setLowAlertBelow(json.thresholds.lowAlertBelow);
      }
      if (typeof json.thresholds.checkIntervalMinutes === 'number') {
        setCheckIntervalMinutes(json.thresholds.checkIntervalMinutes);
      }
    }

    const payload: SimulatorPayload | undefined = json?.data;
    if (!payload) return;

    if (typeof payload.isEngineActive === 'boolean') {
      setIsEngineActive(payload.isEngineActive);
    }
    if (typeof payload.isMasterOverride === 'boolean') {
      setIsMasterOverride(payload.isMasterOverride);
    }

    if (payload.overrides) {
      if (typeof payload.overrides.soil === 'boolean') {
        setSoilOverride(payload.overrides.soil);
      }
      if (typeof payload.overrides.tank === 'boolean') {
        setTankOverride(payload.overrides.tank);
      }
      if (typeof payload.overrides.temp === 'boolean') {
        setTempOverride(payload.overrides.temp);
      }
    }

    if (payload.telemetry) {
      if (typeof payload.telemetry.soilMoisture === 'number') {
        setSoilMoisture(payload.telemetry.soilMoisture);
      }
      if (typeof payload.telemetry.waterTank === 'number') {
        setWaterTank(payload.telemetry.waterTank);
      }
      if (typeof payload.telemetry.temperature === 'number') {
        setTemperature(payload.telemetry.temperature);
      }
      if (typeof payload.telemetry.light === 'number') {
        setLight(payload.telemetry.light);
      }
    }

    if (payload.alerts) {
      if (typeof payload.alerts.soilMoistureAlert === 'boolean') {
        setSoilMoistureAlert(payload.alerts.soilMoistureAlert);
      }
      if (typeof payload.alerts.waterTankAlert === 'boolean') {
        setWaterTankAlert(payload.alerts.waterTankAlert);
      }
      setActiveAlertBanner(payload.alerts.activeBanner ?? null);
    }
  }, []);

  // Load saved simulator data for the logged-in email
  const fetchSimulatorState = useCallback(async () => {
    try {
      const encodedEmail = encodeURIComponent(userEmail);
      const response = await fetch(`${API_BASE_URL}/api/simulator/state?email=${encodedEmail}`);
      if (!response.ok) throw new Error('Failed to fetch simulator state');
      const json = await response.json();
      setServerConnected(true);
      applyBackendResponse(json);
    } catch {
      setServerConnected(false);
    }
  }, [userEmail, applyBackendResponse]);

  const postSimulatorAction = useCallback(
    async (endpoint: string, body: Record<string, unknown> = {}) => {
      try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: userEmail, ...body }),
        });
        if (!response.ok) throw new Error('Simulator action failed');
        const json = await response.json();
        setServerConnected(true);
        applyBackendResponse(json);
      } catch {
        setServerConnected(false);
      }
    },
    [userEmail, applyBackendResponse]
  );

  // Immediately load email data on login / mount and poll for 30-min updates
  useEffect(() => {
    fetchSimulatorState();
    const timer = setInterval(fetchSimulatorState, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [fetchSimulatorState]);

  const handleToggleEngine = () => {
    const next = !isEngineActive;
    setIsEngineActive(next);
    postSimulatorAction('/api/simulator/engine', { isEngineActive: next });
  };

  const handleRefillSensors = () => {
    setSoilMoisture(75);
    setWaterTank(85);
    setSoilMoistureAlert(false);
    setWaterTankAlert(false);
    setActiveAlertBanner(null);
    setIsEngineActive(true);
    postSimulatorAction('/api/simulator/refill');
  };

  const handleDisableAll = () => {
    setIsEngineActive(false);
    setIsMasterOverride(false);
    setSoilOverride(false);
    setTankOverride(false);
    setTempOverride(false);
    setSoilMoistureAlert(false);
    setWaterTankAlert(false);
    setActiveAlertBanner(null);
    postSimulatorAction('/api/simulator/disable-all');
  };

  const handleMasterOverrideToggle = (val: boolean) => {
    setIsMasterOverride(val);
    if (val) {
      setIsEngineActive(true);
      setSoilOverride(true);
      setTankOverride(true);
    } else {
      setSoilOverride(false);
      setTankOverride(false);
      setTempOverride(false);
    }
    postSimulatorAction('/api/simulator/overrides', { isMasterOverride: val });
  };

  const handleIndividualToggle = (
    key: 'soil' | 'tank' | 'temp',
    setter: React.Dispatch<React.SetStateAction<boolean>>,
    val: boolean
  ) => {
    setter(val);
    if (val) {
      setIsMasterOverride(true);
      setIsEngineActive(true);
    }
    postSimulatorAction('/api/simulator/overrides', { overrides: { [key]: val } });
  };

  const isSoilLow = soilMoisture < lowAlertBelow && soilMoistureAlert;
  const isTankLow = waterTank < lowAlertBelow && waterTankAlert;

  const canEditSoil = isMasterOverride && soilOverride;
  const canEditTank = isMasterOverride && tankOverride;
  const canEditTemp = isMasterOverride && tempOverride;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="light-content" backgroundColor="#144D29" />

      {/* TOP HEADER */}
      <View style={styles.topHeader}>
        <View style={styles.headerGlowCircle} />
        <View style={styles.brandRow}>
          <View style={styles.logoBadge}>
            <MaterialCommunityIcons name="sprout" size={22} color="#144D29" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandTitle}>SproutFlow</Text>
            <Text style={styles.headerSubtitle}>
              {serverConnected
                ? `${userEmail} • Every ${checkIntervalMinutes}m (< ${lowAlertBelow}%)`
                : 'Backend Unreachable • Check API_BASE_URL'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.refillButton}
            activeOpacity={0.85}
            onPress={handleRefillSensors}
          >
            <Ionicons name="refresh" size={14} color="#144D29" />
            <Text style={styles.refillButtonText}>REFILL</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ALERT BANNER (< 20% ONLY) */}
        {activeAlertBanner && (soilMoisture < lowAlertBelow || waterTank < lowAlertBelow) && (
          <View style={styles.alertBanner}>
            <Ionicons name="warning" size={18} color="#FFFFFF" />
            <Text style={styles.alertBannerText}>{activeAlertBanner}</Text>
            <TouchableOpacity
              onPress={() =>
                postSimulatorAction('/api/simulator/alerts', { dismissBanner: true })
              }
            >
              <Ionicons name="close" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}

        {/* ENGINE STATUS BAR */}
        <View style={styles.statusBar}>
          <TouchableOpacity
            style={styles.statusLeft}
            activeOpacity={0.75}
            onPress={handleToggleEngine}
          >
            <View
              style={[
                styles.statusDotOuter,
                {
                  backgroundColor: isEngineActive
                    ? 'rgba(34, 197, 94, 0.18)'
                    : 'rgba(148, 163, 184, 0.2)',
                },
              ]}
            >
              <View
                style={[
                  styles.statusDotInner,
                  {
                    backgroundColor: isEngineActive ? '#16A34A' : '#94A3B8',
                  },
                ]}
              />
            </View>
            <View>
              <Text style={styles.statusTitle}>
                {isEngineActive ? 'Backend Engine: Active' : 'Backend Engine: Paused'}
              </Text>
              <Text style={styles.statusSub}>
                Saved per email in DB • Checked every {checkIntervalMinutes}m (&lt; {lowAlertBelow}%)
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.disableButton}
            activeOpacity={0.85}
            onPress={handleDisableAll}
          >
            <Ionicons name="power" size={13} color="#FFFFFF" />
            <Text style={styles.disableButtonText}>DISABLE ALL</Text>
          </TouchableOpacity>
        </View>

        {/* FIREBASE: plant picker + sync status */}
        <SensorPlantPicker sensor={sensor} />

        {/* SECTION 1: TELEMETRY ENGINE */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <View style={styles.sectionTitleGroup}>
              <Ionicons name="pulse" size={17} color="#15803D" />
              <Text style={styles.cardTitle}>TELEMETRY ENGINE</Text>
            </View>
            <View
              style={[
                styles.liveBadge,
                !isEngineActive && styles.pausedBadge,
              ]}
            >
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: isEngineActive ? '#16A34A' : '#64748B' },
                ]}
              />
              <Text
                style={[
                  styles.liveBadgeText,
                  !isEngineActive && styles.pausedBadgeText,
                ]}
              >
                {isEngineActive ? 'LIVE' : 'STANDBY'}
              </Text>
            </View>
          </View>

          <View style={styles.gaugeGrid}>
            {/* 1. Soil Moisture (0-100% dynamic ring) */}
            <View style={styles.gaugeCard}>
              <Text style={styles.gaugeLabel}>SOIL MOISTURE</Text>
              <ProgressGauge
                value={soilMoisture}
                min={0}
                max={100}
                trackColor={isSoilLow ? '#FEE2E2' : '#DCFCE7'}
                progressColor={isSoilLow ? '#DC2626' : '#16A34A'}
              >
                <Text
                  style={[
                    styles.gaugeValue,
                    { color: isSoilLow ? '#DC2626' : '#14532D' },
                  ]}
                >
                  {soilMoisture}%
                </Text>
                <Ionicons
                  name="leaf"
                  size={13}
                  color={isSoilLow ? '#DC2626' : '#16A34A'}
                />
              </ProgressGauge>
              <View
                style={[
                  styles.statusPill,
                  { backgroundColor: isSoilLow ? '#FEE2E2' : '#DCFCE7' },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    { color: isSoilLow ? '#DC2626' : '#15803D' },
                  ]}
                >
                  {isSoilLow ? `LOW (<${lowAlertBelow}%)` : 'OPTIMAL'}
                </Text>
              </View>
            </View>

            {/* 2. Water Tank (0-100% dynamic ring) */}
            <View style={styles.gaugeCard}>
              <Text style={styles.gaugeLabel}>WATER TANK</Text>
              <ProgressGauge
                value={waterTank}
                min={0}
                max={100}
                trackColor={isTankLow ? '#FEE2E2' : '#E0F2FE'}
                progressColor={isTankLow ? '#DC2626' : '#0284C7'}
              >
                <Text
                  style={[
                    styles.gaugeValue,
                    { color: isTankLow ? '#DC2626' : '#0369A1' },
                  ]}
                >
                  {waterTank}%
                </Text>
                <Ionicons
                  name="water"
                  size={13}
                  color={isTankLow ? '#DC2626' : '#0284C7'}
                />
              </ProgressGauge>
              <View
                style={[
                  styles.statusPill,
                  { backgroundColor: isTankLow ? '#FEE2E2' : '#E0F2FE' },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    { color: isTankLow ? '#DC2626' : '#0369A1' },
                  ]}
                >
                  {isTankLow ? `LOW (<${lowAlertBelow}%)` : 'GOOD'}
                </Text>
              </View>
            </View>

            {/* 3. Temperature */}
            <View style={styles.gaugeCard}>
              <Text style={styles.gaugeLabel}>TEMPERATURE</Text>
              <ProgressGauge
                value={temperature}
                min={15}
                max={45}
                trackColor="#FFEDD5"
                progressColor="#EA580C"
              >
                <Text style={[styles.gaugeValue, { color: '#C2410C' }]}>
                  {temperature}°C
                </Text>
                <Ionicons name="thermometer" size={13} color="#EA580C" />
              </ProgressGauge>
              <View style={[styles.statusPill, { backgroundColor: '#FFEDD5' }]}>
                <Text style={[styles.statusPillText, { color: '#C2410C' }]}>
                  NORMAL
                </Text>
              </View>
            </View>

            {/* 4. Light Intensity */}
            <View style={styles.gaugeCard}>
              <Text style={styles.gaugeLabel}>LIGHT LEVEL</Text>
              <ProgressGauge
                value={light}
                min={0}
                max={1000}
                trackColor="#FEF9C3"
                progressColor="#CA8A04"
              >
                <Text style={[styles.gaugeValue, { color: '#A16207' }]}>
                  {light}
                </Text>
                <Text style={styles.luxUnit}>Lux</Text>
              </ProgressGauge>
              <View style={[styles.statusPill, { backgroundColor: '#FEF9C3' }]}>
                <Text style={[styles.statusPillText, { color: '#A16207' }]}>
                  BRIGHT
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* SECTION 2: DEMO GOD-MODE SLIDERS */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <View style={styles.sectionTitleGroup}>
                <Ionicons name="options" size={17} color="#15803D" />
                <Text style={styles.cardTitle}>DEMO GOD-MODE SLIDERS</Text>
              </View>
              <Text style={styles.cardSubtitle}>
                Saves slider values per email to DB (&lt; {lowAlertBelow}% triggers alert)
              </Text>
            </View>
            <Switch
              value={isMasterOverride}
              onValueChange={handleMasterOverrideToggle}
              trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
              thumbColor={isMasterOverride ? '#15803D' : '#F8FAFC'}
            />
          </View>

          {/* Slider 1: Soil Moisture */}
          <View
            style={[
              styles.sliderBox,
              !canEditSoil && styles.sliderBoxDisabled,
            ]}
          >
            <View style={styles.sliderHeader}>
              <View style={styles.sliderTitleGroup}>
                <View style={[styles.miniIconBadge, { backgroundColor: '#DCFCE7' }]}>
                  <Ionicons name="leaf" size={14} color="#15803D" />
                </View>
                <Text style={styles.sliderLabel}>Soil Moisture</Text>
                <View style={styles.sliderValueTag}>
                  <Text style={styles.sliderValueText}>{soilMoisture}%</Text>
                </View>
              </View>
              <Switch
                value={soilOverride}
                onValueChange={(val) =>
                  handleIndividualToggle('soil', setSoilOverride, val)
                }
                trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                thumbColor={soilOverride ? '#15803D' : '#F8FAFC'}
              />
            </View>
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={100}
              step={1}
              value={soilMoisture}
              disabled={!canEditSoil}
              onValueChange={setSoilMoisture}
              onSlidingComplete={(val) =>
                postSimulatorAction('/api/simulator/telemetry', { soilMoisture: val })
              }
              minimumTrackTintColor="#16A34A"
              maximumTrackTintColor="#DCE5DF"
              thumbTintColor="#14532D"
            />
          </View>

          {/* Slider 2: Water Tank */}
          <View
            style={[
              styles.sliderBox,
              !canEditTank && styles.sliderBoxDisabled,
            ]}
          >
            <View style={styles.sliderHeader}>
              <View style={styles.sliderTitleGroup}>
                <View style={[styles.miniIconBadge, { backgroundColor: '#E0F2FE' }]}>
                  <Ionicons name="water" size={14} color="#0284C7" />
                </View>
                <Text style={styles.sliderLabel}>Water Tank Level</Text>
                <View
                  style={[
                    styles.sliderValueTag,
                    { backgroundColor: '#E0F2FE' },
                  ]}
                >
                  <Text style={[styles.sliderValueText, { color: '#0369A1' }]}>
                    {waterTank}%
                  </Text>
                </View>
              </View>
              <Switch
                value={tankOverride}
                onValueChange={(val) =>
                  handleIndividualToggle('tank', setTankOverride, val)
                }
                trackColor={{ false: '#CBD5E1', true: '#7DD3FC' }}
                thumbColor={tankOverride ? '#0284C7' : '#F8FAFC'}
              />
            </View>
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={100}
              step={1}
              value={waterTank}
              disabled={!canEditTank}
              onValueChange={setWaterTank}
              onSlidingComplete={(val) =>
                postSimulatorAction('/api/simulator/telemetry', { waterTank: val })
              }
              minimumTrackTintColor="#0284C7"
              maximumTrackTintColor="#DCE5DF"
              thumbTintColor="#0369A1"
            />
          </View>

          {/* Slider 3: Ambient Temperature */}
          <View
            style={[
              styles.sliderBox,
              { marginBottom: 0 },
              !canEditTemp && styles.sliderBoxDisabled,
            ]}
          >
            <View style={styles.sliderHeader}>
              <View style={styles.sliderTitleGroup}>
                <View style={[styles.miniIconBadge, { backgroundColor: '#FFEDD5' }]}>
                  <Ionicons name="thermometer" size={14} color="#EA580C" />
                </View>
                <Text style={styles.sliderLabel}>Ambient Temp</Text>
                <View
                  style={[
                    styles.sliderValueTag,
                    { backgroundColor: '#FFEDD5' },
                  ]}
                >
                  <Text style={[styles.sliderValueText, { color: '#C2410C' }]}>
                    {temperature}°C
                  </Text>
                </View>
              </View>
              <Switch
                value={tempOverride}
                onValueChange={(val) =>
                  handleIndividualToggle('temp', setTempOverride, val)
                }
                trackColor={{ false: '#CBD5E1', true: '#FDBA74' }}
                thumbColor={tempOverride ? '#EA580C' : '#F8FAFC'}
              />
            </View>
            <Slider
              style={styles.slider}
              minimumValue={15}
              maximumValue={45}
              step={1}
              value={temperature}
              disabled={!canEditTemp}
              onValueChange={setTemperature}
              onSlidingComplete={(val) =>
                postSimulatorAction('/api/simulator/telemetry', { temperature: val })
              }
              minimumTrackTintColor="#EA580C"
              maximumTrackTintColor="#DCE5DF"
              thumbTintColor="#C2410C"
            />
          </View>
        </View>

        {/* SECTION 3: LOW THRESHOLD ALERTS (< 20% ONLY) */}
        <View style={styles.card}>
          <View style={[styles.sectionTitleGroup, { marginBottom: 12 }]}>
            <Ionicons name="notifications" size={17} color="#DC2626" />
            <Text style={styles.cardTitle}>LOW ALERTS (&lt; {lowAlertBelow}% ONLY)</Text>
          </View>

          {/* Alert 1 */}
          <View
            style={[
              styles.alertItem,
              isSoilLow && styles.alertItemActive,
            ]}
          >
            <View style={styles.alertIconBox}>
              <Ionicons name="warning" size={18} color="#DC2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>Low Soil Moisture Alert</Text>
              <Text style={styles.alertSub}>
                Triggers only below {lowAlertBelow}% (Current: {soilMoisture}%)
              </Text>
            </View>
            <Switch
              value={soilMoisture < lowAlertBelow && soilMoistureAlert}
              disabled={soilMoisture >= lowAlertBelow}
              onValueChange={(val) => {
                setSoilMoistureAlert(val);
                postSimulatorAction('/api/simulator/alerts', { soilMoistureAlert: val });
              }}
              trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
              thumbColor={isSoilLow ? '#DC2626' : '#F8FAFC'}
            />
          </View>

          {/* Alert 2 */}
          <View
            style={[
              styles.alertItem,
              { marginBottom: 0 },
              isTankLow && styles.alertItemActive,
            ]}
          >
            <View style={styles.alertIconBox}>
              <Ionicons name="water" size={18} color="#DC2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>Low Water Tank Alert</Text>
              <Text style={styles.alertSub}>
                Triggers only below {lowAlertBelow}% (Current: {waterTank}%)
              </Text>
            </View>
            <Switch
              value={waterTank < lowAlertBelow && waterTankAlert}
              disabled={waterTank >= lowAlertBelow}
              onValueChange={(val) => {
                setWaterTankAlert(val);
                postSimulatorAction('/api/simulator/alerts', { waterTankAlert: val });
              }}
              trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
              thumbColor={isTankLow ? '#DC2626' : '#F8FAFC'}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F7F4',
  },
  topHeader: {
    backgroundColor: '#144D29',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#0F3D20',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
  },
  headerGlowCircle: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(134, 239, 172, 0.1)',
    top: -45,
    right: -35,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#DCFCE7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#BBF7D0',
    marginTop: 1,
    fontWeight: '500',
  },
  refillButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  refillButtonText: {
    color: '#144D29',
    fontSize: 11,
    fontWeight: '800',
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#DC2626',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
    elevation: 4,
    shadowColor: '#DC2626',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  alertBannerText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  statusBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#DCE8E0',
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  statusDotOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusDotInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F291E',
  },
  statusSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  disableButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DC2626',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
    elevation: 2,
    shadowColor: '#DC2626',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  disableButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2ECE5',
    borderWidth: 1,
    borderRadius: 22,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOpacity: 0.045,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  cardTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F291E',
    letterSpacing: 0.5,
  },
  cardSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 16,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  pausedBadge: {
    backgroundColor: '#F1F5F9',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveBadgeText: {
    color: '#15803D',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  pausedBadgeText: {
    color: '#64748B',
  },
  gaugeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  gaugeCard: {
    width: '48.3%',
    backgroundColor: '#F8FBF9',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E6EFE9',
  },
  gaugeLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#52606D',
    marginBottom: 9,
    letterSpacing: 0.4,
  },
  gaugeRingWrap: {
    width: 88,
    height: 88,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 9,
    backgroundColor: '#FFFFFF',
    borderRadius: 44,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  gaugeSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  gaugeCenterContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  gaugeValue: {
    fontSize: 17,
    fontWeight: '800',
  },
  luxUnit: {
    fontSize: 10,
    fontWeight: '700',
    color: '#A16207',
    marginTop: -1,
  },
  statusPill: {
    paddingHorizontal: 11,
    paddingVertical: 3.5,
    borderRadius: 99,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  sliderBox: {
    backgroundColor: '#F8FBF9',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingTop: 12,
    paddingBottom: 6,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: '#E5EFE8',
  },
  sliderBoxDisabled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.68,
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  sliderTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  miniIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sliderLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  sliderValueTag: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
  },
  sliderValueText: {
    color: '#15803D',
    fontSize: 11.5,
    fontWeight: '800',
  },
  slider: {
    width: '100%',
    height: 36,
    marginTop: 2,
  },
  alertItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    gap: 11,
  },
  alertItemActive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  alertIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  alertSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
});