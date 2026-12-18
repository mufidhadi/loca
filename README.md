# loca

**loca** — a private, 100% on-device personal finance tracker for Android built with React Native and [Cactus](https://github.com/cactus-compute/cactus) (Needle 3 · Mirage · Whistle ID). No account, no cloud: every model runs locally on the phone.

## Features

- **Financial health dashboard** — savings score (0–100) from monthly income/expense, savings rate, spending control and 7-day consistency, category breakdown and weekly spending bars.
- **Notification → transaction (background)** — a `NotificationListenerService` reads notification text, checks it against a deterministic pre-filter (skips promos, OTPs and chat), normalizes rupiah formatting, runs it through the on-device **Needle 3** model (tool calling / structured extraction) and applies a **confidence threshold** before storing.
- **Confidence threshold + Approval queue** — Settings → *Ambang keyakinan* has a 0–100% slider (default 65%, presets 40/65/80%) and the option *"Catat yang di bawah ambang sebagai Need approval"*. If enabled, below-threshold captures are stored with **Need approval** status in a dedicated **Approval** tab (not counted on the dashboard) where you can **Setujui**, **Edit** (save & approve), or **Tolak** (delete after inline confirmation). If disabled, below-threshold captures are rejected and logged as `low_confidence`.
- **Duplicate notification filter** — layered dedupe prevents the same payment being recorded twice (e.g. Tokopedia + GoPay, or GoPay's two packages `com.gojek.gopay` and `com.gojek.app` posting identical text): (1) identical `pkg|content` hash within 45 s in memory, and (2) DB-level `LocaDb.findDuplicateNotification()` before insert — same `amount + kind + date` with similar merchant name or one notification's text mentioning the other's merchant within **10 minutes**, or same amount/kind across different merchants within **2 minutes**. Duplicates are skipped and logged as `duplicate_transaction` (pointing to the existing transaction id) in Settings → Riwayat notifikasi. Merchant refinement also strips generic openers ("Kamu baru aja bayar … ke TOKOPEDIA pake GoPay") so the merchant becomes `TOKOPEDIA` instead of `Kamu baru`.
- **Confidence score** — each Needle draft gets a 0–1 Loca score combining model confidence, grounded/spoken amount, transaction-direction keywords, financial-keyword pre-filter and whether the model emitted a normal function call or agreed on kind. It is shown on the review screen, in the Approval queue, and in notification test results.
- **Share image → transaction** — share a photo / screenshot from any app to `loca`; **Mirage** runs on-device OCR (`sections: ["text"]`, returning structured `string` / `bbox` / `score` lines) and Loca's parser derives `merchant`, `amount` (from TOTAL / fallback), `category` and `kind`.
- **Camera & gallery** — capture a receipt in-app or pick a screenshot from the gallery; both run the same Mirage pipeline. Launching the system camera/gallery picker does **not** trigger the PIN lock when returning.
- **Correction screen** — every Mirage/Needle/Whistle result opens a review screen where you can fix amount, merchant, category, date and note; the raw structured output JSON is visible for transparency.
- **Manual CRUD** — create, edit and delete transactions by hand. **Multi-select**: tap **Pilih** or long-press any transaction to enter selection mode, pick several items (or *Pilih semua*), then delete them in bulk with confirmation.
- **Gallery & camera pickers survive process death** — Android can kill the app process while the external camera/DocumentsUI picker is in front. `PickerBridge` persists the launch and handles `onActivityResult` in `MainActivity`, so when the picker returns to a cold-restarted app the result is kept, the lock screen is skipped once, and the image opens directly in the Review screen instead of dropping the user back at login/home.
- **Voice input (Indonesian)** — record a sentence with **Whistle ID** (specialized Indonesian Whisper model) on device → transcript → Needle extracts the transaction. Indonesian number words (`dua puluh lima ribu` → 25000) are parsed deterministically so spoken amounts are not mis-converted by the tiny model.
- **Categories** — create, edit, delete categories (icon + colour); deleting moves transactions to *Lainnya*. **Multi-select** via **Pilih**/long-press with *Pilih semua* and bulk delete (transactions of deleted categories move atomically to the remaining fallback category: *Lainnya* when available, otherwise the first remaining category). Tap any category to open **Detail Kategori**: totals (expense/income), this-month net, average, largest transaction, share of total spending/income with a progress bar, kind filter chips (when a category has both), and the category's transactions grouped by month with monthly subtotals. Statistics and monthly groups update live from the local DB.
- **Security** — 6-digit PIN (PBKDF2-HMAC-SHA256, salted) and optional biometric unlock (Android `BiometricPrompt`); the app re-locks when sent to background (except while an in-app camera/gallery picker is open).
- **Model manager** — download / delete the three on-device models (`needle3.cact`, `mirage.cact`, `whistle-id-v6-soup50.cact`) with progress and SHA-256 verification.
- **Hero UI Native + Uniwind** design system, dark theme forced via `Uniwind.setTheme('dark')`, portrait-locked, **lucide-react-native** icons, and smooth **timing-based** transitions (Reanimated 4, no spring/bounce): floating action button → add sheet, animated health ring, animated weekly bars, layout transitions on chips/cards, fade/slide screen transitions, pulsing voice capture rings.

## Architecture diagrams

- [Input dari Notifikasi](docs/diagrams/diagram-1-notifikasi.png) — listener → prefilter → Needle 3 → grounding & skor → threshold → SQLite / tab Approval
- [Input dari Foto](docs/diagrams/diagram-2-foto.png) — share sheet / kamera / galeri → PickerBridge → Mirage OCR → parser struk → Review → SQLite
- [Input via Suara](docs/diagrams/diagram-3-suara.png) — AudioRecord → Whistle ID → Needle 3 → parser angka ucapan → Review → SQLite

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
  ├─ LocaDb       — SQLite v3: transactions (status approved/pending, confidence), categories, notification_log
  ├─ LocaSettings — SharedPreferences: approval threshold (default 0.65) + allow-below-threshold flag
  ├─ LocaExtract  — Needle/Mirage/Whistle normalizers, grounded-amount selection, spoken-number parser, confidence score
  ├─ LocaNotificationListenerService — background notification → pre-filter → Needle → threshold gate → DB (approved/pending/rejected)
  ├─ ShareHandler — ACTION_SEND image/* + debug deep links (loca://debug/...) → cache → JS flow
  ├─ PickerBridge — camera/gallery launch + MainActivity.onActivityResult handling (survives process death: persisted result, one-time unlock skip)
  ├─ LocaModule   — models, inference, DB (incl. bulk deleteTransactions/deleteCategories), voice (AudioRecord), approval settings, security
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

## Testing debug hooks (local only)

For manual verification without external apps/microphone, the app accepts local `loca://debug/...` deep links:

```bash
# Run an image through Mirage from a path readable by the app (e.g. app cache)
adb shell am start -a android.intent.action.VIEW \
  -d 'loca://debug/image?path=%2Fdata%2Fuser%2F0%2Fcom.mufid.loca%2Fcache%2Fstruk.png' \
  -n com.mufid.loca/.MainActivity

# Run a 16 kHz mono 16-bit WAV through Whistle ID → Needle → Review
adb shell am start -a android.intent.action.VIEW \
  -d 'loca://debug/voice?path=%2Fdata%2Fuser%2F0%2Fcom.mufid.loca%2Fcache%2Fvoice.wav' \
  -n com.mufid.loca/.MainActivity

# Simulate a notification through the same handler as the background listener
adb shell am start -a android.intent.action.VIEW \
  -d 'loca://debug/notify?title=BCA%20Mobile&text=Pembayaran%20Rp%2025.000%20ke%20Kopi%20Kenangan%20berhasil.' \
  -n com.mufid.loca/.MainActivity
```

The in-app **Atur → Notifikasi keuangan → Tes notifikasi** button also runs `simulateNotification()` synchronously and shows the resulting status (score vs threshold, `processed`, `needs_approval`, or `low_confidence`).

## Notes

- The in-app model download needs internet once; inference never does.
- Notification transactions pass the threshold gate (auto-approved when score ≥ threshold; otherwise *Need approval* or rejected depending on the setting). Image/voice results always go through the correction screen first and are saved as approved when you confirm.
- `notify` debug links and simulated notifications use the same code path as the real `NotificationListenerService`.
- If the app process is killed while the gallery/camera picker is open, `loca_prefs` stores `picker_result_json` + `picker_return_unlock`; on the next JS start `Gate` consumes the unlock flag and `Shell` picks `getPendingPickerImage()` and opens Review for that image.
- JNI built for `arm64-v8a` only. Verified on Android 15 (Moto g45 5G) and Android 9 (Sony 701SO, API 28).
