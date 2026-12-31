# Android app

The Android app is a Capacitor WebView wrapper around the existing Offorodo Space deployment. It uses the same Cloudflare Worker API and D1 database as the website; it does not create a second account or backend.

## Generate the Android project

From the repository root, with Node 22+, Java and Android Studio/SDK installed:

```sh
npm install @capacitor/core @capacitor/android
npm install --save-dev @capacitor/cli
npx cap add android
npx cap sync android
npx cap open android
```

Build a debug APK in Android Studio, or run:

```sh
cd android && ./gradlew assembleDebug
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

## Offline behavior

- Notes and vault metadata are cached in IndexedDB. Create, edit, rename and delete operations are queued and sent to the existing API when connectivity returns.
- The web app shell and previously visited routes are cached by the service worker. Open the app online at least once and visit Notes before relying on offline access.
- Existing browser preferences (theme, compact navigation, note pins and colours) remain local to the device.
- Projects, Gallery, Files, account/security settings and other server-backed areas still require internet.
- The wrapper uses the production website URL, so app updates are delivered by the website deployment. The website itself remains unchanged for normal browser users.

## Important

This first Android wrapper uses the WebView's persistent site storage. It does not yet use native SQLite or Android Keystore-backed credential storage. Offline notes are device-local IndexedDB data, not an encrypted native database. Do not treat this as a substitute for device encryption or a tested backup. The offline sign-in marker only permits opening the cached shell; it does not grant API access. The API must still validate the server session for online actions.
