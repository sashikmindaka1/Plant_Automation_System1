import React, { useState } from 'react';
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

import SensorPlantPicker from '../components/telemetry/SensorPlantPicker';
import { useVirtualSensorSync } from '../data/virtualSensor';

export default function MockSimulatorScreen() {
  // Master simulation & override states
  const [isEngineActive, setIsEngineActive] = useState(true);
  const [isMasterOverride, setIsMasterOverride] = useState(true);

  // Individual slider override toggles (දැන් එකිනෙකට ස්වාධීනව වැඩ කරනවා)
  const [soilOverride, setSoilOverride] = useState(true);
  const [tankOverride, setTankOverride] = useState(true);
  const [tempOverride, setTempOverride] = useState(false);

  // Sensor telemetry values
  const [soilMoisture, setSoilMoisture] = useState(56);
  const [waterTank, setWaterTank] = useState(78);
  const [temperature, setTemperature] = useState(28);
  const [light, setLight] = useState(650);

  // Simulated alerts states
  const [soilMoistureAlert, setSoilMoistureAlert] = useState(true);
  const [waterTankAlert, setWaterTankAlert] = useState(false);

  // Firebase: these values follow the selected plant's virtual sensor (mock_sensor_state) and
  // slider changes / engine ticks are saved for Home, Garden, Auto Watering and Analytics.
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

  // Disable All Handler
  const handleDisableAll = () => {
    setIsEngineActive(false);
    setIsMasterOverride(false);
    setSoilOverride(false);
    setTankOverride(false);
    setTempOverride(false);
    setSoilMoistureAlert(false);
    setWaterTankAlert(false);
  };

  // Master toggle handler: OFF කළොත් individual overrides ත් OFF වෙනවා; ON කළොත් default ඒවා ON වෙනවා
  const handleMasterOverrideToggle = (val) => {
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
  };

  // Individual toggle ON කළොත් Master override එකත් automatically ON වෙනවා
  const handleIndividualToggle = (setter, val) => {
    setter(val);
    if (val) {
      setIsMasterOverride(true);
      setIsEngineActive(true);
    }
  };

  // Dynamic alert states
  const isSoilLow = soilMoisture < 30 || soilMoistureAlert;
  const isTankLow = waterTank < 25 || waterTankAlert;

  // Slider editable ද කියලා බලන helper එක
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
          <View>
            <Text style={styles.brandTitle}>SproutFlow</Text>
            <Text style={styles.headerSubtitle}>
              Mock Sensor Telemetry & Simulator
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ENGINE STATUS BAR */}
        <View style={styles.statusBar}>
          <TouchableOpacity
            style={styles.statusLeft}
            activeOpacity={0.75}
            onPress={() => setIsEngineActive(!isEngineActive)}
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
                {isEngineActive ? 'Mock Engine: Active' : 'Mock Engine: Paused'}
              </Text>
              <Text style={styles.statusSub}>Tap to toggle simulation engine</Text>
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
            {/* 1. Soil Moisture */}
            <View style={styles.gaugeCard}>
              <Text style={styles.gaugeLabel}>SOIL MOISTURE</Text>
              <View
                style={[
                  styles.roundGauge,
                  {
                    borderColor: isSoilLow ? '#FECACA' : '#BBF7D0',
                    borderTopColor: isSoilLow ? '#DC2626' : '#16A34A',
                    borderRightColor: isSoilLow ? '#DC2626' : '#16A34A',
                  },
                ]}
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
              </View>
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
                  {isSoilLow ? 'LOW' : 'OPTIMAL'}
                </Text>
              </View>
            </View>

            {/* 2. Water Tank */}
            <View style={styles.gaugeCard}>
              <Text style={styles.gaugeLabel}>WATER TANK</Text>
              <View
                style={[
                  styles.roundGauge,
                  {
                    borderColor: isTankLow ? '#FECACA' : '#BAE6FD',
                    borderTopColor: isTankLow ? '#DC2626' : '#0284C7',
                    borderRightColor: isTankLow ? '#DC2626' : '#0284C7',
                  },
                ]}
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
              </View>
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
                  {isTankLow ? 'EMPTY' : 'GOOD'}
                </Text>
              </View>
            </View>

            {/* 3. Temperature */}
            <View style={styles.gaugeCard}>
              <Text style={styles.gaugeLabel}>TEMPERATURE</Text>
              <View
                style={[
                  styles.roundGauge,
                  {
                    borderColor: '#FED7AA',
                    borderTopColor: '#EA580C',
                    borderRightColor: '#EA580C',
                  },
                ]}
              >
                <Text style={[styles.gaugeValue, { color: '#C2410C' }]}>
                  {temperature}°C
                </Text>
                <Ionicons name="thermometer" size={13} color="#EA580C" />
              </View>
              <View style={[styles.statusPill, { backgroundColor: '#FFEDD5' }]}>
                <Text style={[styles.statusPillText, { color: '#C2410C' }]}>
                  NORMAL
                </Text>
              </View>
            </View>

            {/* 4. Light Intensity */}
            <View style={styles.gaugeCard}>
              <Text style={styles.gaugeLabel}>LIGHT LEVEL</Text>
              <View
                style={[
                  styles.roundGauge,
                  {
                    borderColor: '#FEF08A',
                    borderTopColor: '#CA8A04',
                    borderRightColor: '#CA8A04',
                  },
                ]}
              >
                <Text style={[styles.gaugeValue, { color: '#A16207' }]}>
                  {light}
                </Text>
                <Text style={styles.luxUnit}>Lux</Text>
              </View>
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
                Enable a channel switch to drag & override sensor values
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
                  handleIndividualToggle(setSoilOverride, val)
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
                  handleIndividualToggle(setTankOverride, val)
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
                  handleIndividualToggle(setTempOverride, val)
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
              minimumTrackTintColor="#EA580C"
              maximumTrackTintColor="#DCE5DF"
              thumbTintColor="#C2410C"
            />
          </View>
        </View>

        {/* SECTION 3: SIMULATED ALERTS */}
        <View style={styles.card}>
          <View style={[styles.sectionTitleGroup, { marginBottom: 12 }]}>
            <Ionicons name="notifications" size={17} color="#DC2626" />
            <Text style={styles.cardTitle}>SIMULATED ALERTS</Text>
          </View>

          {/* Alert 1 */}
          <View
            style={[
              styles.alertItem,
              soilMoistureAlert && styles.alertItemActive,
            ]}
          >
            <View style={styles.alertIconBox}>
              <Ionicons name="warning" size={18} color="#DC2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>Critical Low Moisture</Text>
              <Text style={styles.alertSub}>Trigger dry soil warning state</Text>
            </View>
            <Switch
              value={soilMoistureAlert}
              onValueChange={setSoilMoistureAlert}
              trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
              thumbColor={soilMoistureAlert ? '#DC2626' : '#F8FAFC'}
            />
          </View>

          {/* Alert 2 */}
          <View
            style={[
              styles.alertItem,
              { marginBottom: 0 },
              waterTankAlert && styles.alertItemActive,
            ]}
          >
            <View style={styles.alertIconBox}>
              <Ionicons name="water" size={18} color="#DC2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>Empty Water Tank</Text>
              <Text style={styles.alertSub}>Simulate low reservoir cutoff</Text>
            </View>
            <Switch
              value={waterTankAlert}
              onValueChange={setWaterTankAlert}
              trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
              thumbColor={waterTankAlert ? '#DC2626' : '#F8FAFC'}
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
  roundGauge: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 5,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 9,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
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