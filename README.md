# Samaya Patrika Android App

React/Vite news app packaged for Android with Capacitor. This repository includes the complete Android/Gradle project needed to build the user APK.

## Requirements

- Node.js 20 or newer
- JDK 21
- Android Studio with Android SDK installed

## Build the user APK

1. Copy `.env.example` to `.env.user` and set `VITE_NEWS_API_BASE_URL` to the deployed backend URL.
2. Install dependencies:

   ```powershell
   npm install
   ```

3. Build and sync the user app into Android:

   ```powershell
   npm run cap:sync-user
   ```

4. Build a debug APK:

   ```powershell
   cd android
   .\gradlew.bat assembleUserDebug
   ```

The debug APK will be created under `android/app/build/outputs/apk/user/debug/`.

For a signed release APK or AAB, create your own keystore locally and configure signing in Android Studio. Never commit keystores, passwords, `.env.user`, or `local.properties`.

## Free GitHub updates

Signed APK releases are built from version tags and published to the public `spsi07475-boop/Samay-Patrika-Releases` repository. Configure these source-repository secrets once: `KEYSTORE_BASE64`, `STORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`, and `RELEASES_TOKEN`. The release token needs Contents read/write access only to `Samay-Patrika-Releases`. Every release must use the same keystore.

To publish an update, increase `version` in `package.json`, increase `versionCode` and update `versionName` in `android/app/build.gradle`, merge the change to `main`, then create and push the matching tag (for example `v1.3.2`). GitHub Actions builds, verifies, and attaches `samaya-patrika-user.apk` to the release. Installed users can check Settings > App updates and Android will ask them to confirm installation.

## Android Studio alternative

After `npm run cap:sync-user`, run `npm run cap:open`, select the `user` build variant, and use **Build > Build APK(s)**.
