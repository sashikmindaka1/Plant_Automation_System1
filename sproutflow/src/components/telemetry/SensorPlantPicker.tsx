import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { VirtualSensor } from '../../data/virtualSensor';

/** Plant chooser + Firebase sync line for the Telemetry simulator (Module 4). */
export default function SensorPlantPicker({ sensor }: { sensor: VirtualSensor }) {
  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="leaf" size={16} color="#15803D" />
        <Text style={styles.title}>Virtual sensor for</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {sensor.plants.map((p) => {
          const on = p.id === sensor.selectedId;
          return (
            <Pressable
              key={p.id}
              onPress={() => sensor.select(p.id)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{p.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.statusRow}>
        <Ionicons
          name={sensor.error ? 'cloud-offline-outline' : 'cloud-done-outline'}
          size={14}
          color={sensor.error ? '#B91C1C' : '#15803D'}
        />
        <Text style={[styles.status, sensor.error && styles.statusError]} numberOfLines={2}>
          {sensor.status}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2EBE5',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  title: { fontSize: 14, fontWeight: '700', color: '#14532D' },
  chips: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#15803D',
  },
  chipOn: { backgroundColor: '#15803D' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#15803D' },
  chipTextOn: { color: '#FFFFFF' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  status: { flex: 1, fontSize: 12, color: '#4B5D52' },
  statusError: { color: '#B91C1C' },
});
