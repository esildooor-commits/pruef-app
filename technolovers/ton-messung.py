# Misst Lautstärken in 6 Frequenzbereichen und sucht per Spracherkennung nach Werbung.
# Ausgabe: nur Messwerte und kurze Stichworte. Der Ton wird nach dem Lauf verworfen.
import sys, subprocess, zlib, base64, re, numpy as np
MIN = int(sys.argv[1]); names = sys.argv[2:]
url = lambda n: n if n.startswith('http') else 'https://stream.technolovers.fm/technolovers-' + n
short = lambda n: re.sub(r'\W+', '_', n.split('//')[-1])[:28]
ps = [subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-reconnect', '1', '-reconnect_streamed', '1', '-user_agent', 'TechnoloversRadioApp/1.0 (Android)',
      '-i', url(n), '-t', str(MIN * 60), '-c', 'copy', '-f', 'mpegts' if 'aac' in n else 'mp3', short(n) + '.bin', '-y']) for n in names]
for p in ps:
    try: p.wait(MIN * 60 + 120)
    except subprocess.TimeoutExpired: p.kill()
from faster_whisper import WhisperModel
M = WhisperModel('base', device='cpu', compute_type='int8', cpu_threads=4)
AD = re.compile(r'prozent|euro\b|€|%|\bapp\b|angebot|gratis|kostenlos|shop|online|rabatt|download|jetzt|sparen|filiale|\.de\b|\.com\b|punkt de|dot com|werbung|versicherung|gewinn|bestell|save|free|offer|sale|deal|today|visit|insurance|your|technolovers|radio', re.I)
F = 2048; H = 1024; E = [40, 120, 300, 1000, 3000, 7000, 14000]; w = np.hanning(F)
for n in names:
    s = short(n)
    try: pcm = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', s + '.bin', '-f', 's16le', '-ac', '2', '-ar', '44100', '-'], capture_output=True).stdout
    except Exception as e: print('TEST', s, 'FEHLER', e); continue
    x = np.frombuffer(pcm, np.int16).reshape(-1, 2).astype(np.float32) / 32768; del pcm
    if len(x) < 44100 * 30: print('TEST', s, 'zu kurz', len(x)); continue
    mid = (x[:, 0] + x[:, 1]) / 2; side = (x[:, 0] - x[:, 1]) / 2; K = (len(mid) - F) // H; out = np.zeros((K, 7), np.uint8); fr = np.fft.rfftfreq(F, 1 / 44100)
    ix = [np.where((fr >= a) & (fr < b))[0] for a, b in zip(E, E[1:])]
    enc = lambda p: np.clip((10 * np.log10(p + 1e-10) + 100) * 2.4, 0, 255).astype(np.uint8)
    for i in range(0, K, 2000):
        j = np.arange(i, min(K, i + 2000))[:, None] * H + np.arange(F)
        P = np.abs(np.fft.rfft(mid[j] * w, axis=1)) ** 2 / (F / 4) ** 2
        for b, q in enumerate(ix): out[i:i + len(j), b] = enc(P[:, q].sum(1))
        out[i:i + len(j), 6] = enc((side[j] ** 2).mean(1))
    d = base64.b64encode(zlib.compress(out.tobytes(), 9)).decode()
    print('TEST DATEI', s, K, len(d), flush=True)
    for i in range(0, len(d), 6000): print('DATA', s, d[i:i + 6000])
    mono = np.ascontiguousarray(np.interp(np.arange(0, len(mid), 44100 / 16000), np.arange(len(mid)), mid).astype(np.float32)); del x, mid, side
    seg, _ = M.transcribe(mono, vad_filter=True, beam_size=1, condition_on_previous_text=False, multilingual=True)
    for g in seg:
        t = g.text.strip(); hit = sorted(set(z.lower() for z in AD.findall(t)))
        print(f'SEG {s} {g.start:.1f} {g.end:.1f} woerter={len(t.split())} logp={g.avg_logprob:.2f} rep={g.compression_ratio:.1f} ns={g.no_speech_prob:.2f} hit={",".join(hit)}' + (f' | {t[:70]}' if hit else ''), flush=True)
