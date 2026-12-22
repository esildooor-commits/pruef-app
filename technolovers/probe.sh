for s in techno hardstyle house; do for u in "technolovers-$s" "$s" "technolovers-$s/mp3-192"; do
 curl -sL -m 12 -H 'Icy-MetaData: 1' -D h.txt -o a.bin "https://stream.technolovers.fm/$u"; echo "TEST $u $(grep -iE '^(HTTP|location|icy-metaint|icy-name|content-type|server)' h.txt | tr -d '\r' | tr '\n' ' ' | cut -c1-420) bytes=$(stat -c%s a.bin) $(grep -aoE "StreamTitle='[^;]{0,80}" a.bin | sort -u | head -3 | tr '\n' ' ')"; done; done
curl -sL -m 20 https://stream.technolovers.fm/status-json.xsl -o s.json; python3 -c "
import json
S=json.load(open('s.json'))['icestats']['source']
for s in [x for x in S if 'technolovers-' in str(x.get('server_name',''))][:6]:print('TEST JSON',json.dumps(s,ensure_ascii=False)[:600])
print('TEST n',len(S),'mit Titel',sum(1 for x in S if x.get('title') or x.get('yp_currently_playing')))"
