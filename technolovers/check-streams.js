// Prüft alle Sender aus stations.js
const S=require('./app/src/main/assets/stations.js');
(async()=>{let ok=0;for(const [s] of S){try{const c=new AbortController(),t=setTimeout(()=>c.abort(),12000),r=await fetch('https://stream.technolovers.fm/technolovers-'+s,{signal:c.signal});let n=0;const d=r.body.getReader();while(n<20000){const x=await d.read();if(x.done)break;n+=x.value.length}clearTimeout(t);c.abort();if(r.status===200&&n>=20000&&/audio/.test(r.headers.get('content-type'))&&r.url.startsWith('https'))ok++;else console.log('TEST Stream defekt',s,r.status)}catch(e){console.log('TEST Stream defekt',s,e.message)}}
const j=await(await fetch('https://stream.technolovers.fm/status-json.xsl')).json(),L=new Set(j.icestats.source.map(x=>x.server_name).filter(x=>/^technolovers-/.test(x)).map(x=>x.slice(13)));
console.log('TEST Streams ok',ok,'von',S.length,'| auf dem Server:',L.size,'| fehlen:',[...L].filter(x=>!S.some(s=>s[0]===x)).join()||'keine')})();
