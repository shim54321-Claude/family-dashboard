#!/bin/bash
# runs inside the emulator step
set -x
OUT=$GITHUB_WORKSPACE/out; A=$GITHUB_WORKSPACE/apk; PKG=online.cohenfamily.shalat
adb root; adb wait-for-device; sleep 3
adb shell getprop ro.build.version.release | tee $OUT/device.txt; adb shell getprop ro.product.model | tee -a $OUT/device.txt; adb shell getprop ro.build.characteristics | tee -a $OUT/device.txt
adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0
for f in $A/de.ozerov.fully.apk $A/com.netflix.ninja.apk $A/com.applicaster.il.ch1.apk $A/shalat.apk; do adb install -r $f; done
adb shell am start -W -n $PKG/.MainActivity; sleep 4; adb exec-out screencap -p > $OUT/0-off.png
adb shell input keyevent DPAD_CENTER; sleep 5; adb exec-out screencap -p > $OUT/0b-settings.png; adb shell dumpsys window | grep mCurrentFocus | tee -a $OUT/device.txt; adb shell input keyevent BACK; sleep 1
adb shell settings put secure enabled_accessibility_services $PKG/$PKG.RemoteService; adb shell settings put secure accessibility_enabled 1; sleep 6
adb shell am start -W -n $PKG/.MainActivity; sleep 6; adb exec-out screencap -p > $OUT/1-scan.png
node $GITHUB_WORKSPACE/kitchen-app/ci/phone.mjs $GITHUB_WORKSPACE/kitchen-test/index.html $OUT; echo "exit $?" >> $OUT/result.txt
adb logcat -d | grep -E "AndroidRuntime|$PKG|shalat|StrictMode" | tail -150 > $OUT/logcat.txt
true
