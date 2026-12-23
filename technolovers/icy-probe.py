# Schreibt mit, welche Zusatzdaten (Titel, Werbekennzeichen) die Streams mitschicken. Speichert keinen Ton.
import sys, time, threading, urllib.request, collections
MIN = float(sys.argv[1]); T0 = time.time(); L = threading.Lock()
def say(*a):
    with L: print('TEST', f'{time.time()-T0:6.0f}s', *a, flush=True)
def listen(s, secs, tag=''):
    try:
        r = urllib.request.urlopen(urllib.request.Request('https://stream.technolovers.fm/technolovers-' + s,
            headers={'Icy-MetaData': '1', 'User-Agent': 'TechnoloversRadioApp/1.0 (Android)'}), timeout=30)
        if tag: say(tag, s, 'KOPF', {k: v for k, v in r.headers.items() if k.lower().startswith(('icy', 'x-', 'set-c', 'ybrid'))}, r.url[:170])
        n = int(r.headers.get('icy-metaint', 0)); last = None; pos = 0; end = time.time() + secs
        while n and time.time() < end:
            a = r.read(n)
            if len(a) < n: say(tag, s, 'ENDE'); return
            pos += n; k = r.read(1)[0] * 16
            if k:
                m = r.read(k).rstrip(b'\0').decode('utf-8', 'replace')
                if m != last: say(tag, s, f'ton={pos/24000:.0f}s', m[:420]); last = m
    except Exception as e: say(tag, s, 'FEHLER', e)
S = 'techno hardstyle house vocal-trance rave dark-techno deep-house lounge hypertechno trance'.split()
t = [threading.Thread(target=listen, args=(s, MIN * 60, 'LANG')) for s in S]
[x.start() for x in t]
time.sleep(60)
for i in range(3):  # Verhalten beim Umschalten: kommt zu Beginn Werbung?
    for s in ('melodic-house-techno', 'minimal', 'techno'): listen(s, 40, f'NEU{i}')
[x.join() for x in t]
