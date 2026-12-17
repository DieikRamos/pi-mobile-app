#!/usr/bin/env bash
# Build the native Android debug APK (Capacitor shell around the PWA).
# Requires: Android SDK (platform 35), JDK 21, Gradle wrapper cache or network.
set -euo pipefail
cd "$(dirname "$0")/.."

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
if [ -z "${JAVA_HOME:-}" ] && [ -d "$HOME/.local/share/jdk21" ]; then
  export JAVA_HOME="$HOME/.local/share/jdk21"
fi
if [ -z "${JAVA_HOME:-}" ]; then
  echo "JAVA_HOME não definido (Capacitor 7 precisa de JDK 21)." >&2
  exit 1
fi

echo "▶ ícones Android"
node scripts/gen-android-icons.mjs
echo "▶ build web"
npm --prefix web run build
echo "▶ cap sync"
(cd native && npx cap sync android)
echo "▶ gradle assembleDebug"
(cd native/android && ./gradlew assembleDebug --console=plain)
mkdir -p dist
cp native/android/app/build/outputs/apk/debug/app-debug.apk dist/pi-mobile-debug.apk
echo "✅ APK: dist/pi-mobile-debug.apk"
