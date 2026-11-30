# SproutFlow mobile app

The Expo / React Native app of SproutFlow. For the full project overview, setup guide and data
model, see the [main README](../README.md).

## Quick start

```bash
npm install
npx expo start --android      # opens the app in Expo Go on the Android emulator
```

Before the first run, create `.env` in this folder with the `EXPO_PUBLIC_FIREBASE_*` settings
described in the [main README](../README.md#2-connect-firebase), and start the API server with
`node server/sproutflow-server.mjs` from the repository root.

## Where things are

| Folder | Contents |
|--------|----------|
| `src/app/` | Expo Router routes: every file is a screen |
| `src/screens/` | Screen components used by the routes |
| `src/components/` | Shared UI components |
| `src/analytics/` | Analytics data access, calculations and report export |
| `src/data/` | Shared Firestore data contract and virtual sensor sync |
| `src/auth/` | Firebase sign-in and session handling |
| `src/api/` | Firebase, species API and HTTP clients |

## Checks before a pull request

```bash
npx tsc --noEmit    # type-check
npx expo lint       # lint
```

Add dependencies with `npx expo install <package>` so their versions match Expo SDK 58.
