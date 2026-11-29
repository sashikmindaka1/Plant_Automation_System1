import React from 'react';
import { View, Text, Switch, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { router } from 'expo-router';
import { signOut } from 'firebase/auth';

import { auth } from '../api/firebaseConfig';
import { useAuth } from '../auth/AuthProvider';
import { DEFAULT_SETTINGS, updateSettings, useUserProfile, type UserSettings } from '../data/garden';

export default function Profile() {
    const { user } = useAuth();
    const profile = useUserProfile();
    const settings = profile?.settings ?? DEFAULT_SETTINGS;
    const isDarkMode = settings.darkMode;

    // Settings are saved in Firestore (users/{uid}.settings) and come back through the live profile.
    const setSetting = (key: keyof UserSettings, value: boolean) => {
        if (!user) return;
        updateSettings(user.uid, { [key]: value }).catch((error) =>
            Alert.alert('Could not save the setting', error instanceof Error ? error.message : String(error))
        );
    };

    const handleLogout = async () => {
        try {
            // The root layout shows the login screen once the user is signed out.
            await signOut(auth);
        } catch (error) {
            Alert.alert('Could not log out', error instanceof Error ? error.message : String(error));
        }
    };

    const displayName = profile?.name || user?.displayName || 'SproutFlow user';

    return (
        <View style={[styles.container, isDarkMode && styles.darkContainer]}>
            <Text style={[styles.title, isDarkMode && styles.darkText]}>
                User Profile & Settings
            </Text>

            <View style={[styles.accountCard, isDarkMode && styles.darkCard]}>
                <Text style={[styles.accountName, isDarkMode && styles.darkText]}>{displayName}</Text>
                <Text style={[styles.accountEmail, isDarkMode && styles.darkSubText]}>{user?.email ?? ''}</Text>
            </View>

            <View style={styles.settingRow}>
                <Text style={[styles.settingText, isDarkMode && styles.darkSubText]}>
                    Dark Mode
                </Text>
                <Switch value={isDarkMode} onValueChange={(v) => setSetting('darkMode', v)} />
            </View>

            <View style={styles.settingRow}>
                <Text style={[styles.settingText, isDarkMode && styles.darkSubText]}>
                    Push Notifications
                </Text>
                <Switch
                    value={settings.notifications}
                    onValueChange={(v) => setSetting('notifications', v)}
                />
            </View>

            <TouchableOpacity
                style={styles.zonesButton}
                onPress={() => router.push('/zones')}
            >
                <Text style={styles.zonesButtonText}>Manage Greenhouse Zones</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                <Text style={styles.logoutText}>Log Out</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, padding: 20, paddingTop: 56, backgroundColor: '#fff' },
    darkContainer: { backgroundColor: '#121212' },
    title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20, color: '#333' },
    darkText: { color: '#FFFFFF' },
    accountCard: {
        backgroundColor: '#e8f5e9',
        borderRadius: 12,
        padding: 16,
        marginBottom: 24,
    },
    darkCard: { backgroundColor: '#1E2A22' },
    accountName: { fontSize: 18, fontWeight: 'bold', color: '#1b5e34' },
    accountEmail: { fontSize: 14, color: '#555', marginTop: 4 },
    settingRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 25,
    },
    settingText: { fontSize: 18, color: '#444' },
    darkSubText: { color: '#E2E8F0' },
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
    logoutText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});
