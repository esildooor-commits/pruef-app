'use strict';
const CATS={all:'Überblick',ki:'KI',chips:'Halbleiter',dc:'Rechenzentren',tech:'Technologie',auto:'Industrie & Automation'};
// Stichwörter: ordnen Meldungen aus allgemeinen Quellen zusätzlich einem Thema zu
const WORDS={
 ki:/\bKI\b|\bKI-|künstliche\w* intelligenz|\bAI\b|artificial intelligence|\bLLMs?\b|chatgpt|openai|anthropic|\bclaude\b|gemini|deepseek|mistral|sprachmodell|machine learning|maschinelles lernen|copilot/i,
 chips:/halbleiter|semiconductor|\bchips?\b|chipfabrik|wafer|\btsmc\b|\basml\b|infineon|globalfoundries|\besmc\b|\bintel\b|\bamd\b|nvidia|qualcomm|\bGPUs?\b|\bHBM\d?|\bDRAM\b|\bNAND\b|prozessor|silizium|silicon|foundry|lithogra/i,
 dc:/rechenzentr|data ?cent(er|re)|hyperscaler|colocation|serverfarm|\bracks?\b|supercomputer|cloud-region/i,
 auto:/automatisierung|\bSPS\b|robot|industrie 4\.0|siemens|\bbeckhoff\b|sensorik|fertigung|digital(er|en)? zwilling|predictive maintenance|profinet|\bOPC UA\b/i};
