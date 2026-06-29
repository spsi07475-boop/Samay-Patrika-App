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

## Android Studio alternative

After `npm run cap:sync-user`, run `npm run cap:open`, select the `user` build variant, and use **Build > Build APK(s)**.
