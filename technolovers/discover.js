const UA={'User-Agent':'TechnoloversTestApp/1.0','Icy-MetaData':'1'},B='https://stream.technolovers.fm/';
const probe=async p=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(B+p,{headers:UA,signal:c.signal});let n=0,s=Date.now();if(r.ok&&/audio|mpeg|ogg/.test(r.headers.get('content-type')||'')){const rd=r.body.getReader();while(n<120000&&Date.now()-s<6000){const x=await rd.read();if(x.done)break;n+=x.value.length}}
 return [r.status,r.headers.get('content-type'),'br='+r.headers.get('icy-br'),'meta='+r.headers.get('icy-metaint'),'bytes='+n,r.url===B+p?'':r.url,r.headers.get('icy-name')].join(' ')}catch(e){return 'ERR '+(e.cause?.code||e.message)}finally{clearTimeout(t);c.abort()}};
(async()=>{
 let r=await fetch(B+'status-json.xsl',{headers:UA}),t=await r.text();console.log('X enc',r.headers.get('content-encoding'),'cors',r.headers.get('access-control-allow-origin'));
 const j=JSON.parse(t),src=[].concat(j.icestats.source),tl=src.filter(s=>/technolovers/i.test(s.listenurl+s.server_name));
 console.log('X anzahl',tl.length);for(const s of tl)console.log('S',s.listenurl,'|',s.server_name,'|',s.genre,'|',s.bitrate||s['ice-bitrate'],'|',s.title||s.yp_currently_playing,'|',s.server_description);
 console.log('X beispiel',JSON.stringify(tl[0]));
 r=await fetch(B+'status-json.xsl?mount=/technolovers-techno',{headers:UA});t=await r.text();console.log('X mount',r.status,t.length,t.slice(0,300));
 const slugs=[...new Set(tl.map(s=>s.listenurl.split('/').slice(3).join('/')))];
 for(const p of [...slugs,'technolovers-rave','technolovers-rave/mp3-192','rave','techno','technolovers-techno/mp3-192','technolovers-techno/mp3-128','technolovers-techno/aac-64','festival-sounds','festivalsounds','drummnbass','dark-techno','dubstep','big-room','tropical-house'])console.log('P',p,await probe(p));
})();
