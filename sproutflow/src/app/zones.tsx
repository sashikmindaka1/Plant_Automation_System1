import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';

import { useUid } from '../auth/AuthProvider';
import { addZone, deleteZone, useZones, type Zone, type ZoneType } from '../data/garden';

export default function Zones() {
  // Zones live in Firestore: users/{uid}/zones (kept live with onSnapshot).
  const uid = useUid();
  const { zones, loading } = useZones();
  const [zoneName, setZoneName] = useState<string>('');
  const [zoneType, setZoneType] = useState<ZoneType>('Indoor');
  const [saving, setSaving] = useState(false);

  const handleAddZone = async () => {
    const trimmed = zoneName.trim();
    if (!trimmed) {
      Alert.alert('Zone Name Required', 'Please enter a zone name (e.g., Living Room).');
      return;
    }
    if (zones.some((z) => z.name.toLowerCase() === trimmed.toLowerCase())) {
      Alert.alert('Zone Exists', `You already have a zone called "${trimmed}".`);
      return;
    }

    setSaving(true);
    try {
      await addZone(uid, {
        name: trimmed,
        zoneType,
        temp: zoneType === 'Indoor' ? '26°C' : '30°C',
        humidity: zoneType === 'Indoor' ? '60%' : '70%',
      });
      setZoneName('');
    } catch (error) {
      Alert.alert('Could not save the zone', error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteZone = (zone: Zone) => {
    Alert.alert('Delete zone?', `"${zone.name}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          deleteZone(uid, zone.id).catch((error) =>
            Alert.alert('Could not delete the zone', error instanceof Error ? error.message : String(error))
          ),
      },
    ]);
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

      <TouchableOpacity
        style={[styles.addButton, saving && styles.addButtonBusy]}
        onPress={handleAddZone}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.addButtonText}>+ Add New Zone</Text>
        )}
      </TouchableOpacity>

      <FlatList
        style={styles.list}
        data={zones}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color="#2e7d32" style={styles.empty} />
          ) : (
            <Text style={styles.emptyText}>No zones yet. Add your first zone above.</Text>
          )
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onLongPress={() => handleDeleteZone(item)}
            activeOpacity={0.8}
            accessibilityHint="Long press to delete this zone"
          >
            <Text style={styles.cardTitle}>
              {item.name} ({item.zoneType})
            </Text>
            <Text style={styles.cardDetails}>
              Default Temp: {item.temp} | Humidity: {item.humidity}
            </Text>
          </TouchableOpacity>
        )}
      />
      {zones.length > 0 && <Text style={styles.hint}>Long press a zone to delete it.</Text>}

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
  container: { flex: 1, padding: 20, paddingTop: 56, backgroundColor: '#fff' },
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
  addButtonBusy: { opacity: 0.7 },
  empty: { marginTop: 24 },
  emptyText: { textAlign: 'center', color: '#666', marginTop: 24 },
  hint: { textAlign: 'center', color: '#888', fontSize: 12, marginBottom: 6 },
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