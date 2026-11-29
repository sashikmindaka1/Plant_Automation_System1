import React, { useState } from 'react';
import { View, Text, Switch, StyleSheet, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';

export default function Profile() {
    const [isDarkMode, setIsDarkMode] = useState<boolean>(false);
    const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true);

    const handleLogout = () => {
        // TODO: Clear stored JWT auth token if added
        router.replace('/auth');
    };

    return (
        <View style={[styles.container, isDarkMode && styles.darkContainer]}>
            <Text style={[styles.title, isDarkMode && styles.darkText]}>
                User Profile & Settings
            </Text>

            <View style={styles.settingRow}>
                <Text style={[styles.settingText, isDarkMode && styles.darkSubText]}>
                    Dark Mode
                </Text>
                <Switch value={isDarkMode} onValueChange={setIsDarkMode} />
            </View>

            <View style={styles.settingRow}>
                <Text style={[styles.settingText, isDarkMode && styles.darkSubText]}>
                    Push Notifications
                </Text>
                <Switch
                    value={notificationsEnabled}
                    onValueChange={setNotificationsEnabled}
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
    container: { flex: 1, padding: 20, backgroundColor: '#fff' },
    darkContainer: { backgroundColor: '#121212' },
    title: { fontSize: 24, fontWeight: 'bold', marginBottom: 30, color: '#333' },
    darkText: { color: '#FFFFFF' },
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