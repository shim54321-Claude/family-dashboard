#!/bin/bash
# Builds shalat.apk with the Android tools of Ubuntu: aapt, dalvik-exchange, zipalign, apksigner, libandroid-23-java.
# usage: build.sh <page with the board's public key> <keystore> <password> <output.apk>
# for tests only: BASE=http://127.0.0.1:8123/ (where live.json, live.js and version.json are read from), CODE=3 (a pretend newer version)
set -euo pipefail
PAGE=$(realpath -e "$1"); KS=$(realpath -e "$2"); PASS=$3; OUT=$(realpath -m "$4")
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
KEY=$(sed -n "s/^const SUPA_KEY='\([A-Za-z0-9._-]*\)'.*/\1/p" "$PAGE"); [ -n "$KEY" ]
mkdir -p "$W/src" "$W/gen" "$W/classes"
cp -r src/. "$W/src/"
sed -i "s/@APIKEY@/$KEY/; s#@BASE@#${BASE:-https://g.cohen-family.online/kitchen-app/}#" "$W/src/online/cohenfamily/shalat/Store.java"
mkdir -p "$W/stubs" && javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d "$W/stubs" $(find stubs -name '*.java') 2>/dev/null
cp AndroidManifest.xml "$W/AndroidManifest.xml"
# a test build reads its files from the computer next to it, over plain http
case "${BASE:-}" in http:*) sed -i 's/usesCleartextTraffic="false"/usesCleartextTraffic="true"/' "$W/AndroidManifest.xml";; esac
[ -z "${CODE:-}" ] || sed -i "s/versionCode=\"[0-9]*\"/versionCode=\"$CODE\"/" "$W/AndroidManifest.xml"
[ -z "${CODE:-}" ] || sed -i "s/int VERSION = [0-9]*;/int VERSION = $CODE;/" "$W/src/online/cohenfamily/shalat/RemoteService.java"
aapt package -f -m -J "$W/gen" -M "$W/AndroidManifest.xml" -S res -I "$JAR" -F "$W/raw.apk"
javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath "$JAR" -classpath "$W/stubs" -d "$W/classes" $(find "$W/src" "$W/gen" -name '*.java') 2>&1 | grep -v "^warning\|^Note\|warnings\?$" || true
[ -f "$W/classes/online/cohenfamily/shalat/RemoteService.class" ]
dalvik-exchange --dex --min-sdk-version=26 --output="$W/classes.dex" "$W/classes"
(cd "$W" && aapt add raw.apk classes.dex > /dev/null)
zipalign -f 4 "$W/raw.apk" "$W/aligned.apk"
apksigner sign --ks "$KS" --ks-pass "pass:$PASS" --min-sdk-version 26 --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out "$OUT" "$W/aligned.apk"
rm -f "$OUT.idsig"
apksigner verify --min-sdk-version 26 "$OUT" && ls -l "$OUT" | awk '{print $5" bytes"}'
