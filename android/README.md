# Android shell

WebView wrapper so the game installs as an app. It loads `GAME_URL` from `app/build.gradle`.

1. Install Android Studio (or the command-line SDK) with JDK 17.
2. `cd android && ./gradlew assembleDebug` — the APK lands in `app/build/outputs/apk/debug/`.
3. Set `GAME_URL` to your deployment before building a release.

The wrapper stores nothing itself: saves live in the web client's storage, so the same profile carries between the app and the browser.