const $=s=>document.querySelector(s);
const load=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch{return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
let items=load('items',[]),saved=load('saved',[]),read=new Set(load('read',[])),stamp=load('stamp',0);
let on=load('on',null)||Object.fromEntries(FEEDS.map(f=>[f.id,f.lang==='de']));
for(const f of FEEDS)if(!(f.id in on))on[f.id]=f.lang==='de';
let errs={},view='news',cat='all',limit=40,busy=false,seq=0;const waiting={};

function el(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
const feedText=new Map();
const ICON={save:'M6 4h12v16l-6-4-6 4z',share:'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7'};
function icon(n){const N='http://www.w3.org/2000/svg',s=document.createElementNS(N,'svg'),p=document.createElementNS(N,'path');s.setAttribute('viewBox','0 0 24 24');p.setAttribute('d',ICON[n]);s.append(p);return s}

// Netzwerk läuft über den Android-Teil (keine CORS-Sperre)
window.onFetch=(id,ok,text,url)=>{const w=waiting[id];if(!w)return;delete waiting[id];ok?w[0](w[2]?{text,url}:text):w[1](Error(text))};
const get=(url,page)=>new Promise((a,b)=>{const id=++seq;waiting[id]=[a,b,page];setTimeout(()=>window.onFetch(id,false,'Zeitüberschreitung'),30000);page?Native.page(id,url):Native.fetch(id,url)});

const plain=h=>{const d=new DOMParser().parseFromString(h||'','text/html');d.querySelectorAll('script,style').forEach(x=>x.remove());return d.body.textContent.replace(/\s+/g,' ').trim()};
const https=(u,base)=>{try{const x=new URL(u,base);if(x.protocol==='http:')x.protocol='https:';return x.protocol==='https:'?x.href:''}catch{return''}};
function parse(xml,f){
 const doc=new DOMParser().parseFromString(xml.replace(/^[\uFEFF\s]+/,''),'text/xml');
 if(doc.querySelector('parsererror'))throw Error('Feed nicht lesbar');
 const out=[];
 for(const n of [...doc.getElementsByTagNameNS('*','item'),...doc.getElementsByTagNameNS('*','entry')].slice(0,40)){
  const kids=[...n.children],k=(...a)=>{for(const t of a){const e=kids.find(e=>e.nodeName.toLowerCase()===t);if(e&&e.textContent.trim())return e.textContent.trim()}return''};
  const la=kids.filter(e=>e.localName==='link'&&e.getAttribute('href'));
  const l=la.find(e=>(e.getAttribute('rel')||'alternate')==='alternate')||la[0];
  const link=https(k('link')||(l&&l.getAttribute('href'))||k('guid','id'),f.url),title=plain(k('title'));
  if(!link||!title)continue;
  const html=k('description','summary')||k('content:encoded','content');
  let img='';
  for(const e of n.getElementsByTagName('*')){const u=e.getAttribute('url');if(u&&(/thumbnail/i.test(e.localName)||/image/.test((e.getAttribute('type')||'')+(e.getAttribute('medium')||''))||/\.(jpe?g|png|webp)(\?|$)/i.test(u))){img=u;break}}
  if(!img){const m=new DOMParser().parseFromString(html+k('content:encoded','content'),'text/html');
   for(const i of m.images)if(!(i.getAttribute('width')<50&&i.getAttribute('width'))&&!/pixel|count|vgwort|\.gif/i.test(i.getAttribute('src')||'')){img=i.getAttribute('src')||'';break}}
  let t=Date.parse(k('pubdate','published','dc:date','updated'));if(!t||t>Date.now()+36e5)t=t?Date.now():0;
  const sum=plain(html).slice(0,280),hay=title+' '+sum;
  const cats=[f.cat];for(const c in WORDS)if(c!==f.cat&&WORDS[c].test(hay))cats.push(c);
  const id=link.split('#')[0].replace(/[?&](utm_|wt_|seite=|rss)[^&]*/g,''),full=k('content:encoded','content');
  if(full.length>1500)feedText.set(id,full);
  out.push({id,title,link,sum,img:img?https(img,link):'',t,src:f.name,fid:f.id,cats});
 }
 if(!out.length)throw Error('Keine Meldungen gefunden');
 return out;
}
const norm=s=>s.toLowerCase().replace(/[^a-z0-9äöüß]/g,'');
async function refresh(){
 if(busy)return;busy=true;errs={};head();
 const act=FEEDS.filter(f=>on[f.id]);let okc=0;
 await Promise.all(act.map(async f=>{try{const n=parse(await get(f.url),f);okc++;merge(n)}catch(e){errs[f.id]=e.message}}));
 if(okc){stamp=Date.now();save('stamp',stamp);save('items',items)}
 busy=false;render();
}
function merge(n){
 const ids=new Set(),tt=new Set(),min=Date.now()-14*864e5,keep=[];
 for(const i of [...n,...items].sort((a,b)=>b.t-a.t)){const k=norm(i.title);if(ids.has(i.id)||tt.has(k)||(i.t&&i.t<min))continue;ids.add(i.id);tt.add(k);keep.push(i)}
 items=keep.slice(0,700);
}
const ago=t=>{if(!t)return'';const m=Math.max(0,Math.round((Date.now()-t)/6e4));if(m<1)return'gerade eben';if(m<60)return'vor '+m+' Min.';if(m<1440)return'vor '+Math.round(m/60)+' Std.';return new Date(t).toLocaleDateString('de-DE',{day:'numeric',month:'short'})};
const day=t=>{if(!t)return'Ohne Datum';const a=new Date().setHours(0,0,0,0),b=new Date(t).setHours(0,0,0,0),d=Math.round((a-b)/864e5);return d<=0?'Heute':d===1?'Gestern':new Date(t).toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})};
function head(){
 $('#reload').classList.toggle('busy',busy);
 const n=Object.keys(errs).length;
 $('#stand').textContent=busy?'Lade Nachrichten …':stamp?'Aktualisiert '+ago(stamp)+(n?` · ${n} Quelle${n>1?'n':''} nicht erreichbar`:''):n?'Keine Verbindung':'';
 $('#tabs').classList.toggle('hide',view!=='news');$('#q').classList.toggle('hide',view==='src');
 document.querySelectorAll('nav button').forEach(b=>b.dataset.v===view?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===cat));
}
function card(i,lead){
 const c=cat!=='all'&&view==='news'?cat:i.cats.find(c=>c!=='tech')||'tech',a=el('article',c+(lead?' lead':'')+(read.has(i.id)?' read':'')),o=el('button','open'),d=el('div');
 d.append(el('h3','',i.title));if(i.sum&&norm(i.sum)!==norm(i.title))d.append(el('p','sum',i.sum));o.append(d);
 if(i.img){const p=el('img');p.alt='';p.loading='lazy';p.referrerPolicy='no-referrer';p.onerror=()=>p.remove();p.src=i.img;o.append(p)}
 o.onclick=()=>{read.add(i.id);save('read',[...read].slice(-1500));a.classList.add('read');openArt(i)};
 const m=el('div','meta'),s=el('span');s.append(el('b','',CATS[c]),' · '+i.src+(i.t?' · '+ago(i.t):''));
 const ac=el('div','acts'),b=el('button','icon'),h=el('button','icon'),is=()=>saved.some(x=>x.id===i.id);
 b.append(icon('save'));b.setAttribute('aria-label','Merken');b.setAttribute('aria-pressed',is());
 b.onclick=()=>{saved=is()?saved.filter(x=>x.id!==i.id):[i,...saved];save('saved',saved);b.setAttribute('aria-pressed',is());if(view==='saved')render()};
 h.append(icon('share'));h.setAttribute('aria-label','Teilen');h.onclick=()=>Native.share(i.title,i.link);
 ac.append(b,h);m.append(s,ac);a.append(o,m);return a;
}
function empty(t,btn,fn){const e=el('div','empty');e.append(el('p','',t));if(btn){const b=el('button','',btn);b.onclick=fn;e.append(b)}return e}
function render(){
 head();const M=$('#main');M.replaceChildren();
 if(view==='src')return sources(M);
 const q=$('#q').value.trim().toLowerCase();
 let l=view==='saved'?saved:items.filter(i=>on[i.fid]&&(cat==='all'?i.cats.some(c=>c!=='tech'):i.cats.includes(cat)));
 if(q)l=l.filter(i=>(i.title+' '+i.sum+' '+i.src).toLowerCase().includes(q));
 if(!l.length){
  if(q)M.append(empty(`Nichts gefunden zu „${q}“.`));
  else if(view==='saved')M.append(empty('Noch nichts gemerkt. Tippe bei einer Meldung auf das Lesezeichen.'));
  else if(busy)M.append(empty('Nachrichten werden geladen …'));
  else if(!FEEDS.some(f=>on[f.id]))M.append(empty('Alle Quellen sind ausgeschaltet.','Quellen auswählen',()=>go('src')));
  else if(items.length)M.append(empty('Keine Meldungen zu diesem Thema.'));
  else M.append(empty('Keine Nachrichten geladen. Prüfe deine Internetverbindung.','Erneut versuchen',refresh));
  return}
 let last='';
 l.slice(0,limit).forEach((i,x)=>{const d=day(i.t);if(view==='news'&&d!==last){M.append(el('h2','',d));last=d}M.append(card(i,view==='news'&&!q&&x===0&&i.img))});
 if(l.length>limit){const b=el('button','more','Mehr anzeigen');b.onclick=()=>{limit+=40;const y=scrollY;render();scrollTo(0,y)};M.append(b)}
}
function sources(M){
 M.append(el('p','note','Wähle, woher die Nachrichten kommen. Englische Quellen sind am Anfang ausgeschaltet.'));
 for(const [lg,n] of [['de','Deutsche Quellen'],['en','Englische Quellen']]){
  M.append(el('h2','',n));
  for(const f of FEEDS.filter(f=>f.lang===lg)){
   const l=el('label'),t=el('span','',f.name),c=el('input');t.append(el('small',errs[f.id]?'err':'',errs[f.id]?'Nicht erreichbar: '+errs[f.id]:CATS[f.cat]));
   c.type='checkbox';c.checked=on[f.id];c.onchange=()=>{on[f.id]=c.checked;save('on',on);dirty=true};l.append(t,c);M.append(l)}
 }
 M.append(el('p','note','Die App zeigt Überschrift und Kurztext aus den öffentlichen Feeds. Beim Antippen lädt sie den frei zugänglichen Artikel direkt von der Seite des Anbieters.'));
}
let dirty=false;
function go(v){view=v;limit=40;render();scrollTo(0,0);if(v!=='src'&&dirty){dirty=false;refresh()}}
window.onBack=()=>{if(!$('#sheet').classList.contains('hide')){sheet(false);return true}if(cur){closeArt();return true}if($('#q').value){$('#q').value='';render();return true}if(view!=='news'){go('news');return true}if(cat!=='all'){cat='all';render();return true}return false};
window.onResumeApp=()=>{if(cur&&retry)showArt(cur);if(Date.now()-stamp>30*6e4)refresh();else head()};
for(const c in CATS){const b=el('button','',CATS[c]);b.dataset.c=c;b.onclick=()=>{cat=c;limit=40;render();scrollTo(0,0);b.scrollIntoView({inline:'center',block:'nearest'})};$('#tabs').append(b)}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>go(b.dataset.v));
$('#q').oninput=()=>{limit=40;render()};$('#reload').onclick=refresh;

