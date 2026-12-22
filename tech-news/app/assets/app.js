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
const ICON={save:'M6 4h12v16l-6-4-6 4z',share:'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7'};
function icon(n){const N='http://www.w3.org/2000/svg',s=document.createElementNS(N,'svg'),p=document.createElementNS(N,'path');s.setAttribute('viewBox','0 0 24 24');p.setAttribute('d',ICON[n]);s.append(p);return s}

// Netzwerk läuft über den Android-Teil (keine CORS-Sperre)
window.onFetch=(id,ok,text)=>{const w=waiting[id];if(!w)return;delete waiting[id];ok?w[0](text):w[1](Error(text))};
const get=url=>new Promise((a,b)=>{const id=++seq;waiting[id]=[a,b];setTimeout(()=>window.onFetch(id,false,'Zeitüberschreitung'),30000);Native.fetch(id,url)});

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
  out.push({id:link.split('#')[0].replace(/[?&](utm_|wt_|seite=|rss)[^&]*/g,''),title,link,sum,img:img?https(img,link):'',t,src:f.name,fid:f.id,cats});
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
 o.onclick=()=>{read.add(i.id);save('read',[...read].slice(-1500));a.classList.add('read');Native.open(i.link)};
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
 M.append(el('p','note','Die App zeigt Überschrift und Kurztext aus den öffentlichen Feeds. Der ganze Artikel öffnet sich beim Anbieter im Browser.'));
}
let dirty=false;
function go(v){view=v;limit=40;render();scrollTo(0,0);if(v!=='src'&&dirty){dirty=false;refresh()}}
window.onBack=()=>{if($('#q').value){$('#q').value='';render();return true}if(view!=='news'){go('news');return true}if(cat!=='all'){cat='all';render();return true}return false};
window.onResumeApp=()=>{if(Date.now()-stamp>30*6e4)refresh();else head()};
for(const c in CATS){const b=el('button','',CATS[c]);b.dataset.c=c;b.onclick=()=>{cat=c;limit=40;render();scrollTo(0,0);b.scrollIntoView({inline:'center',block:'nearest'})};$('#tabs').append(b)}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>go(b.dataset.v));
$('#q').oninput=()=>{limit=40;render()};$('#reload').onclick=refresh;
render();refresh();
