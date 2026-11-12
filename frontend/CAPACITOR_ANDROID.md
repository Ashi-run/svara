# SVARA Android app

The Android app is a Capacitor wrapper around the existing React/Vite
application. The speech model remains on the FastAPI backend; it is not bundled
inside the APK.

## Prerequisites

Install these on the development machine:

- Node.js 20 or newer
- Android Studio
- Android SDK Platform 35 or newer
- Android SDK Build-Tools
- JDK 17

After installing Android Studio, open **SDK Manager** and ensure the Android
SDK and platform tools are installed. Open **Device Manager** to create an
emulator, or enable USB debugging on a physical Android phone.

## Configure the backend

Copy `.env.example` to `.env.local` and replace the value with the public HTTPS
URL of the deployed FastAPI service:

```text
VITE_API_URL=https://api.example.com
```

An installed app must not use `http://localhost:8000`; that address refers to
the Android device itself. The backend must allow the app's requests through
CORS and must expose `/health` and `/api/transcribe`.

## Generate the Android project

From `frontend/`:

```bash
npm install
npx cap add android
npm run cap:sync
```

`android/` is generated source. Commit it after reviewing the generated
Gradle project so Android Studio and CI can reproduce the build.

## Run on a device or emulator

```bash
npm run cap:run:android
```

Alternatively:

```bash
npm run cap:sync
npx cap open android
```

Then select an emulator or connected device in Android Studio and press Run.

The generated manifest declares internet, microphone, and optional camera
permissions. Android will still show runtime permission prompts when the web
app first requests microphone or camera access; accept them before recording.

## Build a distributable package

For a debug APK:

```bash
npm run cap:sync
cd android
.\gradlew.bat assembleDebug
```

The APK is written under `android/app/build/outputs/apk/debug/`.

For Google Play, create a signed Android App Bundle (`.aab`) in Android
Studio. Keep the signing keystore private and back it up securely.

## Important limitations

- The APK shell can be built without model weights, but transcription requires
  a reachable, ready FastAPI server.
- `/api/tts` and reconstruction audio are still documented stubs in the
  backend; the native wrapper does not change that behavior.
- Offline recording storage works locally, but queued recordings still need a
  completed upload/sync implementation before this is a production clinical
  application.
