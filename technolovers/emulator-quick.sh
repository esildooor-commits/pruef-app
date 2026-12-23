#!/usr/bin/env bash
cd "$(dirname "$0")"; mkdir -p out; P=de.lukaschewitsch.technolovers
dump(){ for i in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 && break; sleep 3; done; adb pull /sdcard/u.xml out/u.xml >/dev/null 2>&1; }
tap(){ for k in 1 2 3 4 5 6; do dump; tap1 "$1" && return; sleep 2; done; echo "TEST nicht gefunden: $1 ($(grep -o 'text="[^"]*"' out/u.xml | sort -u | head -12 | tr '\n' ' ' | cut -c1-300))"; }
tap1(){ python3 - "$1" <<'P'
import re,sys,subprocess,html
s=html.unescape(open('out/u.xml',encoding='utf-8').read())
m=[x for x in re.findall(r'<node [^>]*?text="([^"]*)" resource-id="[^"]*" class="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',s) if re.search(sys.argv[1],x[0]+'|'+x[2])]
if not m:sys.exit(1)
a,b,c,d=map(int,m[0][3:]);print('TEST tippe',sys.argv[1]);subprocess.run(['adb','shell','input','tap',str((a+c)//2),str((b+d)//2)])
P
}
st(){ echo "TEST [$1] $(adb shell dumpsys media_session | grep -A25 "$P" | grep -oE 'state=PlaybackState \{state=[A-Z_]*\(?[0-9]*|state=[0-9]+|description=[^,]*,[^,]*' | head -2 | tr '\n' ' ') audio=$(adb shell dumpsys audio | grep -c 'state:started') pid=$(adb shell pidof $P)"; }
shot(){ adb exec-out screencap -p > out/shot-$1.png; }
for i in $(seq 40); do adb shell dumpsys connectivity | grep -q "WIFI.*VALIDATED" && break; sleep 3; done; sleep 15
adb shell settings put global hide_error_dialogs 1; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null
adb logcat -G 8M; adb shell setprop log.tag.TLRadio DEBUG; adb logcat -c; adb install -r out/Technolovers.apk; adb shell am start -W -n $P/.MainActivity | grep -E 'Status|Total'; sleep 8; dump; sleep 3; dump
warum(){ adb logcat -d -b all | grep -E "am_(kill|proc_died|crash|low_memory|proc_start|wtf)|installPackage|Force stopping|FATAL|signal [0-9]+ \(SIG" | grep -E "$P|webview|FATAL|signal" | cut -c1-300 | tail -25 | sed 's/^/TEST-WARUM /'; }
if [ -z "$(adb shell pidof $P)" ]; then echo "TEST App wurde beendet"; warum; sleep 30; adb shell am start -W -n $P/.MainActivity | grep Status; sleep 10; fi


warte(){ for i in $(seq "$2"); do adb shell dumpsys media_session | grep -q "description=$1," && { echo "TEST nach ${i}x2 s: $1"; return; }; sleep 2; done; echo "TEST NICHT erreicht: $1"; }
tap '^Abspielen'; sleep 8; st "Start"
tap '^Klang\|'; sleep 1; adb shell input swipe 500 1500 500 300 300; adb shell input swipe 500 1500 500 300 300; sleep 2; dump; tap '^1 Min'; shot 4einstellung
tap 'Player öffnen'; sleep 2; dump; tap 'Werbung überspringen'; sleep 6; st "Werbung getippt"; shot 5werbung
adb shell cmd statusbar expand-notifications; sleep 3; shot 6benachrichtigung; adb shell cmd statusbar collapse; sleep 1
warte 'Techno' 40; st "automatisch zurueck"
dump; tap 'Werbung überspringen'; sleep 4; dump; tap 'Nächster Ersatzsender'; sleep 5; st "zweiter Ersatz"; tap 'Jetzt zurück'; sleep 5; st "von Hand zurueck"
tap 'Werbung überspringen'; sleep 4; tap 'Nächster Sender'; sleep 5; st "selbst weitergeschaltet"; sleep 62; st "bleibt dort"
# Automatik: Im Testmodus gilt jeder Ton als Werbung
adb shell setprop log.tag.TLRadioAd DEBUG; adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 9; dump
tap '^Klang\|'; sleep 1; adb shell input swipe 500 1500 500 300 300; adb shell input swipe 500 1500 500 300 300; sleep 2; dump; shot 7automatik; tap "Automatisch umschalten"; sleep 1; dump; tap '^Abspielen'; sleep 4; st "Automatik an"; sleep 34; st "Automatik hat geschaltet"; tap 'Player öffnen'; sleep 2; shot 8automatik
adb shell dumpsys cpuinfo | grep technolovers | head -2 | sed 's/^/TEST CPU /'
adb logcat -d | grep -E 'FATAL|E AndroidRuntime|TLRadio|CONSOLE' | grep -v Pegel | cut -c1-200 | sed 's/^/TEST-LOG /' | tail -30
