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
shot 1liste; tap '^Abspielen'; sleep 12; st "Techno startet"
tap 'Player'; sleep 3; shot 2player
tap 'Nächster Sender'; sleep 9; st "naechster Sender"
tap 'Einschlaf'; sleep 2; tap '15 Min'; sleep 1
adb shell input keyevent 3; sleep 6; st "im Hintergrund"
adb shell cmd statusbar expand-notifications; sleep 3; shot 3benachrichtigung; adb shell cmd statusbar collapse
adb shell input keyevent 26; sleep 45; st "Bildschirm aus, 45 s"
adb shell cmd media_session dispatch pause; sleep 3; st "Pause per Headset"
sleep 10; adb shell cmd media_session dispatch play; sleep 8; st "weiter per Headset"
adb shell cmd media_session dispatch next; sleep 9; st "naechster per Headset"
adb shell svc wifi disable; adb shell svc data disable; sleep 75; st "75 s Funkloch"
adb shell svc wifi enable; adb shell svc data enable; for i in 1 2 3 4 5 6; do sleep 8; st "Netz zurueck $((i*8)) s"; done
adb shell input keyevent 224; adb shell wm dismiss-keyguard; sleep 2; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 5; shot 4zurueck
adb root >/dev/null; sleep 4; adb wait-for-device
R=$(adb shell ps -A -o PID,NAME | grep -i sandboxed_process | awk '{print $1}'); for r in $R; do adb shell kill -9 $r; done; sleep 8; st "Anzeige abgestuerzt"; shot 5absturz
pegel(){ echo "TEST Pegel $1: $(adb logcat -d -s TLRadio | grep Pegel | tail -20 | python3 -c "
import sys,re
R=[list(map(int,re.findall(r'\d+',l.split('[')[-1]))) for l in sys.stdin]
print([round(sum(c)/len(c)) for c in zip(*R)] if R else 'keine Daten')")"; }
sleep 20; pegel neutral; tap '^Klang\|'; sleep 2; tap 'Handylautsprecher'; sleep 25; pegel 'Handylautsprecher (wenig Bass)'; tap 'Bassdruck'; sleep 25; pegel Bassdruck; shot 6klang; st "Klang geaendert"
tap 'Player'; sleep 4; shot 8player
tap 'Schließen'; sleep 1
tap 'Titelliste'; sleep 2; shot 7titel
adb logcat -d | grep -E 'FATAL|E AndroidRuntime|TLRadio|CONSOLE' | grep -v Pegel | cut -c1-230 | sed 's/^/TEST-LOG /' | head -40
adb shell dumpsys meminfo $P | grep -E 'TOTAL PSS' | sed 's/^/TEST /'
adb shell top -b -n 1 -p $(adb shell pidof $P) | tail -1 | sed 's/^/TEST CPU /'
warum
