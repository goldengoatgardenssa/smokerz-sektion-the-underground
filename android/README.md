# Android package

`app-release-signed.apk` is a Trusted Web Activity shell around the live game
(`https://goldengoatgardenssa.github.io/smokerz-sektion-the-underground/`).
Install it with `adb install app-release-signed.apk` or by opening the file on the phone
(allow "install unknown apps" for the file manager).

- package: `io.github.goldengoatgardenssa.underground`
- versionName 1.0.1 · versionCode 2 · minSdk 24 · targetSdk 36
- signing key: `../android.keystore`, alias `android` (password `smokerz123` — keep it, updates need the same key)
- digital asset links: `frontend/pwa/assetlinks.json` → served from `/.well-known/assetlinks.json`,
  so the installed app runs fullscreen with no address bar
- published copy: `releases/smokerz-1.0.1.apk` → `downloads/smokerz.apk`

Rebuild after a version bump:

```
export JAVA_HOME=~/tools/jdk-17.0.21.1+2 ANDROID_HOME=~/tools/android-sdk
cd android && npx @bubblewrap/cli build
cp app-release-signed.apk ../releases/smokerz-<version>.apk
```

The web build keeps working without it; the APK only wraps the same URL.
