import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '../../home/homeData';

type Item = { label: string; icon: IconName; href: Href };

/** Modules that are not on the Home screen itself. */
const ITEMS: Item[] = [
  { label: 'Plant Library', icon: 'leaf-outline', href: '/plant-library' },
  { label: 'Weather & Alerts', icon: 'partly-sunny-outline', href: '/weather-alerts' },
  { label: 'Analytics & Reports', icon: 'bar-chart-outline', href: '/analytics' },
  { label: 'Auto Watering', icon: 'water-outline', href: '/auto-watering' },
  { label: 'Greenhouse Zones', icon: 'grid-outline', href: '/zones' },
  { label: 'Profile & Settings', icon: 'person-circle-outline', href: '/profile' },
];

type Props = { visible: boolean; bottomInset: number; onClose: () => void };

export default function MoreSheet({ visible, bottomInset, onClose }: Props) {
  const router = useRouter();

  const open = (href: Href) => {
    onClose();
    router.push(href);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" />
      <View style={[styles.sheet, { paddingBottom: 20 + bottomInset }]}>
        <View style={styles.handle} />
        <Text style={styles.title}>More</Text>
        <View style={styles.grid}>
          {ITEMS.map((it) => (
            <Pressable
              key={it.label}
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
              onPress={() => open(it.href)}
              accessibilityRole="button"
            >
              <View style={styles.iconBox}>
                <Ionicons name={it.icon} size={24} color="#2D6A45" />
              </View>
              <Text style={styles.label} numberOfLines={2}>
                {it.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10, 25, 16, 0.35)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  handle: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: '#D3DDD6', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '800', color: '#17241C', marginBottom: 14, marginLeft: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  item: { width: '33.33%', alignItems: 'center', paddingVertical: 8, borderRadius: 16 },
  itemPressed: { backgroundColor: '#F0F5F1' },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: '#E3F0E7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 7,
  },
  label: { fontSize: 12.5, color: '#17241C', fontWeight: '600', textAlign: 'center', paddingHorizontal: 4 },
});
