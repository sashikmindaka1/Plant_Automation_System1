import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PlantTwinData, VirtualPlantTwin } from '../components/VirtualPlantTwin';
import { useUid } from '../auth/AuthProvider';
import {
  addPlant,
  deletePlant,
  lightPercent,
  usePlants,
  useSensorStates,
  useZones,
  waterPlant,
  type GardenPlant,
  type SensorState,
} from '../data/garden';

/** Values the virtual sensor of a new plant starts with. */
const NEW_PLANT_TELEMETRY = {
  soilMoisturePercent: 55,
  temperatureCelsius: 27,
  humidityPercent: 65,
  lightLux: 900,
  waterTankLevelPercent: 80,
};

/** Plant twin card data from the Firestore plant (users/{uid}/plants) and its live sensor state. */
function toTwin(plant: GardenPlant, state?: SensorState): PlantTwinData {
  const t = state?.telemetry;
  const moisture = t ? Math.round(t.soilMoisturePercent) : 0;
  return {
    id: plant.id,
    name: plant.name,
    species: plant.species,
    zone: plant.zone,
    stage: plant.stage,
    status: !t || moisture < 25 ? 'alert' : moisture < 35 ? 'thirsty' : 'healthy',
    moisture,
    temperature: t ? Math.round(t.temperatureCelsius) : 0,
    light: t ? lightPercent(t.lightLux) : 0,
  };
}

