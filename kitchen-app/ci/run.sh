#!/bin/bash
# runs inside the emulator step
set -x
R=$GITHUB_WORKSPACE; OUT=$R/out; A=$R/apk; CI=$R/kitchen-app/ci; PKG=online.cohenfamily.shalat; SVC=$PKG/$PKG.RemoteService
for p in ro.build.version.release ro.product.model ro.build.characteristics; do adb shell getprop $p | tee -a $OUT/device.txt; done
adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0; adb shell settings put global cached_apps_freezer disabled
for f in $A/de.ozerov.fully.apk $A/com.netflix.ninja.apk $A/com.applicaster.il.ch1.apk; do adb install -r $f; done
adb shell appops set de.ozerov.fully GET_USAGE_STATS allow; adb shell appops set de.ozerov.fully SYSTEM_ALERT_WINDOW allow; adb shell appops set com.applicaster.il.ch1 SYSTEM_ALERT_WINDOW allow
turn_on() { adb shell settings put secure enabled_accessibility_services $SVC; adb shell settings put secure accessibility_enabled 1; sleep 2; }

# 1. the kiosk, the channels and the update: a test copy of the app that reads the stand-in pages from this computer
mkdir -p $A/web && cp -r $CI/live/* $R/kitchen-app/live.js $A/web/ && cp $A/shalat5.apk $A/web/ && echo "{\"v\":5,\"apk\":\"shalat5.apk\",\"sha256\":\"$(sha256sum $A/shalat5.apk | cut -d' ' -f1)\"}" > $A/web/version.json
(cd $A/web && python3 -m http.server 8123 > /dev/null 2>&1) & W1=$!; (cd $A/web && python3 -m http.server 8124 > /dev/null 2>&1) & W2=$!
adb reverse tcp:8123 tcp:8123; adb reverse tcp:8124 tcp:8124
adb install -r $A/shalat.apk; adb shell appops set $PKG REQUEST_INSTALL_PACKAGES allow; turn_on
export WEBDIR=$A/web
[ -n "$ONLYUPDATE" ] || { node $CI/kiosk.mjs $R/kitchen-test/index.html $OUT kiosk.txt; echo "exit $?" >> $OUT/kiosk.txt; cp $CI/live/live.json $A/web/; }
node $CI/update.mjs $R/kitchen-test/index.html $OUT update.txt; echo "exit $?" >> $OUT/update.txt
adb logcat -d | grep -E "AndroidRuntime|chromium|DUMMY|E .*shalat" | tail -200 > $OUT/logcat-kiosk.txt; adb logcat -b crash -c
kill $W1 $W2; [ -z "$ONLYUPDATE" ] || exit 0; adb uninstall $PKG; adb shell am force-stop de.ozerov.fully; adb shell settings delete secure enabled_accessibility_services

# 2. the real files: the version that is on the stick today (3), the new one over it, and the phone page
adb install -r $CI/old/shalat-v3.apk; adb shell appops set $PKG REQUEST_INSTALL_PACKAGES allow; turn_on; adb shell am start -W -n $PKG/.MainActivity; sleep 7
(cd $R && python3 -m http.server 8130 > /dev/null 2>&1) & W3=$!
[ -n "$PAGE" ] || export PAGE=http://127.0.0.1:8130/kitchen-test/
APK=$R/kitchen-app/shalat.apk node $CI/phone.mjs $R/kitchen-test/index.html $OUT; echo "exit $?" >> $OUT/result.txt
kill $W3; adb logcat -d | grep -E "AndroidRuntime|E .*shalat" | tail -60 > $OUT/logcat.txt
true
