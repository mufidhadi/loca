# loca

**loca** — a private, 100% on-device personal finance tracker for Android built with React Native and [Cactus](https://github.com/cactus-compute/cactus) (Needle 3 · Mirage · Whistle ID). No account, no cloud: every model runs locally on the phone.

## Features

- **Financial health dashboard** — savings score (0–100) from monthly income/expense, savings rate, spending control and 7-day consistency, category breakdown and weekly spending bars.
- **Notification → transaction (background)** — a `NotificationListenerService` reads notification text, runs it through the on-device **Needle 3** model (tool calling / structured extraction) and inserts the extracted transaction into the local SQLite database.
- **Share image → transaction** — share a photo / screenshot from any app to `loca`; **Mirage** reads it and fills a structured receipt form (`merchant`, `amount`, `category`, `kind`), which becomes a transaction after you review it.
- **Camera** — capture a receipt in-app; Mirage extracts it into the same structured form.
- **Correction screen** — every Mirage/Needle/Whistle result opens a review screen where you can fix amount, merchant, category, date and note; the raw structured output JSON is visible for transparency.
- **Manual CRUD** — create, edit and delete transactions by hand.
- **Voice input (Indonesian)** — record a sentence with **Whistle ID** (specialized Indonesian Whisper model) on device → transcript → Needle extracts the transaction.
- **Categories** — create, edit, delete categories (icon + colour); deleting moves transactions to *Lainnya*.
- **Security** — 6-digit PIN (PBKDF2-HMAC-SHA256, salted) and optional biometric unlock (Android `BiometricPrompt`); the app re-locks when sent to background.
- **Model manager** — download / delete the three on-device models (`needle3.cact`, `mirage.cact`, `whistle-id-v6-soup50.cact`) with progress and SHA-256 verification.
- **Hero UI Native + Uniwind** design system, dark theme, many morphing transitions (Reanimated 4): floating action button → add sheet, animated health ring, animated weekly bars, layout transitions on chips/cards, screen fade/zoom transitions, pulsing voice capture rings.

## App identity

- App name: **loca**
- Android package: `com.mufid.loca`
- React Native 0.87.1 (New Architecture, Hermes), Hero UI Native 1.1.2, Uniwind 1.14, Reanimated 4.8
- Cactus 4.2.2 runtime (`libcactus.a`, android-arm64) via a small JNI bridge (`cactus_jni.cpp`)

## Models (downloaded in-app, verified by SHA-256)

| Model | File | Size | Source |
|---|---|---|---|
| Needle 3 (text / tool calling) | `needle3.cact` | 35.3 MB | `Cactus-Compute/needle3` (pinned revision) |
| Mirage (vision + structured forms) | `mirage.cact` | 21.6 MB | `Cactus-Compute/mirage` (pinned revision) |
| Whistle ID (speech, Indonesian) | `whistle-id-v6-soup50.cact` | 29.3 MB | this repo, release `models-v1` |

Models live in the app's private storage `files/models/`; nothing leaves the device.

## Architecture

```
UI (React Native + Hero UI Native + Uniwind + Reanimated)
  │  NativeModules.Loca (single bridge module)
  ▼
Kotlin layer (com.mufid.loca)
  ├─ CactusEngine — process-wide, synchronized Cactus runtime (Needle / Mirage / Whistle)
  ├─ LocaModels   — model catalog + download / SHA-256 verification
  ├─ LocaDb       — SQLite: transactions, categories, notification_log
  ├─ LocaExtract  — normalizes Needle / Mirage / Whistle structured output into drafts
  ├─ LocaNotificationListenerService — background notification → Needle → DB
  ├─ ShareHandler — ACTION_SEND image/* → cache → JS review flow
  ├─ LocaModule   — models, inference, DB, voice (AudioRecord), camera/gallery, security
  └─ cactus_jni.cpp — JNI bridge to libcactus.a (cactus_load / cactus_init / cactus_complete / cactus_describe / cactus_transcribe)
```

## Build

Requirements: Node 22, Yarn 1, JDK 21, Android SDK 35+, NDK 27.1, CMake 3.22.1.

```bash
yarn install
cd android && ./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Grant notification access from **Pengaturan → Notifikasi keuangan → Buka izin notifikasi** to let the background listener read notifications.

## Notes

- The in-app model download needs internet once; inference never does.
- `notifications` extracted transactions are inserted directly; image/voice results always go through the correction screen first.
- JNI built for `arm64-v8a` only.
