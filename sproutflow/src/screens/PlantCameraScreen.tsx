// AI Symptom Checker camera: take a photo of the plant, then open the photo diagnosis with it.

import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type CameraType, type FlashMode } from 'expo-camera';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnalyticsColors as C } from '../analytics/config';
import type { IconName } from '../home/homeData';
import { discardPlantPhoto, keepPlantPhoto, plantPhotoUri } from '../utils/plantPhotos';

const FRAME = 260;

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={24} color="#FFFFFF" />
    </Pressable>
  );
}

export default function PlantCameraScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const asked = useRef(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  /** File name from keepPlantPhoto. */
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const photoUri = plantPhotoUri(photo);

  // Show the system permission dialog straight away the first time.
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain && !asked.current) {
      asked.current = true;
      requestPermission();
    }
  }, [permission, requestPermission]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const capture = async () => {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.7 });
      setPhoto(await keepPlantPhoto(picture.uri));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not take the photo. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const checkPhoto = () => {
    if (photo) router.replace({ pathname: '/symptom-photo-checker', params: { photo } });
  };

  if (!permission) {
    return (
      <View style={[styles.root, styles.center]}>
        <StatusBar style="light" />
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.root, styles.center, styles.permission]}>
        <StatusBar style="light" />
        <View style={[styles.topLeft, { top: insets.top + 8 }]}>
          <RoundButton icon="close" label="Close camera" onPress={close} />
        </View>
        <View style={styles.permIcon}>
          <Ionicons name="camera" size={40} color="#FFFFFF" />
        </View>
        <Text style={styles.permTitle}>Camera access needed</Text>
        <Text style={styles.permText}>
          SproutFlow uses the camera to take a photo of your plant for the symptom check.
        </Text>
        <Pressable
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>{permission.canAskAgain ? 'Allow camera' : 'Open settings'}</Text>
        </Pressable>
      </View>
    );
  }

  if (photo) {
    return (
      <View style={styles.root}>
        <StatusBar style="light" />
        {photoUri && (
          <Image source={{ uri: photoUri }} style={styles.fill} contentFit="cover" accessibilityLabel="Photo you took" />
        )}
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <RoundButton icon="close" label="Close camera" onPress={close} />
          <Text style={styles.title}>Use this photo?</Text>
          <View style={styles.roundSpacer} />
        </View>
        <View style={[styles.previewBar, { paddingBottom: insets.bottom + 20 }]}>
          <Pressable
            style={({ pressed }) => [styles.outlineBtn, pressed && styles.pressed]}
            onPress={() => {
              discardPlantPhoto(photo);
              setReady(false);
              setPhoto(null);
            }}
            accessibilityRole="button"
          >
            <Ionicons name="refresh" size={20} color="#FFFFFF" />
            <Text style={styles.outlineText}>Retake</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.primaryBtn, styles.flexBtn, pressed && styles.pressed]}
            onPress={checkPhoto}
            accessibilityRole="button"
          >
            <Ionicons name="leaf" size={20} color="#FFFFFF" />
            <Text style={styles.primaryText}>Check this photo</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <CameraView
        ref={camera}
        style={styles.fill}
        facing={facing}
        flash={flash}
        onCameraReady={() => setReady(true)}
        onMountError={(e) => setError(e.message)}
      />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <RoundButton icon="close" label="Close camera" onPress={close} />
        <Text style={styles.title}>Scan your plant</Text>
        <RoundButton
          icon={flash === 'on' ? 'flash' : 'flash-off'}
          label={flash === 'on' ? 'Turn flash off' : 'Turn flash on'}
          onPress={() => setFlash((f) => (f === 'on' ? 'off' : 'on'))}
        />
      </View>

      <View pointerEvents="none" style={styles.guideWrap}>
        <View style={styles.guide}>
          <View style={[styles.corner, styles.tl]} />
          <View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} />
          <View style={[styles.corner, styles.br]} />
        </View>
        <Text style={styles.hint}>Fit the affected leaves inside the frame</Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.roundSpacer} />
        <Pressable
          onPress={capture}
          disabled={!ready || busy}
          style={({ pressed }) => [styles.shutter, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Take photo"
        >
          <View style={[styles.shutterInner, (!ready || busy) && styles.shutterWait]}>
            {(busy || !ready) && <ActivityIndicator color={C.primary} />}
          </View>
        </Pressable>
        <RoundButton
          icon="camera-reverse-outline"
          label="Switch camera"
          onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
        />
      </View>
    </View>
  );
}

const CORNER = 34;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },

  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  topLeft: { position: 'absolute', left: 16 },
  title: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  roundBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundSpacer: { width: 46, height: 46 },

  guideWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  guide: { width: FRAME, height: FRAME },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: '#7DE3A0' },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 18 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 18 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 18 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 18 },
  hint: {
    marginTop: 18,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    overflow: 'hidden',
  },
  error: {
    marginTop: 10,
    marginHorizontal: 24,
    color: '#FFFFFF',
    backgroundColor: 'rgba(224, 72, 63, 0.9)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    overflow: 'hidden',
    textAlign: 'center',
  },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    paddingTop: 20,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterWait: { backgroundColor: 'rgba(255,255,255,0.6)' },

  previewBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    paddingHorizontal: 20,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  outlineText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    paddingHorizontal: 24,
    borderRadius: 14,
    backgroundColor: C.primary,
  },
  flexBtn: { flex: 1 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  permission: { paddingHorizontal: 28, backgroundColor: C.headerFrom },
  permIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  permTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginBottom: 8 },
  permText: { color: 'rgba(255,255,255,0.8)', fontSize: 15, lineHeight: 21, textAlign: 'center', marginBottom: 24 },
});
