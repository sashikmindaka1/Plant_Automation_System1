import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Switch,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../api/firebaseConfig';

export default function Profile() {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true);
  const [userId, setUserId] = useState<string | null>(auth.currentUser?.uid ?? null);
  const [userEmail, setUserEmail] = useState<string>(auth.currentUser?.email ?? '');
  const [loading, setLoading] = useState<boolean>(true);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setUserId(null);
        setUserEmail('');
        setLoading(false);
        return;
      }

      setUserId(user.uid);
      setUserEmail(user.email ?? '');

      try {
        setLoading(true);
        const ref = doc(db, 'user_settings', user.uid);
        const snap = await getDoc(ref);

        if (snap.exists()) {
          const data = snap.data();
          setIsDarkMode(Boolean(data.darkMode));
          setNotificationsEnabled(data.notificationsEnabled ?? true);
        } else {
          await setDoc(
            ref,
            {
              email: (user.email ?? '').trim().toLowerCase(),
              darkMode: false,
              notificationsEnabled: true,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      } catch (err: any) {
        Alert.alert('Settings Error', err?.message || 'Failed to load profile settings.');
      } finally {
        setLoading(false);
      }
    });

    return unsub;
  }, []);

  const persistSetting = async (updates: {
    darkMode?: boolean;
    notificationsEnabled?: boolean;
  }) => {
    const activeUid = userId || auth.currentUser?.uid;
    if (!activeUid) return;

    try {
      await setDoc(
        doc(db, 'user_settings', activeUid),
        {
          ...updates,
          email: userEmail || auth.currentUser?.email || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err: any) {
      Alert.alert('Save Error', err?.message || 'Could not update setting.');
    }
  };

  const handleToggleDarkMode = async (value: boolean) => {
    setIsDarkMode(value);
    await persistSetting({ darkMode: value });
  };

  const handleToggleNotifications = async (value: boolean) => {
    setNotificationsEnabled(value);
    await persistSetting({ notificationsEnabled: value });
  };

  const handleLogout = async () => {
    try {
      setLoggingOut(true);
      await signOut(auth);
      router.replace('/auth' as any);
    } catch (err: any) {
      Alert.alert('Logout Failed', err?.message || 'Could not log out.');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <View style={[styles.container, isDarkMode && styles.darkContainer]}>
      <Text style={[styles.title, isDarkMode && styles.darkText]}>
        User Profile & Settings
      </Text>

      {userEmail ? (
        <Text style={[styles.emailText, isDarkMode && styles.darkSubText]}>
          Signed in as: {userEmail}
        </Text>
      ) : null}

      {loading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator size="large" color="#2e7d32" />
        </View>
      ) : (
        <>
          <View style={styles.settingRow}>
            <Text style={[styles.settingText, isDarkMode && styles.darkSubText]}>
              Dark Mode
            </Text>
            <Switch value={isDarkMode} onValueChange={handleToggleDarkMode} />
          </View>

          <View style={styles.settingRow}>
            <Text style={[styles.settingText, isDarkMode && styles.darkSubText]}>
              Push Notifications
            </Text>
            <Switch
              value={notificationsEnabled}
              onValueChange={handleToggleNotifications}
            />
          </View>
        </>
      )}

      <TouchableOpacity
        style={styles.zonesButton}
        onPress={() => router.push('/zones' as any)}
      >
        <Text style={styles.zonesButtonText}>Manage Greenhouse Zones</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.logoutButton, loggingOut && styles.buttonDisabled]}
        onPress={handleLogout}
        disabled={loggingOut}
      >
        {loggingOut ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.logoutText}>Log Out</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#fff' },
  darkContainer: { backgroundColor: '#121212' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 8, color: '#333' },
  darkText: { color: '#FFFFFF' },
  emailText: { fontSize: 13, color: '#666', marginBottom: 24 },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 25,
  },
  settingText: { fontSize: 18, color: '#444' },
  darkSubText: { color: '#E2E8F0' },
  loaderBox: { paddingVertical: 30, alignItems: 'center' },
  zonesButton: {
    marginTop: 10,
    backgroundColor: '#2e7d32',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  zonesButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  logoutButton: {
    marginTop: 16,
    backgroundColor: '#d32f2f',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.7 },
  logoutText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});