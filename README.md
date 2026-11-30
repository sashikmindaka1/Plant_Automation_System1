<div align="center">

# 🌱 SproutFlow

**Smart plant automation system: virtual plant twins, live telemetry, automated watering and plant-health insights in one mobile app.**

![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)
![React Native 0.88](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%7C%20Firestore-FFCA28?logo=firebase&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=node.js&logoColor=white)

</div>

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Firestore data model](#firestore-data-model)
- [Demo data](#demo-data)
- [Development](#development)
- [Troubleshooting](#troubleshooting)
- [Team](#team)

## Overview

SproutFlow helps home gardeners and small greenhouses look after their plants. Each plant gets a
**virtual twin** that receives (simulated) sensor readings for soil moisture, humidity, light,
temperature and water-tank level. On top of that data the app automates watering, raises alerts,
diagnoses plant problems and turns the history into charts and downloadable care reports.

The app is built with **Expo / React Native** and uses **Firebase** for sign-in and data storage. A
small **Node.js + SQLite API** provides the plant species catalogue and the sensor simulator state.

SproutFlow was developed by an eight-member university team. Every member owns one module, and all
modules share the same Firebase project and data contract.

## Features

| # | Module | What it does | Routes |
|---|--------|--------------|--------|
| 1 | **Auth & Zones** | Email/password sign-in, profile and settings, greenhouse zones | `/auth`, `/profile`, `/zones` |
| 2 | **Plant Library** | Searchable species catalogue with care thresholds; look-up by plant code | `/plant-library`, `/plant-species/[id]` |
| 3 | **My Garden (Plant Twins)** | Each user's virtual plant twins with their live readings | `/garden-dashboard` |
| 4 | **Mock Telemetry** | Sensor simulator with sliders, a mock engine and alert switches | `/simulator_call` |
| 5 | **Auto Watering** | Watering rules, virtual pump and schedules | `/auto-watering` |
| 6 | **Weather & Alerts** | Local weather (Open-Meteo) and the alert feed | `/weather-alerts` |
| 7 | **Symptom Checker** | Symptom wizard with a rule engine that combines leaf symptoms with telemetry | `/symptom-checker` |
| 8 | **Analytics & Reports** | Moisture and temperature trends, water usage, Garden Health Score, PDF/CSV care reports | `/analytics` |

Shared screens:

- **Home dashboard** (`/`): plant twin selector, weather, critical alerts, live telemetry, automation shortcuts.
- **AI Scan** (`/plant-camera` → `/symptom-photo-checker`): take a photo of a plant, review the foliage
  assessment and follow a treat-to-recovery plan. The photo diagnosis currently returns demo
  results until a diagnosis service is connected.

Every screen requires a signed-in user. On an account's first sign-in the app creates starter zones,
plant twins and their first sensor readings, so a new account is never empty.

## Architecture

```mermaid
flowchart LR
    subgraph Device["📱 SproutFlow app (Expo Go / Android emulator)"]
        UI["Expo Router screens"]
    end

    UI -- "Sign-in" --> Auth["Firebase Authentication"]
    UI -- "Plant twins, telemetry, history, alerts" --> FS[("Cloud Firestore")]
    UI -- "Species catalogue, simulator state" --> API["SproutFlow API<br/>Node.js + SQLite · port 3001"]
    UI -- "Current weather" --> OM["Open-Meteo API"]
    API -. "Optional e-mail alerts below 20 %" .-> Mail["Gmail SMTP"]
```

- **Firestore is the shared source of truth.** Modules talk to each other through collections
  (for example, Mock Telemetry writes `mock_sensor_state`, and Auto Watering, Home and Analytics
  read it).
- **Security rules** ([`firestore.rules`](firestore.rules)) make sure each user can only read and
  write their own documents.
- **The SproutFlow API** ([`server/sproutflow-server.mjs`](server/sproutflow-server.mjs)) stores the
  species catalogue and simulator state in SQLite. It needs no external database.

## Tech stack

| Layer | Technology |
|-------|------------|
| Mobile app | Expo SDK 58, React Native 0.88, React 19, TypeScript, Expo Router (file-based routing) |
| UI | React Native SVG (charts and gauges), Expo Linear Gradient, Expo Vector Icons, Google Fonts |
| Device features | Expo Camera, Expo Location, Expo Print and Expo Sharing (report export) |
| Backend as a service | Firebase Authentication, Cloud Firestore |
| API server | Node.js (built-in `node:sqlite`), Nodemailer |
| External data | [Open-Meteo](https://open-meteo.com/) weather forecast API |

## Repository structure

```text
Plant_Automation_System1/
├── sproutflow/                  # Expo / React Native app
│   ├── src/
│   │   ├── app/                 # Expo Router routes (one file per screen)
│   │   ├── screens/             # Screen components used by the routes
│   │   ├── components/          # Shared UI: home, analytics charts, telemetry, ...
│   │   ├── analytics/           # Analytics data access, calculations and report export
│   │   ├── auth/                # Firebase auth provider and session handling
│   │   ├── data/                # Shared Firestore data contract and virtual sensor sync
│   │   ├── api/                 # Firebase, species API and HTTP clients
│   │   ├── home/                # Home screen data (alerts, weather)
│   │   └── utils/               # Diagnosis rule engine, photo helpers
│   ├── assets/                  # Icons, splash screen, images
│   └── app.json                 # Expo configuration
├── server/
│   ├── sproutflow-server.mjs    # SproutFlow API: species catalogue + simulator state
│   ├── species-api/             # Stand-alone species API and SQLite schema
│   ├── seedMyAnalytics.js       # Adds 30 days of demo history to one account
│   ├── seedAnalytics.js         # Seeds shared demo history
│   ├── accountZonesProfile.js   # Account, zone and profile helpers (Module 1)
│   └── sensorSimulator.js       # Early stand-alone IoT sensor stream
├── firestore.rules              # Firestore security rules
└── firebase.json                # Firebase CLI configuration
```

## Getting started

### Prerequisites

- **Node.js 22.13 or newer** (the API server uses Node's built-in SQLite module)
- **Android Studio** with an Android Virtual Device, or the **Expo Go** app on a phone
- A **Firebase project** with Email/Password sign-in and Cloud Firestore enabled

### 1. Clone and install

```bash
git clone https://github.com/sashikmindaka1/Plant_Automation_System1.git
cd Plant_Automation_System1

npm install                 # server and seed-script dependencies (firebase, nodemailer)
cd sproutflow
npm install                 # mobile app dependencies
```

### 2. Connect Firebase

Create `sproutflow/.env` with your Firebase web app settings
(Firebase Console → Project settings → Your apps):

```dotenv
EXPO_PUBLIC_FIREBASE_API_KEY=your-api-key
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
EXPO_PUBLIC_FIREBASE_APP_ID=your-app-id
```

Then publish the security rules, either by pasting [`firestore.rules`](firestore.rules) into
Firebase Console → Firestore Database → Rules, or from the repository root:

```bash
npx firebase-tools deploy --only firestore:rules --project your-project-id
```

> `.env` is git-ignored. Never commit real keys.

### 3. Start the API server

From the repository root:

```bash
node server/sproutflow-server.mjs
```

The server listens on `http://localhost:3001` and creates `server/species.db` with 30 seed species
on first start.

### 4. Run the app

Start the Android emulator, then:

```bash
cd sproutflow
npx expo start --android
```

The app opens in Expo Go. The app calls the API at `localhost:3001`, so forward that port from the
emulator (or a USB-connected phone) to your computer:

```bash
adb reverse tcp:3001 tcp:3001
```

Run this again whenever the emulator restarts. To use a phone over Wi-Fi instead, see
[Configuration](#configuration).

## Configuration

### App (`sproutflow/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `EXPO_PUBLIC_FIREBASE_*` (6 values) | Yes | Firebase web app settings (see [step 2](#2-connect-firebase)) |
| `EXPO_PUBLIC_SPECIES_API_URL` | No | Species API base URL. Default `http://localhost:3001/api`. For a phone on Wi-Fi use your computer's LAN address, e.g. `http://192.168.1.25:3001/api` |

Restart Expo after changing `.env` (`npx expo start -c` also clears the cache).

> The Telemetry screen syncs with the server at `localhost:3001` (`API_BASE_URL` in
> `src/screens/simulator.tsx`), so on a real phone it needs a USB connection with `adb reverse`.

### API server (environment variables)

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Port the API listens on |
| `PLANT_SPECIES_DB` | `server/species.db` | Location of the SQLite database |
| `ALERT_EMAIL_USER` | none | Gmail address that sends low-level alerts (optional) |
| `ALERT_EMAIL_PASS` | none | App password for that Gmail account (optional) |

Without the e-mail settings, alerts below 20 % are still recorded and only logged in the server console.

## Firestore data model

| Collection | Contents | Main writer → readers |
|------------|----------|-----------------------|
| `user_settings/{uid}` | Profile and settings | Module 1 |
| `zones` | Greenhouse zones (`userId`) | Module 1 |
| `users/{uid}/plants` | Plant twins; the document ID is the plant ID used everywhere | Module 3 → all |
| `mock_sensor_state/{plantId}` | Latest telemetry of each plant | Module 4 → Modules 5–8, Home |
| `sensor_reading_history` | One document per sensor reading | Telemetry, Garden, Auto Watering → Analytics |
| `watering_logs` | One document per pump run | Auto Watering, Garden, Home → Analytics |
| `watering_schedules` | Watering schedules | Module 5 |
| `health_diagnoses` | Symptom and photo check results | Module 7, AI Scan |
| `treatment_tasks` | Treatment steps for a diagnosis | Module 7, AI Scan |
| `notifications` | Alerts | Module 6 → Home |

Team collections carry an `ownerId` field, which the security rules use to keep every user's data private.

## Demo data

The Analytics screen reads the signed-in user's own history. To fill an account with 30 days of
realistic readings and pump runs, run from the repository root:

```bash
# List accounts that have plant twins
node --env-file=sproutflow/.env server/seedMyAnalytics.js

# Add 30 days of history for one account
node --env-file=sproutflow/.env server/seedMyAnalytics.js --uid <uid>

# Remove that demo history again
node --env-file=sproutflow/.env server/seedMyAnalytics.js --uid <uid> --remove
```

Seeded documents are tagged (`seedTag`), so they can be removed without touching real data. When an
account has no history yet, Analytics shows clearly labelled demo data instead of empty charts.

## Development

Run these from `sproutflow/`:

| Command | Purpose |
|---------|---------|
| `npx expo start` | Start the Metro dev server |
| `npx expo start --android` | Start and open on the Android emulator |
| `npx tsc --noEmit` | Type-check the project |
| `npx expo lint` | Lint (sets up ESLint on first run) |
| `npx expo install <package>` | Add a dependency in a version compatible with SDK 58 |

Guidelines:

- **Routing:** every file in `src/app/` is a screen (Expo Router). Keep components, hooks and
  helpers outside `src/app/`.
- **Dependencies:** always add packages with `npx expo install`, not `npm install`, so versions
  match the Expo SDK.
- **Expo Go:** only libraries bundled with Expo Go work there. A library with custom native code
  needs a development build (`npx expo run:android`).
- **Native folders:** `android/` and `ios/` are generated. Configure native behaviour in `app.json`.
- **Workflow:** each member works on their own branch and merges into `main` through a pull request.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Expo Go shows an old version of the app | Force-stop Expo Go on the emulator, or cold-boot the emulator, then reload |
| "Cannot connect to Expo CLI" | Make sure Metro is running, then run `adb reverse tcp:8081 tcp:8081` |
| Plant Library or Telemetry cannot reach the server | Start `node server/sproutflow-server.mjs` and run `adb reverse tcp:3001 tcp:3001` |
| "Missing Firebase settings" from a seed script | Run it with `--env-file=sproutflow/.env` from the repository root |
| Analytics shows "Demo data" | The account has no history yet. Use the Telemetry simulator or [seed demo data](#demo-data) |
| Firestore "permission denied" | Publish the latest [`firestore.rules`](firestore.rules) and make sure you are signed in |

## Team

SproutFlow was built by an eight-member team as a university group project. Each member owns one
module from the [Features](#features) table.

| Module | Owner |
|--------|-------|
| 1. Auth & Zones | Member 1 |
| 2. Plant Library | Member 2 |
| 3. My Garden (Plant Twins) | Member 3 |
| 4. Mock Telemetry | Member 4 |
| 5. Auto Watering | Member 5 |
| 6. Weather & Alerts | Member 6 |
| 7. Symptom Checker | Member 7 |
| 8. Analytics & Reports, Home, AI Scan | Member 8 |