// ---------- Leseansicht ----------
let cur=null,retry=false,arts=load('arts',[]);
const btn=(c,t,f)=>{const b=el('button',c,t);b.onclick=f;return b};
function openArt(i){
 cur=i;document.body.classList.add('lock');$('#reader').classList.remove('hide');
 const T=$('#rtools');while(T.children.length>1)T.lastChild.remove();
 const is=()=>saved.some(x=>x.id===i.id),b=btn('icon',null,()=>{saved=is()?saved.filter(x=>x.id!==i.id):[i,...saved];save('saved',saved);b.setAttribute('aria-pressed',is());render()});
 b.append(icon('save'));b.setAttribute('aria-label','Merken');b.setAttribute('aria-pressed',is());
 const h=btn('icon',null,()=>Native.share(i.title,i.link));h.append(icon('share'));h.setAttribute('aria-label','Teilen');T.append(b,h);
 showArt(i);$('#reader').scrollTop=0;$('#reader').focus();
}
function closeArt(){cur=null;retry=false;$('#reader').classList.add('hide');document.body.classList.remove('lock');$('#art').replaceChildren()}
const consent=u=>/zustimmung|consent|privacy-?gate/i.test(u);
async function showArt(i){
 retry=false;const c=arts.find(a=>a.id===i.id);
 if(c)return paint(i,c);
 paint(i,null);let r=null,why='';
 try{const p=await get(i.link,true);
  if(consent(p.url))why='consent';else r=extractArticle(p.text,p.url,DOMParser,Readability)}
 catch(e){why=e.message||'Fehler'}
 const ft=feedText.get(i.id);
 if(ft&&(!r||r.len<500)){try{const x=extractArticle('<html><head></head><body><article>'+ft+'</article></body></html>',i.link,DOMParser,Readability);if(x.len>(r?r.len:300))r=x}catch{}}
 if(!cur||cur.id!==i.id)return;
 if(!r||r.len<300){retry=true;return paint(i,{fail:why||'short',blocks:[]})}
 const a={id:i.id,blocks:r.blocks,paid:r.paid,more:r.more,hero:r.hero};
 // Gemerkte Artikel bleiben offline lesbar, sonst die letzten 25
 const keep=new Set(saved.map(s=>s.id));arts=[a,...arts.filter(x=>x.id!==i.id)].filter((x,n)=>n<25||keep.has(x.id)).slice(0,60);save('arts',arts);
 paint(i,a);
}
const pic=(src,alt)=>{const p=el('img');p.alt=alt||'';p.referrerPolicy='no-referrer';p.loading='lazy';p.onerror=()=>p.remove();p.onload=()=>{if(p.naturalWidth<260)p.classList.add('small')};p.src=src;return p};
const key=u=>{try{return new URL(u).pathname.split('/').pop().replace(/[-_]?\d+x\d+|\.\w+$/g,'')}catch{return u}};
function paint(i,a){
 const A=$('#art'),top=$('#reader').scrollTop;A.replaceChildren(el('h1','',i.title),el('p','by',i.src+(i.t?' · '+new Date(i.t).toLocaleString('de-DE',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}):'')));
 const B=a?a.blocks:[],hero=(a&&a.hero)||i.img;
 const first=B.findIndex(b=>b.k==='img');
 if(hero&&!(first>=0&&first<3)&&!B.some(b=>b.k==='img'&&key(b.src)===key(hero)))A.append(pic(hero));
 if(!a){A.append(el('p','teaser',i.sum));for(let n=0;n<6;n++)A.append(el('div','wait'));A.setAttribute('aria-busy','true');return}
 A.removeAttribute('aria-busy');
 B.forEach((b,n)=>{
  if(b.k==='img')return A.append(pic(b.src,b.alt));
  if(b.k==='table'){const w=el('div','tw'),t=el('table');for(const r of b.rows){const tr=el('tr');r.forEach(c=>tr.append(el('td','',c)));t.append(tr)}w.append(t);return A.append(w)}
  const tx=b.r.map(r=>r.t).join('');if(n<4&&norm(tx)===norm(i.title))return;
  const e=el(b.k==='h'?'h2':b.k==='pre'?'pre':'p',b.k==='h'||b.k==='p'||b.k==='pre'?'':b.k);
  for(const r of b.r){let x=document.createTextNode(r.t);const wrap=t=>{const w=el(t);w.append(x);x=w;return w};
   if(r.b)wrap('strong');if(r.i)wrap('em');if(r.u){const l=wrap('a');l.href=r.u;l.onclick=ev=>{ev.preventDefault();Native.web(r.u)}}
   e.append(x)}
  A.append(e)});
 const info=el('div','info'),orig=t=>btn('second',t,()=>Native.web(i.link));
 if(a.fail){
  A.append(el('p','teaser',i.sum));const net=/Verbindung|Zeitüber/.test(a.fail);
  info.append(el('p','',a.fail==='consent'?i.src+' zeigt Artikel erst, wenn du dort den Datenschutz-Hinweis beantwortet hast. Das machst du einmal hier in der App. Danach gehst du zurück und der Artikel wird geladen.'
   :net?'Keine Internetverbindung. Der Artikel wurde noch nicht geladen.':'Dieser Artikel lässt sich nicht in die Leseansicht laden. Du kannst die Originalseite hier in der App lesen.'));
  info.append(net?btn('main','Erneut versuchen',()=>showArt(i)):btn('main',a.fail==='consent'?'Hinweis öffnen':'Originalseite in der App öffnen',()=>Native.web(i.link)));
 }else{
  if(a.paid)info.append(el('p','','Der Anbieter bietet diesen Artikel ganz oder teilweise nur mit Abo an. Hier steht der frei zugängliche Teil.'));
  else if(a.more)info.append(el('p','','Der Artikel kann auf der Originalseite weitere Seiten haben.'));
  info.append(el('p','','Quelle: '+i.src),orig('Originalseite in der App öffnen'));
 }
 A.append(info);$('#reader').scrollTop=top;
}
$('#back').onclick=()=>closeArt();

