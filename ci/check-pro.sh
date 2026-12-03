#!/bin/bash
# Screenshots of the freshly built HMZ Pro on an Android 9 (API 28) emulator, 1280x720 like a head unit.
set -x
PKG=com.hmz.pro
OUT=out
mkdir -p $OUT
shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
adb wait-for-device
adb shell wm size 1280x720
adb shell wm density 160
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
adb install -g HMZ-Pro.apk || { echo "INSTALL FAILED" > $OUT/report.txt; exit 0; }
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
adb logcat -c
adb shell am start -n $PKG/.MainActivity --es hmz_demo fill
sleep 12; shot 01_reglages
adb shell am start -n $PKG/.MainActivity --es hmz_demo panel
sleep 10
# the panel stays on top of whatever app is in front (here the phone's own screen stands in for the GPS)
adb shell input keyevent KEYCODE_HOME
sleep 6; shot 02_panneau_alerte
adb shell am start -n $PKG/.MainActivity --es hmz_demo fold
sleep 2; adb shell input keyevent KEYCODE_HOME
sleep 4; shot 03_panneau_replie
adb shell am start -n $PKG/.MainActivity --es hmz_demo unfold
sleep 2; adb shell input keyevent KEYCODE_HOME
sleep 3
# close the demo alert ("OK") to show the normal panel: tap where the panel's OK button sits is layout dependent, so restart instead
adb shell am start -n $PKG/.MainActivity --es hmz_demo client
sleep 8; shot 04_mode_client
adb shell dumpsys activity activities | grep -E "mResumedActivity" > $OUT/activities.txt
adb logcat -d | grep -E "AndroidRuntime|FATAL|com.hmz.pro" | tail -80 > $OUT/log.txt
echo done > $OUT/report.txt
