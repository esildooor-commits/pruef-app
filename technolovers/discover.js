// Sucht alle Technolovers-Sender im offenen Radio-Browser-Verzeichnis und auf der Senderseite, prüft die Streams.
const UA={'User-Agent':'TechnoloversTestApp/1.0'};
(async()=>{
 for(const h of ['de1','de2','all','nl1','at1']){try{const r=await fetch(`https://${h}.api.radio-browser.info/json/stations/search?name=technolovers&limit=300&hidebroken=false`,{headers:UA,signal:AbortSignal.timeout(20000)});if(!r.ok)throw r.status;
  for(const s of await r.json())console.log('RB',s.name,'|',s.url,'|',s.codec,s.bitrate,'ok='+s.lastcheckok,'|',s.favicon,'|',s.tags);break}catch(e){console.log('RBERR',h,String(e))}}
 for(const u of ['https://technolovers.fm/','https://www.technolovers.fm/','https://technolovers.fm/channels','https://stream.technolovers.fm/','https://stream.technolovers.fm/status-json.xsl']){try{const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile'},signal:AbortSignal.timeout(20000)}),t=await r.text();
  console.log('WEB',u,r.status,r.url,t.length,r.headers.get('content-type'));
  const m=new Set(t.match(/https?:\/\/[^"'\\\s<>)]+|\/[a-z0-9-]+(?=["'])/gi)||[]);console.log('LINKS',[...m].slice(0,250).join(' '))}catch(e){console.log('WEB',u,'ERR',e.cause?.code||e.message)}}
})();
