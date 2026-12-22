'use strict';
// Holt aus einer Artikelseite Text und Bilder heraus. Ergebnis: Liste einfacher Blöcke,
// die die App selbst aufbaut. Fremdes HTML wird nie direkt angezeigt.
function extractArticle(html,url,DP,RD){
 const doc=new DP().parseFromString(html,'text/html');
 const paid=/"isAccessibleForFree"\s*:\s*"?false/i.test(html);
 const more=!!doc.querySelector('link[rel=next]');
 doc.querySelectorAll('base').forEach(b=>b.remove());
 const base=doc.createElement('base');base.setAttribute('href',url);doc.head.prepend(base);
 const abs=u=>{try{const x=new URL(u,url);if(x.protocol==='http:')x.protocol='https:';return x.protocol==='https:'?x.href:''}catch{return''}};
 const pick=s=>{const c=(s||'').split(/,\s+/).map(p=>{const[u,w]=p.trim().split(/\s+/);return{u,w:parseFloat(w)||0}}).filter(x=>x.u&&!x.u.startsWith('data:'));
  c.sort((a,b)=>a.w-b.w);return(c.find(x=>x.w>=700)||c[c.length-1]||{}).u};
 // Nachladende Bilder in normale umwandeln
 for(const i of doc.querySelectorAll('img,a-img,amp-img')){
  const a=n=>i.getAttribute(n)||'',src=a('src'),real=src&&!/^data:|placeholder|blank\.|spacer/i.test(src)?src:'';
  const so=i.closest('picture');let set='';if(so)for(const s of so.querySelectorAll('source')){set=s.getAttribute('srcset')||s.getAttribute('data-srcset')||'';if(set)break}
  const u=a('data-src')||a('data-lazy-src')||a('data-original')||pick(a('data-srcset')||a('srcset')||set)||real;
  const n=doc.createElement('img');if(u)n.setAttribute('src',abs(u));n.setAttribute('alt',a('alt'));
  const w=+a('width');if(w)n.setAttribute('width',w);
  if(!u||(w&&w<80)||/pixel|vgwort|\.gif|avatar|gravatar|logo/i.test(u)){i.remove();continue}
  (so||i).replaceWith(n);
 }
 const og=doc.querySelector('meta[property="og:image"]'),hero=og?abs(og.getAttribute('content')||''):'';
 const res=new RD(doc,{charThreshold:300}).parse();
 if(!res)return{blocks:[],len:0,paid,more,hero};
 const root=new DP().parseFromString(res.content,'text/html').body,blocks=[],seen=new Set();
 const clean=s=>s.replace(/[\s\u00a0]+/g,' ');
 let buf=[];
 const flush=(t='p')=>{while(buf.length&&!buf[0].t.trim())buf.shift();while(buf.length&&!buf[buf.length-1].t.trim())buf.pop();
  if(buf.length){buf[0].t=buf[0].t.trimStart();buf[buf.length-1].t=buf[buf.length-1].t.trimEnd();blocks.push({k:t,r:buf})}buf=[]};
 const walk=(n,st,kind)=>{
  if(n.nodeType===3){const t=clean(n.data);if(t)buf.push({...st,t});return}
  if(n.nodeType!==1)return;const g=n.localName;
  if(/^(script|style|iframe|form|button|input|svg|noscript|object|video|audio|template)$/.test(g))return;
  if(g==='img'){const s=abs(n.getAttribute('src')||'');if(s&&!seen.has(s)){seen.add(s);const h=buf;buf=[];blocks.push({k:'img',src:s,alt:n.getAttribute('alt')||''});buf=h}return}
  if(g==='br'){buf.push({t:'\n'});return}
  if(g==='pre'){flush(kind);blocks.push({k:'pre',r:[{t:n.textContent.replace(/\n+$/,'')}]});return}
  if(g==='table'){flush(kind);const rows=[...n.querySelectorAll('tr')].map(r=>[...r.children].map(c=>clean(c.textContent).trim()));if(rows.length>1&&rows.some(r=>r.length>1))blocks.push({k:'table',rows});else rows.flat().forEach(t=>t&&blocks.push({k:'p',r:[{t}]}));return}
  const k=/^h[1-6]$/.test(g)?'h':g==='li'?'li':g==='blockquote'?'quote':g==='figcaption'?'cap':0;
  if(k||/^(p|div|section|article|ul|ol|dl|dt|dd|figure|header|footer|aside|main|hr)$/.test(g)){flush(kind);const kk=k||kind;for(const c of n.childNodes)walk(c,st,kk);flush(kk);return}
  const s={...st};if(g==='b'||g==='strong')s.b=1;if(g==='i'||g==='em')s.i=1;
  if(g==='a'){const h=n.getAttribute('href')||'';if(!h.startsWith('#')){const u=abs(h);if(u)s.u=u}}
  for(const c of n.childNodes)walk(c,s,kind);
 };
 for(const c of root.childNodes)walk(c,{},'p');flush();
 const len=blocks.reduce((a,b)=>a+(b.r?b.r.reduce((x,y)=>x+y.t.length,0):0),0);
 return{blocks,len,paid,more,hero};
}
if(typeof module!=='undefined')module.exports=extractArticle;
