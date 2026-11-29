import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { router } from 'expo-router';

interface Zone {
  id: string;
  name: string;
  zoneType: 'Indoor' | 'Outdoor';
  temp: string;
  humidity: string;
}

const INITIAL_ZONES: Zone[] = [
  { id: '1', name: 'Indoor Balcony', zoneType: 'Indoor', temp: '26°C', humidity: '60%' },
  { id: '2', name: 'Backyard Garden', zoneType: 'Outdoor', temp: '30°C', humidity: '70%' },
];

export default function Zones() {
  const [zones, setZones] = useState<Zone[]>(INITIAL_ZONES);
  const [zoneName, setZoneName] = useState<string>('');
  const [zoneType, setZoneType] = useState<'Indoor' | 'Outdoor'>('Indoor');

  const handleAddZone = () => {
    const trimmed = zoneName.trim();
    if (!trimmed) {
      Alert.alert('Zone Name Required', 'Please enter a zone name (e.g., Living Room).');
      return;
    }

    const newZone: Zone = {
      id: Date.now().toString(),
      name: trimmed,
      zoneType,
      temp: zoneType === 'Indoor' ? '26°C' : '30°C',
      humidity: zoneType === 'Indoor' ? '60%' : '70%',
    };

    setZones((prev) => [...prev, newZone]);
    setZoneName('');
    // TODO: Connect to POST /api/zones
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>My Greenhouse Zones</Text>
      <Text style={styles.subtitle}>
        Create zones with baseline temperature & humidity presets
      </Text>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="New zone name (e.g., Living Room)"
          placeholderTextColor="#777"
          value={zoneName}
          onChangeText={setZoneName}
        />
        <TouchableOpacity
          style={styles.presetChip}
          onPress={() => setZoneType(zoneType === 'Indoor' ? 'Outdoor' : 'Indoor')}
        >
          <Text style={styles.presetChipText}>{zoneType}</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.addButton} onPress={handleAddZone}>
        <Text style={styles.addButtonText}>+ Add New Zone</Text>
      </TouchableOpacity>

      <FlatList
        style={styles.list}
        data={zones}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {item.name} ({item.zoneType})
            </Text>
            <Text style={styles.cardDetails}>
              Default Temp: {item.temp} | Humidity: {item.humidity}
            </Text>
          </View>
        )}
      />

      <TouchableOpacity
        style={styles.profileButton}
        onPress={() => router.push('/profile')}
      >
        <Text style={styles.profileButtonText}>Go to Profile & Settings →</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#fff' },
  title: { fontSize: 24, fontWeight: 'bold', color: '#333' },
  subtitle: { fontSize: 13, color: '#666', marginTop: 4, marginBottom: 16 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  input: {
    flex: 1,
    backgroundColor: '#f7faf7',
    padding: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cde0cf',
    color: '#222',
  },
  presetChip: {
    backgroundColor: '#e8f5e9',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2e7d32',
  },
  presetChipText: { color: '#2e7d32', fontWeight: '700', fontSize: 13 },
  addButton: {
    backgroundColor: '#2e7d32',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  addButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  list: { marginTop: 18 },
  card: {
    backgroundColor: '#e8f5e9',
    padding: 15,
    borderRadius: 10,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: '#2e7d32' },
  cardDetails: { fontSize: 14, color: '#555', marginTop: 4 },
  profileButton: {
    backgroundColor: '#1b5e34',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  profileButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});