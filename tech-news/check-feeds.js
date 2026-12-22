// Prüft alle Quellen und schreibt Kurzbericht + Rohdaten für den Oberflächentest.
process.chdir(__dirname);const fs=require('fs'),F=require('./app/assets/feeds.js');fs.mkdirSync('out/feeds',{recursive:true});
Promise.all(F.map(async f=>{try{
 const r=await fetch(f.url,{headers:{'User-Agent':'Mozilla/5.0 (Linux; Android 14) TechTicker/1.0',Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'},signal:AbortSignal.timeout(20000)});
 const b=Buffer.from(await r.arrayBuffer()),t=b.toString('latin1');
 if(r.ok)fs.writeFileSync('out/feeds/'+f.id+'.xml',b);
 const d=(t.match(/<(?:pubDate|updated|published|dc:date)>([^<]+)/)||[])[1]||'';
 return [f.id,r.status,(t.match(/<(item|entry)[\s>]/g)||[]).length,b.length,d,r.url].join('\t')}
 catch(e){return f.id+'\tFEHLER\t'+(e.cause?.code||e.message)}})).then(l=>{fs.writeFileSync('out/feeds.tsv',l.join('\n')+'\n');console.log(l.join('\n'))});
