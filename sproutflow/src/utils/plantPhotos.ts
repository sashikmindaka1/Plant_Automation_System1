// Photos taken with the plant camera (/plant-camera) for the photo Symptom Checker.
//
// Screens pass only the file name between routes: route params decode %-escapes, and the Expo Go
// cache path contains some (e.g. "%40anonymous%2Fsproutflow-…"), so a full file URI would break.

import { Directory, File, Paths } from 'expo-file-system';

const NAME = /^plant-\d+\.jpg$/;

const photoDir = () => new Directory(Paths.cache, 'symptom-photos');

/** Copies a camera capture into the app's own folder and returns its file name. */
export async function keepPlantPhoto(captureUri: string): Promise<string> {
  const dir = photoDir();
  dir.create({ idempotent: true });
  const name = `plant-${Date.now()}.jpg`;
  await new File(captureUri).copy(new File(dir, name));
  return name;
}

/** File URI for a name from keepPlantPhoto, or null when the name is invalid or the file is gone. */
export function plantPhotoUri(name: string | null | undefined): string | null {
  if (!name || !NAME.test(name)) return null;
  const file = new File(photoDir(), name);
  return file.exists ? file.uri : null;
}

export function discardPlantPhoto(name: string) {
  if (!NAME.test(name)) return;
  try {
    const file = new File(photoDir(), name);
    if (file.exists) file.delete();
  } catch {
    // Only a cache file; nothing to do if it is already gone.
  }
}
