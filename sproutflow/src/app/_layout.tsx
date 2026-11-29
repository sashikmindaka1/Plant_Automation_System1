import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AuthProvider, useAuth } from '../auth/AuthProvider';
import { ensureStarterGarden } from '../data/garden';

function RootStack() {
    const { user, initializing } = useAuth();

    // First sign-in of an account: starter zones, plant twins and their first sensor readings.
    useEffect(() => {
        if (user) ensureStarterGarden(user);
    }, [user]);

    // Firebase is restoring the saved session; avoid flashing the login screen.
    if (initializing) {
        return (
            <View style={styles.loading}>
                <ActivityIndicator size="large" color="#2D6A45" />
            </View>
        );
    }

    const signedIn = user !== null;

    return (
        <Stack screenOptions={{ headerShown: false }}>
            {/* Every app screen needs a signed-in user. */}
            <Stack.Protected guard={signedIn}>
                <Stack.Screen name="index" />
                <Stack.Screen name="analytics" />
                <Stack.Screen name="auto-watering" />
                <Stack.Screen name="garden-dashboard" />
                <Stack.Screen name="plant-camera" />
                <Stack.Screen name="plant-library" />
                <Stack.Screen name="plant-species/[id]" />
                <Stack.Screen name="profile" />
                <Stack.Screen name="simulator_call" />
                <Stack.Screen name="symptom-checker" />
                <Stack.Screen name="symptom-photo-checker" />
                <Stack.Screen name="weather-alerts" />
                <Stack.Screen name="zones" />
            </Stack.Protected>
            <Stack.Protected guard={!signedIn}>
                <Stack.Screen name="auth" />
            </Stack.Protected>
        </Stack>
    );
}

export default function Layout() {
    return (
        <AuthProvider>
            <RootStack />
        </AuthProvider>
    );
}

const styles = StyleSheet.create({
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F2F6F3' },
});
