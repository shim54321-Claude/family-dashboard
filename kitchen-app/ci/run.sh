#!/bin/bash
# runs inside the emulator step
set -x
R=$GITHUB_WORKSPACE; OUT=$R/out; A=$R/apk; PKG=online.cohenfamily.shalat
for p in ro.build.version.release ro.product.model ro.build.characteristics; do adb shell getprop $p | tee -a $OUT/device.txt; done
adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0
for f in $A/de.ozerov.fully.apk $A/com.netflix.ninja.apk $A/com.applicaster.il.ch1.apk $R/kitchen-app/shalat.apk; do adb install -r $f; done
adb shell am start -W -n $PKG/.MainActivity; sleep 4; adb exec-out screencap -p > $OUT/0-off.png
adb shell input keyevent DPAD_CENTER; sleep 4; python3 $R/kitchen-app/ci/manual.py $OUT
adb shell settings put secure enabled_accessibility_services null; adb shell settings delete secure enabled_accessibility_services; sleep 2; adb shell am force-stop com.android.tv.settings
adb shell settings put secure enabled_accessibility_services $PKG/$PKG.RemoteService; adb shell settings put secure accessibility_enabled 1; sleep 2
adb shell am start -W -n $PKG/.MainActivity; sleep 7
(cd $R && python3 -m http.server 8123 > /dev/null 2>&1) & WEB=$!
node $R/kitchen-app/ci/phone.mjs $R/kitchen-test/index.html $OUT; echo "exit $?" >> $OUT/result.txt
kill $WEB; adb logcat -d | grep -E "AndroidRuntime|E .*shalat" | tail -60 > $OUT/logcat.txt
true
