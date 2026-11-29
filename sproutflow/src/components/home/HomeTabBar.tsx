import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '../../home/homeData';

const GREEN = '#2D6A45';
const MUTED = '#5F6E65';

type Tab = { label: string; icon: IconName; href?: Href };

const LEFT: Tab[] = [
  { label: 'Home', icon: 'home' },
  { label: 'My Garden', icon: 'flower-outline', href: '/garden-dashboard' },
];
const RIGHT: Tab[] = [{ label: 'Telemetry', icon: 'pulse-outline', href: '/simulator_call' }];

export const TAB_BAR_HEIGHT = 66;

type Props = { bottomInset: number; onMore: () => void };

/** Bottom navigation from the Home mockup: Home, My Garden, AI Scan (raised), Telemetry, More. */
export default function HomeTabBar({ bottomInset, onMore }: Props) {
  const router = useRouter();

  const renderTab = (t: Tab) => {
    const active = !t.href;
    return (
      <Pressable
        key={t.label}
        style={styles.tab}
        onPress={() => t.href && router.push(t.href)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
      >
        {active && <View style={styles.activeBar} />}
        <Ionicons name={t.icon} size={23} color={active ? GREEN : MUTED} />
        <Text style={[styles.label, active && styles.labelActive]}>{t.label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: bottomInset, height: TAB_BAR_HEIGHT + bottomInset }]}>
      {LEFT.map(renderTab)}

      <Pressable
        style={styles.tab}
        onPress={() => router.push('/plant-camera')}
        accessibilityRole="button"
        accessibilityLabel="AI Scan"
      >
        <LinearGradient colors={['#2E7A50', '#1B4A2F']} style={styles.scanBtn}>
          <Ionicons name="camera-outline" size={28} color="#FFFFFF" />
        </LinearGradient>
        <Text style={styles.label}>AI Scan</Text>
      </Pressable>

      {RIGHT.map(renderTab)}

      <Pressable style={styles.tab} onPress={onMore} accessibilityRole="button" accessibilityLabel="More">
        <Ionicons name="ellipsis-horizontal" size={23} color={MUTED} />
        <Text style={styles.label}>More</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    shadowColor: '#0F2A1B',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -3 },
    elevation: 16,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 9, gap: 3 },
  activeBar: {
    position: 'absolute',
    top: 0,
    width: 46,
    height: 3,
    borderRadius: 2,
    backgroundColor: GREEN,
  },
  label: { fontSize: 11.5, color: MUTED, fontWeight: '500' },
  labelActive: { color: GREEN, fontWeight: '700' },
  scanBtn: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: '#1B4A2F',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
});
