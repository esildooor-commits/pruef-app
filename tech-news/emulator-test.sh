#!/usr/bin/env bash
# Startet die APK im Android-Emulator, öffnet Artikel und meldet nur Kennzahlen.
cd "$(dirname "$0")"; P=de.lukaschewitsch.techticker
for i in $(seq 40); do adb shell dumpsys connectivity | grep -q "WIFI.*VALIDATED" && break; sleep 3; done; echo "TEST Netz nach $i"; sleep 15
adb logcat -c; adb install -r out/Tech-Ticker.apk; adb shell am start -W -n $P/.MainActivity | grep -E 'Status|TotalTime'; sleep 25
dump(){ for i in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 && break; sleep 3; done; adb pull /sdcard/u.xml out/u.xml >/dev/null; }
tap(){ python3 - "$1" "${2:-0}" <<'P'
import re,sys,subprocess,html
s=html.unescape(open('out/u.xml',encoding='utf-8').read())
m=[x for x in re.findall(r'<node [^>]*?text="(.*?)" resource-id="(.*?)" class="(.*?)".*?content-desc="(.*?)".*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',s,re.S) if re.search(sys.argv[1],x[0]+'|'+x[3])]
if len(m)<=int(sys.argv[2]):print('TEST nicht gefunden',sys.argv[1]);sys.exit()
x=m[int(sys.argv[2])];a,b,c,d=map(int,x[4:]);print('TEST tippe',sys.argv[1]);subprocess.run(['adb','shell','input','tap',str((a+c)//2),str((b+d)//2)])
P
}
stat(){ python3 - "$1" <<'P'
import re,sys
s=open('out/u.xml',encoding='utf-8').read();t=re.findall(r' text="([^"]*)"',s)
for x in t:
 if re.match(r'.* · \d+\. \w+ 20\d\d um',x) or 'Leseansicht' in x or 'Datenschutz-Hinweis' in x or x.startswith('Quelle: ') or 'nur mit Abo' in x:print('TEST   ',x[:110])
print('TEST',sys.argv[1],'zeichen',sum(map(len,t)),'bilder',s.count('android.widget.Image"'),'fallback',any('Leseansicht' in x or 'Datenschutz-Hinweis' in x for x in t),'zurueckleiste',any('Zurück zum Artikel' in x for x in t))
P
}
dump; sleep 4; dump; stat Liste; adb exec-out screencap -p > out/shot-liste.png
tap 'Schrift einstellen'; sleep 2; adb exec-out screencap -p > out/shot-schrift.png; dump; tap '^Fertig'; sleep 1
for n in 0 2 1 2 1; do
 dump; tap 'heise online|Elektronikpraxis|ComputerBase|Insider|t3n|MaschinenMarkt' $n; sleep 1
 # Der Treffer ist die Quellenzeile, der Artikel liegt darüber
 dump; python3 - "$n" <<'P'
import re,subprocess,html
s=html.unescape(open('out/u.xml',encoding='utf-8').read())
b=[tuple(map(int,x)) for x in re.findall(r'class="android.widget.Button"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',s)]
g=[x for x in b if x[2]-x[0]>700 and 500<(x[1]+x[3])//2<2000]
print('TEST Artikel-Knoepfe',len(g))
if g:x=g[-1];subprocess.run(['adb','shell','input','tap',str((x[0]+x[2])//2),str((x[1]+x[3])//2)])
P
 sleep 14; dump; stat Artikel$n; adb shell input keyevent 4; sleep 2; adb shell input swipe 500 1500 500 700; sleep 2
done
adb root >/dev/null; sleep 4; adb wait-for-device
adb shell am start -W -n $P/.PageActivity --es url https://en.wikipedia.org/wiki/Semiconductor | grep Status; sleep 12
dump; stat Seitenansicht; adb exec-out screencap -p > out/shot-seite.png
tap 'Zurück zum Artikel'; sleep 3; dump; stat NachZurueck
lebt(){ sleep "$2"; echo "TEST $1 pid=$(adb shell pidof $P) oben=$(adb shell dumpsys activity activities | grep -m1 ResumedActivity | grep -o "$P/[.A-Za-z]*")"; }
for n in 1 2 3 4 5 6; do adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity >/dev/null; lebt Start$n 8; done
# Anzeigeprozess absichtlich beenden: die App muss das überleben
R=$(adb shell ps -A -o PID,NAME | grep -i sandboxed_process | awk '{print $1}'); echo "TEST beende Anzeigeprozess $R"; for r in $R; do adb shell kill -9 $r; done
lebt NachAbsturz 10; dump; sleep 4; dump; adb exec-out screencap -p > out/shot-seite.png; stat NachAbsturz
adb logcat -d -b all | grep -E 'techticker|TechTicker' | grep -E 'am_(crash|kill|proc_died|anr|finish)|TechTicker:|FATAL|has died|exited' | cut -c1-260 | sed 's/^/TEST-LOG /' | head -40
adb shell dumpsys activity activities | grep -m1 -E 'ResumedActivity' | sed 's/^/TEST /'
