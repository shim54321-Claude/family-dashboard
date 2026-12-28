#!/bin/bash
# builds the three stand-in apps used only in the test
set -euo pipefail
cd "$(dirname "$0")"; OUT=$1; JAR=/usr/lib/android-sdk/platforms/android-23/android.jar; unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS
[ -f /tmp/dummy.jks ] || keytool -genkeypair -keystore /tmp/dummy.jks -storepass dummy1 -alias d -keyalg RSA -keysize 2048 -validity 99 -dname CN=d 2>/dev/null
for P in de.ozerov.fully com.netflix.ninja com.applicaster.il.ch1; do W=$(mktemp -d); C=Dummy; M='<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW"/>'; [ $P != de.ozerov.fully ] || { C=Fully; M='<uses-permission android:name="android.permission.INTERNET"/><uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW"/><uses-permission android:name="android.permission.PACKAGE_USAGE_STATS"/><uses-permission android:name="android.permission.QUERY_ALL_PACKAGES"/>'; }
cat > $W/AndroidManifest.xml <<M
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$P" android:versionCode="1" android:versionName="1"><uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34"/>$M
<application android:label="$P"><activity android:name="dummy.$C" android:exported="true" android:launchMode="singleTask"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LEANBACK_LAUNCHER"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity><activity-alias android:name="$P.MainActivity" android:targetActivity="dummy.$C" android:exported="true"/><receiver android:name="dummy.Dummy\$Note" android:exported="true"/><service android:name="dummy.Dummy\$Saver" android:exported="true" android:label="saver" android:permission="android.permission.BIND_DREAM_SERVICE"><intent-filter><action android:name="android.service.dreams.DreamService"/><category android:name="android.intent.category.DEFAULT"/></intent-filter></service></application></manifest>
M
mkdir $W/c; javac -nowarn -source 8 -target 8 -bootclasspath $JAR -encoding UTF-8 -d $W/c Dummy.java Fully.java 2>&1 | grep -v "^warning\|^Note\|warnings\?$" || true
dalvik-exchange --dex --min-sdk-version=26 --output=$W/classes.dex $W/c; aapt package -f -M $W/AndroidManifest.xml -I $JAR -F $W/a.apk; (cd $W && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 $W/a.apk $W/b.apk; apksigner sign --ks /tmp/dummy.jks --ks-pass pass:dummy1 --min-sdk-version 26 --out $OUT/$P.apk $W/b.apk; rm -rf $W; done; ls $OUT
