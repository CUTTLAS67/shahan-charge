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


# Launcher icons from the original Shahan logo (repo root icon-512.png)
if [ -f "$WEB_DIR/icon-512.png" ] && python3 -c "import PIL" 2>/dev/null; then
  WEB_DIR="$WEB_DIR" python3 - <<'PYEOF'
from PIL import Image
import os
src = Image.open(os.path.join(os.environ['WEB_DIR'],'icon-512.png')).convert('RGB')
base = 'app/src/main/res'
try:
    import numpy as np
    arr=np.array(src.convert('L')); ys,xs=np.where(arr>40)
    logo=src.crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1))
    la=np.array(logo.convert('L')); rgba=np.zeros((la.shape[0],la.shape[1],4),dtype=np.uint8)
    rgba[...,0]=255; rgba[...,1]=255; rgba[...,2]=255
    rgba[...,3]=np.clip((la.astype(int)-40)*255//215,0,255).astype(np.uint8)
    logo_rgba=Image.fromarray(rgba,'RGBA')
    # Legacy icons: black canvas, logo zoomed out to ~64% width so it
    # fits fully inside the icon with padding on all sides.
    for density, size in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
        d=os.path.join(base,f'mipmap-{density}'); os.makedirs(d,exist_ok=True)
        canvas=Image.new('RGBA',(size,size),(0,0,0,255))
        w=int(size*0.64); h=int(logo_rgba.height*w/logo_rgba.width)
        canvas.alpha_composite(logo_rgba.resize((w,h),Image.LANCZOS),((size-w)//2,(size-h)//2))
        canvas.convert('RGB').save(os.path.join(d,'ic_launcher.png'))
        canvas.convert('RGB').save(os.path.join(d,'ic_launcher_round.png'))
    # Adaptive foreground: launchers crop the outer ~1/6 of the 108dp
    # canvas, so keep the logo at ~44% width (~66% of the visible area)
    # to guarantee the full logo shows inside circle/squircle masks.
    for density,size in [('mdpi',108),('hdpi',162),('xhdpi',216),('xxhdpi',324),('xxxhdpi',432)]:
        d=os.path.join(base,f'mipmap-{density}')
        canvas=Image.new('RGBA',(size,size),(0,0,0,0))
        w=int(size*0.44); h=int(logo_rgba.height*w/logo_rgba.width)
        canvas.alpha_composite(logo_rgba.resize((w,h),Image.LANCZOS),((size-w)//2,(size-h)//2))
        canvas.save(os.path.join(d,'ic_launcher_foreground.png'))
except ImportError:
    for density, size in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
        d=os.path.join(base,f'mipmap-{density}'); os.makedirs(d,exist_ok=True)
        src.resize((size,size),Image.LANCZOS).save(os.path.join(d,'ic_launcher.png'))
        src.resize((size,size),Image.LANCZOS).save(os.path.join(d,'ic_launcher_round.png'))
PYEOF
fi

# Compile resources + link APK skeleton
"$BT/aapt2" compile --dir app/src/main/res -o "$BUILD/res.zip"
"$BT/aapt2" link -o "$BUILD/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest app/src/main/AndroidManifest.xml \
  -A "$BUILD/assets" \
  --version-code 2 --version-name 1.1 \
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
