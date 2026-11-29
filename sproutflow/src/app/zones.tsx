import React, { useEffect, useState, useCallback } from 'react';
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
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  getDocs,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { auth, db } from '../api/firebaseConfig';

type ZoneType = 'Indoor' | 'Outdoor';

interface Zone {
  id: string;
  name: string;
  zoneType: ZoneType;
  temp: string;
  humidity: string;
}

const ZONE_PRESETS: Record<ZoneType, { temp: string; humidity: string }> = {
  Indoor: { temp: '26°C', humidity: '60%' },
  Outdoor: { temp: '30°C', humidity: '70%' },
};

export default function Zones() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [zoneName, setZoneName] = useState<string>('');
  const [zoneType, setZoneType] = useState<ZoneType>('Indoor');
  const [userId, setUserId] = useState<string | null>(auth.currentUser?.uid ?? null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const loadZones = useCallback(async (uid: string | null) => {
    if (!uid) {
      setZones([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const q = query(collection(db, 'zones'), where('userId', '==', uid));
      const snap = await getDocs(q);

      const loaded: Zone[] = snap.docs.map((docItem) => {
        const data = docItem.data();
        const type: ZoneType = data.zoneType === 'Outdoor' ? 'Outdoor' : 'Indoor';
        const preset = ZONE_PRESETS[type];

        return {
          id: docItem.id,
          name: String(data.name || 'Unnamed Zone'),
          zoneType: type,
          temp: data.temp || (data.targetTemp ? `${data.targetTemp}°C` : preset.temp),
          humidity:
            data.humidity ||
            (data.targetHumidity ? `${data.targetHumidity}%` : preset.humidity),
        };
      });

      setZones(loaded);
    } catch (err: any) {
      Alert.alert('Load Error', err?.message || 'Failed to load zones.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      const uid = user?.uid ?? null;
      setUserId(uid);
      loadZones(uid);
    });

    return unsub;
  }, [loadZones]);

  const handleAddZone = async () => {
    const trimmed = zoneName.trim();
    if (!trimmed) {
      Alert.alert('Zone Name Required', 'Please enter a zone name (e.g., Living Room).');
      return;
    }

    const activeUid = userId || auth.currentUser?.uid;
    if (!activeUid) {
      Alert.alert('Sign In Required', 'Please log in first to save zones.');
      router.replace('/auth' as any);
      return;
    }

    const preset = ZONE_PRESETS[zoneType];

    try {
      setSaving(true);
      const docRef = await addDoc(collection(db, 'zones'), {
        userId: activeUid,
        name: trimmed,
        zoneType,
        temp: preset.temp,
        humidity: preset.humidity,
        createdAt: serverTimestamp(),
      });

      const newZone: Zone = {
        id: docRef.id,
        name: trimmed,
        zoneType,
        temp: preset.temp,
        humidity: preset.humidity,
      };

      setZones((prev) => [...prev, newZone]);
      setZoneName('');
    } catch (err: any) {
      Alert.alert('Save Error', err?.message || 'Could not create zone.');
    } finally {
      setSaving(false);
    }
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
          editable={!saving}
        />
        <TouchableOpacity
          style={styles.presetChip}
          disabled={saving}
          onPress={() => setZoneType(zoneType === 'Indoor' ? 'Outdoor' : 'Indoor')}
        >
          <Text style={styles.presetChipText}>{zoneType}</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[styles.addButton, saving && styles.buttonDisabled]}
        onPress={handleAddZone}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.addButtonText}>+ Add New Zone</Text>
        )}
      </TouchableOpacity>

      {loading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator size="large" color="#2e7d32" />
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={zones}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No zones yet. Add your first zone above.
            </Text>
          }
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
      )}

      <TouchableOpacity
        style={styles.profileButton}
        onPress={() => router.push('/profile' as any)}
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
  buttonDisabled: { opacity: 0.7 },
  addButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  loaderBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { marginTop: 18 },
  emptyText: { textAlign: 'center', color: '#777', marginTop: 24, fontSize: 14 },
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