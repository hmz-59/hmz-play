#!/bin/bash
# Automatic check of the latest HMZ Play release on an Android 9 (API 28) emulator.
set -x
PKG=com.hmz.play
OUT=out
mkdir -p $OUT
shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
adb wait-for-device
adb shell wm size 1280x720
adb shell settings put system accelerometer_rotation 0
adb shell wm density 160
adb shell settings put system user_rotation 1
adb emu geo fix 3.0600 50.6300
adb install -g HMZ-Play.apk || { echo "INSTALL FAILED" > $OUT/report.txt; exit 0; }
adb shell settings put secure enabled_accessibility_services $PKG/$PKG.data.SplitService
adb shell settings put secure accessibility_enabled 1
adb shell cmd notification allow_listener $PKG/$PKG.data.MediaListener
adb shell cmd package set-home-activity $PKG/.MainActivity
adb logcat -c
# "Son garanti" first (the Settings app plays the head unit's Bluetooth app)
adb shell am start -n $PKG/.MainActivity --es hmz_demo soundapp --es hmz_pkg com.android.settings
sleep 20
adb shell input keyevent KEYCODE_HOME; sleep 8; shot 10_soundmode
adb shell dumpsys activity activities | grep -E "mResumedActivity" > $OUT/soundmode.txt
adb shell input tap 640 360; sleep 2; shot 10b_soundmode_tap
adb shell am start -n $PKG/.MainActivity --es hmz_demo soundapp --es hmz_pkg none.pkg; sleep 2
adb shell am start -n $PKG/.MainActivity
sleep 10
adb emu geo fix 3.0600 50.6300
shot 01_home
for s in APPS MUSIC NOTIFS FUEL VTC LIVE SETTINGS; do
  adb shell am start -n $PKG/.MainActivity --es hmz_screen $s
  sleep 7
  shot "02_$s"
done
# lower part of settings
adb shell input swipe 1000 620 1000 120 500; sleep 2; shot 03_SETTINGS_2
adb shell input swipe 1000 620 1000 120 500; sleep 2; shot 03_SETTINGS_3
adb shell input swipe 1000 620 1000 120 500; sleep 2; shot 03_SETTINGS_4
adb shell input swipe 1000 620 1000 120 500; sleep 2; shot 03_SETTINGS_5
adb shell am start -n $PKG/.MainActivity --es hmz_screen VTC; sleep 4
adb shell input swipe 1000 620 1000 120 500; sleep 2; shot 03_VTC_2
# Affluence again (data had time to load)
adb shell am start -n $PKG/.MainActivity --es hmz_screen LIVE; sleep 20; shot 04_LIVE_loaded
adb shell am start -n $PKG/.MainActivity --es hmz_screen FUEL; sleep 10; shot 04_FUEL_loaded
adb shell input keyevent KEYCODE_HOME; sleep 3
adb shell am start -n $PKG/.MainActivity --es hmz_demo nav; sleep 12; shot 09_nav_destination
adb shell dumpsys activity activities | grep -E "mResumedActivity|windowingMode=|Task id|realActivity" | head -40 > $OUT/split.txt
adb shell am start -n $PKG/.MainActivity --es hmz_screen HOME; sleep 3
for d in alert sign endofday; do
  adb shell am start -n $PKG/.MainActivity --es hmz_screen HOME --es hmz_demo $d
  sleep 3; shot "05_demo_$d"
  adb shell am start -n $PKG/.MainActivity --es hmz_demo close; sleep 2
done
adb shell am start -n $PKG/.MainActivity --es hmz_demo doors; sleep 1; shot 05_demo_doors
sleep 10
adb shell am start -n $PKG/.MainActivity --es hmz_screen HOME; sleep 15; shot 06_home_after
# open another app to see the dock (CarPlay bar)
adb shell am start -a android.settings.SETTINGS; sleep 4; shot 07_dock_over_other_app
adb shell input keyevent KEYCODE_HOME; sleep 4; shot 08_after_home_key
# ---- réservations : faux serveur, carte par-dessus une autre appli, bouton Accepter, liaison ----
python3 ci/mock_server.py $OUT/mock.log > /dev/null 2>&1 &
sleep 2
adb shell am start -n $PKG/.MainActivity --es hmz_demo server --es hmz_server http://10.0.2.2:8765 --es hmz_key TESTKEY
sleep 30; shot 11_home_relie
adb shell am start -a android.settings.SETTINGS; sleep 4
touch $OUT/mock.log.flag
sleep 30; shot 12_reservation_par_dessus_une_appli
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml > $OUT/ui_popup.xml
B=$(python3 -c "
import re,sys
x=open('$OUT/ui_popup.xml').read()
m=re.search(r'text=\"Accepter\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]', x)
print('' if not m else '%d %d'%((int(m[1])+int(m[3]))//2,(int(m[2])+int(m[4]))//2))")
echo "accept_button=$B" >> $OUT/mock.log
# la carte est dans une fenêtre par-dessus l'appli (invisible pour uiautomator) : bouton Accepter à sa place connue
W=$(python3 -c "import struct;d=open('$OUT/12_reservation_par_dessus_une_appli.png','rb').read(24);print(struct.unpack('>I',d[16:20])[0])")
echo "screen_width=$W" >> $OUT/mock.log
[ -z "$B" ] && { [ "$W" -lt 1000 ] && B="190 760" || B="460 468"; }
adb shell input tap $B
sleep 8; shot 13_apres_accepter
adb shell am start -n $PKG/.MainActivity --es hmz_screen HOME; sleep 25; shot 14_home_course_acceptee
adb shell am start -n $PKG/.MainActivity --es hmz_screen SETTINGS; sleep 5; shot 15_reglages_compte_sons
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml > $OUT/ui_settings.xml
B=$(python3 -c "
import re
x=open('$OUT/ui_settings.xml').read()
m=re.search(r'text=\"Relier un autre téléphone\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]', x)
print('' if not m else '%d %d'%((int(m[1])+int(m[3]))//2,(int(m[2])+int(m[4]))//2))")
echo "pair_button=$B" >> $OUT/mock.log
[ -n "$B" ] && adb shell input tap $B
sleep 6; shot 16_liaison_qr
adb shell input swipe 1000 620 1000 300 500; sleep 2; shot 17_sons
{
  echo "=== crashes ==="
  adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime|ANR in" -A25 | head -200
  echo "=== HMZ warnings/errors ==="
  adb logcat -d | grep -iE "hmz|com\.hmz" | grep -E " [EW] " | head -150
  echo "=== process alive ==="
  adb shell pidof $PKG
  echo "=== mock server log ==="
  cat $OUT/mock.log
  echo "=== sound errors ==="
  adb logcat -d | grep -iE "MediaPlayer|AudioTrack" | grep -E " [EW] " | head -20
  echo "=== crash file ==="
  adb shell run-as $PKG sh -c 'ls -R files; cat files/crash*.txt 2>/dev/null' | head -80
} > $OUT/report.txt 2>&1
exit 0