export default function GardenDashboardScreen() {
  const router = useRouter();
  const uid = useUid();
  const { plants: gardenPlants, loading } = usePlants();
  const { zones } = useZones();
  const states = useSensorStates(gardenPlants.map((p) => p.id));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSpecies, setNewSpecies] = useState('');
  const [newZone, setNewZone] = useState('');

  const plants = useMemo(
    () => gardenPlants.map((p) => toTwin(p, states[p.id])),
    [gardenPlants, states]
  );
  const selectedPlant = plants.find((p) => p.id === selectedId) ?? null;

  const summary = useMemo(() => {
    const total = plants.length;
    const healthy = plants.filter((p) => p.status === 'healthy').length;
    const needsAttention = total - healthy;
    return { total, healthy, needsAttention };
  }, [plants]);

  const handleWaterPlant = async (id: string) => {
    const plant = gardenPlants.find((p) => p.id === id);
    const state = states[id];
    if (!plant || !state) {
      Alert.alert('No sensor data', 'This plant has no sensor reading yet. Open Telemetry to send one.');
      return;
    }
    try {
      // Saved to Firestore: live sensor state, reading history and watering_logs.
      await waterPlant(uid, { id, name: plant.name }, state.telemetry, {
        trigger: 'manual',
        addMoisture: 30,
        liters: 0.8,
        tankUse: 5,
      });
    } catch (error) {
      Alert.alert('Could not log watering', error instanceof Error ? error.message : String(error));
    }
  };

  const handleRemovePlant = (plant: PlantTwinData) => {
    Alert.alert('Remove plant?', `"${plant.name}" and its live sensor state will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await deletePlant(uid, plant.id);
            setSelectedId(null);
          } catch (error) {
            Alert.alert('Could not remove the plant', error instanceof Error ? error.message : String(error));
          }
        },
      },
    ]);
  };

  const handleAddPlant = async () => {
    const name = newName.trim();
    if (!name) {
      Alert.alert('Plant Name Required', 'Please enter a name (e.g., Chilli Twin #4).');
      return;
    }
    setSaving(true);
    try {
      await addPlant(
        uid,
        {
          name,
          species: newSpecies.trim() || 'Unknown species',
          zone: newZone || zones[0]?.name || 'No zone',
          stage: 'Seedling',
        },
        NEW_PLANT_TELEMETRY
      );
      setNewName('');
      setNewSpecies('');
      setAdding(false);
    } catch (error) {
      Alert.alert('Could not add the plant', error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>My Garden Dashboard</Text>
          <Text style={styles.subtitle}>Virtual Plant Twins & Live Garden Overview</Text>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{summary.total}</Text>
            <Text style={styles.statLabel}>Total Twins</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#15803D' }]}>{summary.healthy}</Text>
            <Text style={styles.statLabel}>Healthy</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#B45309' }]}>
              {summary.needsAttention}
            </Text>
            <Text style={styles.statLabel}>Alerts</Text>
          </View>
        </View>

        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.actionBtn} onPress={() => router.push('/zones')}>
            <Ionicons name="grid-outline" size={18} color="#FFFFFF" />
            <Text style={styles.actionText}>Zones</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => router.push('/symptom-checker')}
          >
            <Ionicons name="medkit-outline" size={18} color="#FFFFFF" />
            <Text style={styles.actionText}>Symptoms</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => router.push('/weather-alerts')}
          >
            <Ionicons name="partly-sunny-outline" size={18} color="#FFFFFF" />
            <Text style={styles.actionText}>Weather</Text>
          </TouchableOpacity>
        </View>

        {selectedPlant && (
          <View style={styles.detailBox}>
            <Text style={styles.detailTitle}>Selected Twin: {selectedPlant.name}</Text>
            <Text style={styles.detailText}>
              {selectedPlant.zone} • {selectedPlant.stage} • Moisture {selectedPlant.moisture}%
            </Text>
            <View style={styles.detailActions}>
              <TouchableOpacity
                style={styles.waterBtn}
                onPress={() => handleWaterPlant(selectedPlant.id)}
              >
                <Text style={styles.waterBtnText}>Log Quick Water (+30%)</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleRemovePlant(selectedPlant)}>
                <Text style={styles.removeText}>Remove</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setSelectedId(null)}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Virtual Plant Twins</Text>
          <TouchableOpacity onPress={() => setAdding((v) => !v)} style={styles.addToggle}>
            <Ionicons name={adding ? 'close' : 'add'} size={18} color="#1B5E37" />
            <Text style={styles.addToggleText}>{adding ? 'Cancel' : 'Add Plant'}</Text>
          </TouchableOpacity>
        </View>

        {adding && (
          <View style={styles.addBox}>
            <TextInput
              style={styles.input}
              placeholder="Plant name (e.g., Chilli Twin #4)"
              placeholderTextColor="#777"
              value={newName}
              onChangeText={setNewName}
            />
            <TextInput
              style={styles.input}
              placeholder="Species (e.g., Green Chilli)"
              placeholderTextColor="#777"
              value={newSpecies}
              onChangeText={setNewSpecies}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.zoneChips}>
              {zones.map((z) => {
                const on = (newZone || zones[0]?.name) === z.name;
                return (
                  <TouchableOpacity
                    key={z.id}
                    onPress={() => setNewZone(z.name)}
                    style={[styles.zoneChip, on && styles.zoneChipOn]}
                  >
                    <Text style={[styles.zoneChipText, on && styles.zoneChipTextOn]}>{z.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity style={styles.saveBtn} onPress={handleAddPlant} disabled={saving}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>Save Plant</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {loading && <ActivityIndicator color="#1B5E37" style={styles.loading} />}
        {!loading && plants.length === 0 && (
          <Text style={styles.emptyText}>No plants yet. Tap "Add Plant" to create your first twin.</Text>
        )}
        {plants.map((plant) => (
          <VirtualPlantTwin key={plant.id} plant={plant} onPress={(p) => setSelectedId(p.id)} />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F7F5',
  },
  container: {
    padding: 16,
    paddingBottom: 32,
  },
  header: {
    backgroundColor: '#0F3D22',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 13,
    color: '#D1FAE5',
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F3D22',
  },
  statLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  quickActions: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1B5E37',
    paddingVertical: 10,
    borderRadius: 10,
  },
  actionText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  detailBox: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  detailTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#065F46',
  },
  detailText: {
    fontSize: 13,
    color: '#047857',
    marginTop: 4,
  },
  detailActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  waterBtn: {
    backgroundColor: '#0F3D22',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  waterBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  removeText: {
    color: '#B91C1C',
    fontWeight: '600',
    fontSize: 13,
  },
  closeText: {
    color: '#065F46',
    fontWeight: '600',
    fontSize: 13,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#111827',
  },
  addToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#DCFCE7',
  },
  addToggleText: {
    color: '#1B5E37',
    fontWeight: '700',
    fontSize: 13,
  },
  addBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  input: {
    backgroundColor: '#F7FAF7',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CDE0CF',
    color: '#222',
  },
  zoneChips: {
    gap: 8,
  },
  zoneChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1B5E37',
  },
  zoneChipOn: {
    backgroundColor: '#1B5E37',
  },
  zoneChipText: {
    color: '#1B5E37',
    fontWeight: '600',
    fontSize: 12,
  },
  zoneChipTextOn: {
    color: '#FFFFFF',
  },
  saveBtn: {
    backgroundColor: '#1B5E37',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  loading: {
    marginTop: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: '#6B7280',
    marginTop: 12,
  },
});