// ---------- Schrift ----------
const FONTS={standard:['Standard','Roboto,sans-serif',''],lesbar:['Gut lesbar','Lesbar,sans-serif','x'],serif:['Buch','"Noto Serif",serif','x'],schmal:['Schmal','sans-serif-condensed,"Roboto Condensed",sans-serif','x']};
const GAPS={eng:['Eng',1.4],normal:['Normal',1.6],weit:['Weit',1.85]};
let look=Object.assign({size:18,font:'standard',gap:'normal'},load('look',{}));
function apply(){
 const R=document.documentElement.style,F=FONTS[look.font]||FONTS.standard,G=GAPS[look.gap]||GAPS.normal;
 R.setProperty('--fs',look.size+'px');R.setProperty('--ff',F[1]);F[2]?R.setProperty('--hf',F[1]):R.removeProperty('--hf');R.setProperty('--lh',G[1]);
 $('#size').value=look.size;$('#sizeout').textContent=look.size;save('look',look);
 document.querySelectorAll('#fonts button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===look.font));
 document.querySelectorAll('#gaps button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===look.gap));
}
for(const k in FONTS){const b=btn('',FONTS[k][0],()=>{look.font=k;apply()});b.dataset.k=k;b.style.fontFamily=FONTS[k][1];$('#fonts').append(b)}
for(const k in GAPS){const b=btn('',GAPS[k][0],()=>{look.gap=k;apply()});b.dataset.k=k;$('#gaps').append(b)}
const setSize=n=>{look.size=Math.min(32,Math.max(14,n));apply()};
$('#size').oninput=e=>setSize(+e.target.value);$('#minus').onclick=()=>setSize(look.size-1);$('#plus').onclick=()=>setSize(look.size+1);
const sheet=o=>{$('#sheet').classList.toggle('hide',!o);$('#shade').classList.toggle('hide',!o)};
document.querySelectorAll('[data-aa]').forEach(b=>b.onclick=()=>sheet(true));$('#done').onclick=$('#shade').onclick=()=>sheet(false);
apply();
render();refresh();
