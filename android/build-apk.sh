#!/usr/bin/env bash
# Build a debug-signed APK of Shahan Charge without Gradle.
# Requirements: JDK 17, Android SDK platform 34 + build-tools 34.
# Env: JAVA_HOME, ANDROID_HOME (defaults below), WEB_DIR (folder with the
# web app files; defaults to the parent folder, i.e. the repo root).
set -euo pipefail
cd "$(dirname "$0")"

export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/android-tools/jdk}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/android-tools/sdk}"
WEB_DIR="${WEB_DIR:-..}"
OUT="${OUT:-$PWD/shahan-charge.apk}"
BT="$ANDROID_HOME/build-tools/34.0.0"
ANDROID_JAR="$ANDROID_HOME/platforms/android-34/android.jar"
export PATH="$JAVA_HOME/bin:$PATH"

BUILD=build
rm -rf "$BUILD"
mkdir -p "$BUILD/assets/www" "$BUILD/classes" "$BUILD/dex"

# Web assets (offline app) into assets/www
for f in index.html styles.css app.js logic.js manifest.json service-worker.js \
         icon-192.png icon-512.png apple-touch-icon.png shahan-logo.png; do
  [ -f "$WEB_DIR/$f" ] && cp "$WEB_DIR/$f" "$BUILD/assets/www/"
done

# Launcher icon comes from the web assets (binary, not stored in git here)
mkdir -p app/src/main/res/mipmap-xxxhdpi
[ -f app/src/main/res/mipmap-xxxhdpi/ic_launcher.png ] || \
  cp "$WEB_DIR/icon-512.png" app/src/main/res/mipmap-xxxhdpi/ic_launcher.png

# Compile resources + link APK skeleton
"$BT/aapt2" compile --dir app/src/main/res -o "$BUILD/res.zip"
"$BT/aapt2" link -o "$BUILD/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest app/src/main/AndroidManifest.xml \
  -A "$BUILD/assets" \
  --version-code 1 --version-name 1.0 \
  "$BUILD/res.zip"

# Compile Java and dex it
javac -encoding UTF-8 -source 17 -target 17 -cp "$ANDROID_JAR" -d "$BUILD/classes" \
  app/src/main/java/com/cuttlas67/shahancharge/MainActivity.java
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')

# Add classes.dex, align, sign with a debug key
cd "$BUILD/dex" && zip -q ../unsigned.apk classes.dex && cd ../..
"$BT/zipalign" -f 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"
if [ ! -f debug.keystore ]; then
  keytool -genkeypair -keystore debug.keystore -storepass android -keypass android \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks debug.keystore --ks-pass pass:android \
  --key-pass pass:android --out "$OUT" "$BUILD/aligned.apk"
"$BT/apksigner" verify "$OUT"
echo "APK built: $OUT"
ls -lh "$OUT"
