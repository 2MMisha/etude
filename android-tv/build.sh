#!/bin/sh
# Builds etude-display.apk with the Android SDK tools only (no Gradle).
# Needs Android Studio (for its JDK and SDK). The signing key stays on this Mac (gitignored):
# keep android-tv/release.keystore - updates must be signed with the same key.
set -e
cd "$(dirname "$0")"
SDK="$HOME/Library/Android/sdk"
BT="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-35/android.jar"
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export PATH="$JAVA_HOME/bin:$PATH"

rm -rf build && mkdir -p build/classes build/dex
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/base.apk -I "$JAR" --manifest AndroidManifest.xml build/res.zip
javac -source 8 -target 8 -Xlint:-options -classpath "$JAR" -d build/classes $(find src -name '*.java')
"$BT/d8" --lib "$JAR" --min-api 26 --output build/dex $(find build/classes -name '*.class')
cp build/base.apk build/unsigned.apk
(cd build/dex && zip -q ../unsigned.apk classes.dex)
"$BT/zipalign" -f 4 build/unsigned.apk build/aligned.apk

if [ ! -f release.keystore ]; then
  keytool -genkeypair -keystore release.keystore -storepass etudetv -keypass etudetv \
    -alias etude -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=ETUDE Display"
fi
"$BT/apksigner" sign --ks release.keystore --ks-pass pass:etudetv --out etude-display.apk build/aligned.apk
echo "Built android-tv/etude-display.apk"
