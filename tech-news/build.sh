#!/usr/bin/env bash
# Baut die APK ohne Gradle, nur mit den Android-SDK-Werkzeugen.
set -euo pipefail
cd "$(dirname "$0")"
VC=${1:-1}; VN="1.0.$VC"
BT=$(ls -d "$ANDROID_HOME"/build-tools/3[5-9].* | grep -v rc | sort -V | tail -1)
PF=$(ls -d "$ANDROID_HOME"/platforms/android-3[5-9]* | sort -V | head -1)/android.jar
echo "Werkzeuge: $BT  Plattform: $PF"
rm -rf out; mkdir -p out/classes out/dex
"$BT/aapt2" compile --dir app/res -o out/res.zip
"$BT/aapt2" link -o out/base.apk -I "$PF" --manifest app/AndroidManifest.xml -A app/assets \
  --min-sdk-version 26 --target-sdk-version 35 --version-code "$VC" --version-name "$VN" out/res.zip
javac -Xlint:-options -encoding UTF-8 -source 17 -target 17 -classpath "$PF" -d out/classes $(find app/src -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$PF" --output out/dex $(find out/classes -name '*.class')
(cd out/dex && zip -q ../base.apk classes.dex)
"$BT/zipalign" -f 4 out/base.apk out/aligned.apk
"$BT/apksigner" sign --ks test.keystore --ks-pass pass:android --key-pass pass:android --out out/Tech-Ticker.apk out/aligned.apk
"$BT/apksigner" verify --verbose --print-certs out/Tech-Ticker.apk
"$BT/aapt2" dump badging out/Tech-Ticker.apk | head -12
