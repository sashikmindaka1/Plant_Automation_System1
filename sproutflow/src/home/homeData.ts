// Data for the Home screen: unread alerts (Module 6 `notifications`) and current weather
// (Open-Meteo, like Module 6). Plants and telemetry come from ../data/garden.

import type { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import type { ComponentProps } from 'react';
import { useEffect, useState } from 'react';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/* ---------------- Alerts ---------------- */

export type HomeAlert = {
  id: string;
  severity: 'critical' | 'warning' | 'success' | 'info';
  title: string;
  subtitle: string;
  createdAt: string;
};

/** How many of the newest alerts Home listens to; the count shows "99+" beyond that. */
export const ALERT_WINDOW = 100;

/** Live list of unread Module 6 alerts among the newest ALERT_WINDOW, newest first. Empty when Firestore can't be reached. */
export function useUnreadAlerts(): HomeAlert[] {
  const [alerts, setAlerts] = useState<HomeAlert[]>([]);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    (async () => {
      try {
        const fs = await import('firebase/firestore');
        const { db } = await import('../api/firebaseConfig');
        if (!active) return;
        // Same ordering as the Weather & Alerts screen (single-field index, no composite index needed).
        const q = fs.query(
          fs.collection(db, 'notifications'),
          fs.orderBy('created_at', 'desc'),
          fs.limit(ALERT_WINDOW),
        );
        unsubscribe = fs.onSnapshot(
          q,
          (snap) => {
            const unread = snap.docs.filter((d) => d.data().is_read !== true);
            const list = unread.map((d) => {
              const v = d.data() as Record<string, unknown>;
              return {
                id: d.id,
                severity: (['critical', 'warning', 'success', 'info'].includes(v.severity as string)
                  ? v.severity
                  : 'info') as HomeAlert['severity'],
                title: typeof v.title === 'string' ? v.title : 'Alert',
                subtitle: typeof v.subtitle === 'string' ? v.subtitle : '',
                createdAt: typeof v.created_at === 'string' ? v.created_at : '',
              };
            });
            list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setAlerts(list);
          },
          (error) => console.warn('[Home] Alerts unavailable:', error.message),
        );
      } catch (e) {
        console.warn('[Home] Alerts unavailable:', e instanceof Error ? e.message : e);
      }
    })();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  return alerts;
}

/* ---------------- Weather ---------------- */

export type HomeWeather = {
  temp: number;
  humidity: number;
  text: string;
  icon: IconName;
  iconColor: string;
  isDay: boolean;
  clear: boolean;
  city: string;
  place: string;
};

const COLOMBO = { latitude: 6.9271, longitude: 79.8612, city: 'Colombo', place: 'Colombo, Sri Lanka' };

function describe(code: number, isDay: boolean): { text: string; icon: IconName; iconColor: string } {
  const sun = '#F5B82E';
  const cloud = '#8A9BAE';
  const rain = '#4A9BE0';
  if (code <= 1) return isDay ? { text: 'Sunny', icon: 'sunny', iconColor: sun } : { text: 'Clear', icon: 'moon', iconColor: cloud };
  if (code === 2) return { text: 'Partly cloudy', icon: isDay ? 'partly-sunny' : 'cloudy-night', iconColor: isDay ? sun : cloud };
  if (code === 3) return { text: 'Cloudy', icon: 'cloud', iconColor: cloud };
  if (code === 45 || code === 48) return { text: 'Foggy', icon: 'cloud', iconColor: cloud };
  if (code >= 95) return { text: 'Thunderstorm', icon: 'thunderstorm', iconColor: rain };
  if (code >= 51) return { text: 'Rainy', icon: 'rainy', iconColor: rain };
  return { text: 'Mixed', icon: 'cloud', iconColor: cloud };
}

export async function fetchWeather(): Promise<HomeWeather> {
  let { latitude, longitude, city, place } = COLOMBO;
  try {
    // No permission prompt on Home: the location is used only if it was already granted (Weather screen asks).
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.granted) {
      const pos = await Location.getLastKnownPositionAsync();
      if (pos) {
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
        const [geo] = await Location.reverseGeocodeAsync(pos.coords);
        city = geo?.city || geo?.subregion || geo?.region || 'Your location';
        place = geo?.country ? `${city}, ${geo.country}` : city;
      }
    }
  } catch {
    // Keep Colombo.
  }
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    '&current=temperature_2m,relative_humidity_2m,weather_code,is_day&timezone=auto';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Weather request failed (${res.status})`);
  const c = (await res.json()).current;
  const isDay = c.is_day === 1;
  const code = Number(c.weather_code);
  return {
    temp: Math.round(c.temperature_2m),
    humidity: Math.round(c.relative_humidity_2m),
    ...describe(code, isDay),
    isDay,
    clear: code <= 1,
    city,
    place,
  };
}
