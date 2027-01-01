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

## Getting an APK

The `Android APK` workflow builds on every push to `main` that touches the Android files, and can be run by hand from the Actions tab. Download the `Offorodo-Space-Android-APK` artifact and install `app-debug.apk`.

### Keep one signing key

Android only installs an update over an app signed with the same key. Create a key once, keep a copy somewhere safe, and save it as a repository secret. Never commit it.

```sh
keytool -genkeypair -v -keystore debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Offorodo Space"
base64 -w0 debug.keystore | gh secret set ANDROID_DEBUG_KEYSTORE_BASE64
```

Before replacing an app signed with a different key, open it online and let Notes finish syncing: uninstalling deletes what is stored on the device.

## Android Back

Back closes an open dialog or menu, then returns to the previous screen, then to the dashboard. It never exits from the dashboard.

## Offline behavior

- Notes and vault metadata are cached in IndexedDB. Create, edit, rename and delete operations are queued and sent to the existing API when connectivity returns.
- After sign-in the service worker stores Dashboard, Notes, Bookmarks and Reading. Open each vault online once before relying on it offline.
- Queued changes are sent from any screen after reconnecting. A title already in use gets an "(offline copy)" suffix; an edit to a note deleted elsewhere recreates it. For the same note edited in two places, the last sync wins.
- Reading: unarchived articles (up to 150) download while online and open offline. Reading places saved offline are sent later. Highlights, likes and archiving need a connection.
- Bookmarks are stored on the server and need a connection.
- The app reopens on the last page, scroll position and open note.
- Existing browser preferences (theme, compact navigation, note pins and colours) remain local to the device.
- Projects, Gallery, Files, account/security settings and other server-backed areas still require internet.
- The wrapper uses the production website URL, so app updates are delivered by the website deployment. The website itself remains unchanged for normal browser users.

## Important

This first Android wrapper uses the WebView's persistent site storage. It does not yet use native SQLite or Android Keystore-backed credential storage. Offline notes are device-local IndexedDB data, not an encrypted native database. Do not treat this as a substitute for device encryption or a tested backup. The offline sign-in marker only permits opening the cached shell; it does not grant API access. The API must still validate the server session for online actions.

## Native additions

`android-config/apply.py` adds these to the generated project:

- **Share targets:** "Save to Note", "Save to Bookmarks" and "Save to Reading", all in the one APK, using the WebView's sign-in. With no link, Bookmarks and Reading save a note. Some phones group the three under one Offorodo icon; tap it to choose.
- **Save to Note:** in the menu on selected text. Saves to the first vault, titled with the first three words.
- **Waiting links:** a link that cannot be saved is kept on the device and retried when the app is open or the next link is shared. If a save succeeds but the reply is lost, a retried bookmark can appear twice.
