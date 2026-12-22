#!/usr/bin/env bash
# Sucht alle Technolovers-Sender (offizielle Seite + radio-browser.info)
U='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'
for h in de1 de2 all fi1; do curl -s -m 20 -A TechnoloversApp/1.0 "https://$h.api.radio-browser.info/json/stations/search?name=technolovers&limit=300" -o rb.json && [ -s rb.json ] && break; done
python3 -c "
import json
for s in json.load(open('rb.json')):print('RB',s['name'][:60],'|',s['url'],'|',s['url_resolved'],'|',s['lastcheckok'],s['codec'],s['bitrate'],'|',s['favicon'][:100])" | sort -u
for u in https://technolovers.fm/ https://www.technolovers.fm/ https://stream.technolovers.fm/ https://stream.technolovers.fm/status-json.xsl; do curl -sL -m 20 -A "$U" -w "\nSEITE %{http_code} %{url_effective} %{size_download}\n" "$u" -o p.html | tail -1; done
curl -sL -m 20 -A "$U" https://technolovers.fm/ -o p.html; grep -oE '(https?:)?//[^"'"'"' <>)\\]+' p.html | sort -u | grep -viE 'google|facebook|w3.org|schema' | sed 's/^/LINK /' | cut -c1-200 | head -120
grep -oE 'href="[^"]+"' p.html | sort -u | sed 's/^/HREF /' | head -80
sed 's/<script.*<\/script>//g;s/<[^>]*>/\n/g' p.html | grep -E '[A-Za-z]{3}' | sed 's/^[ \t]*/TEXT /' | cut -c1-140 | awk '!a[$0]++' | head -120
