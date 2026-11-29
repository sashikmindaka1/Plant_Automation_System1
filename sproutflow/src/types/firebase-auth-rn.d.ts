import type { Persistence } from 'firebase/auth';

// `getReactNativePersistence` is exported by the React Native build of Firebase Auth (which Metro
// resolves at runtime), but the default `firebase/auth` typings list the "types" entry before the
// "react-native" condition, so TypeScript never sees it.
declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: {
    setItem(key: string, value: string): Promise<void>;
    getItem(key: string): Promise<string | null>;
    removeItem(key: string): Promise<void>;
  }): Persistence;
}
