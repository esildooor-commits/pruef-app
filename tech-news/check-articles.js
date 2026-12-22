// Prüft je Quelle zwei Artikel. Gibt nur Kennzahlen aus, keine Artikeltexte.
const fs=require('fs');process.chdir(__dirname);
const {JSDOM,VirtualConsole}=require('/tmp/t/node_modules/jsdom'),RD=require('./app/assets/readability.js'),F=require('./app/assets/feeds.js'),ex=require('./app/assets/extract.js');
const {DOMParser}=new JSDOM('').window,UA='Mozilla/5.0 (Linux; Android 14; 14T) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
(async()=>{for(const f of F){let xml;try{xml=fs.readFileSync('out/feeds/'+f.id+'.xml','latin1')}catch{continue}
 const d=new DOMParser().parseFromString(xml.replace(/^[^<]+/,''),'text/xml');
 for(const n of [...d.getElementsByTagName('item'),...d.getElementsByTagName('entry')].slice(1,3)){
  const l=[...n.children].find(e=>e.localName==='link'),u=(l.getAttribute('href')||l.textContent).trim();
  try{const r=await fetch(u,{headers:{'User-Agent':UA,Accept:'text/html,*/*','Accept-Language':'de-DE,de;q=0.9,en;q=0.7'},signal:AbortSignal.timeout(20000)}),h=await r.text();
   const a=ex(h,r.url,DOMParser,RD),c={};a.blocks.forEach(b=>c[b.k]=(c[b.k]||0)+1);
   console.log('ART',f.id,r.status,'zeichen='+a.len,JSON.stringify(c),a.paid?'BEZAHL':'',a.more?'MEHRSEITIG':'',a.hero?'hero':'',r.url.slice(0,90),(h.match(/<title[^>]*>([^<]{0,50})/)||[])[1])}
  catch(e){console.log('ART',f.id,'FEHLER',e.message)}}}})();
