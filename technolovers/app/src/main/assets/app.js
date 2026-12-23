'use strict';
const G={chill:'Chill & Deep',house:'House',techno:'Techno',trance:'Trance',dance:'Dance & EDM',bass:'Bass',hard:'Hard'};
const COL={chill:'#8fd3e8',house:'#ffb81c',techno:'#edebe4',trance:'#b7a8ff',dance:'#ff7fae',bass:'#7be0a0',hard:'#ff5a36'};
const S=STATIONS.map(([slug,name,g,desc],i)=>({slug,name,g,desc,i}));
const FQ=['31','62','125','250','500','1k','2k','4k','8k','16k'];
const PRE={Neutral:[0,0,0,0,0,0,0,0,0,0],Club:[4,5,4,1,0,-1,0,2,3,3],Bassdruck:[7,7,5,2,0,0,0,0,1,1],Kristall:[0,0,-1,-1,0,1,3,5,6,6],Gesang:[-3,-2,-1,1,3,4,4,3,1,0],Weich:[2,2,1,0,0,-1,-2,-3,-4,-5],Kopfhörer:[3,3,2,0,-1,0,1,2,4,3],Handylautsprecher:[-8,-6,2,4,3,1,1,2,2,0]};
const $=s=>document.querySelector(s);
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
let st={idx:load('idx',16),want:false,playing:false,song:'',error:'',volume:1,sleep:0,held:false,home:-1,back:0},favs=load('favs',[]),filter='all',q='',view='sender',full=false,waitSince=0,sleepGot=0;
let snd=Object.assign({on:true,gain:[...PRE.Neutral],bass:0,width:1,balance:0,level:false},load('sound',{}));
function el(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function svg(d,c){const N='http://www.w3.org/2000/svg',s=document.createElementNS(N,'svg'),p=document.createElementNS(N,'path');s.setAttribute('viewBox','0 0 24 24');p.setAttribute('d',d);if(c)p.setAttribute('class',c);s.append(p);return s}
const HEART='M12 20s-7.500-4.600-8.800-9.400C2.300 7.200 4.300 5 6.900 5 8.900 5 10.700 6.200 12 8c1.300-1.800 3.100-3 5.100-3 2.600 0 4.600 2.200 3.700 5.600C19.500 15.400 12 20 12 20z';
const PLAY='M7 4.500v15l12-7.500z',PAUSE='M8 5v14M16 5v14',WAIT='M12 4a8 8 0 1 0 8 8';
const LOGO='M2.840 6.920V14.360M6.560 3.200V18.080M10.280 3.200V21.180M14 6.920V24.280M17.720 3.200V21.180M21.440 3.200V18.080M25.160 6.920V14.360';
const cur=()=>S[st.idx]||S[0];
const back=()=>Math.max(0,Math.round(st.back-(Date.now()-sleepGot)/1000));
const awayText=()=>(st.byApp?'Werbung erkannt':'Werbepause')+'. Zurück zu '+S[st.home].name+' in '+clock(back());
const status=()=>st.error?st.error+'. Tippe auf Abspielen.':!st.want?'Pausiert':st.held?'Unterbrochen, geht gleich weiter':st.playing?(st.song||'Läuft live'):waitSince&&Date.now()-waitSince>9000?'Kein Empfang. Ich verbinde weiter …':'Verbinde …';
const clock=s=>{const m=Math.floor(s/60);return m>=60?Math.floor(m/60)+':'+String(m%60).padStart(2,'0')+' h':m+':'+String(Math.floor(s%60)).padStart(2,'0')};
const left=()=>st.sleep?Math.max(0,Math.round(st.sleep-(Date.now()-sleepGot)/1000)):0;

window.onState=s=>{const o=st;st=s;save('idx',s.idx);sleepGot=Date.now();
 if(s.want&&!s.playing){if(!waitSince)waitSince=Date.now()}else waitSince=0;
 paint();if(view==='sender'&&o.idx!==s.idx)mark();if(view==='titel'&&o.song!==s.song)render()};
window.onBack=()=>{if(!$('#sheet').classList.contains('hide')){sheet(false);return true}if(full){open(false);return true}if(view!=='sender'){go('sender');return true}if(q||filter!=='all'){q='';filter='all';render();return true}return false};

function icon(b,sz){const d=st.want?(st.playing||st.held?PAUSE:WAIT):PLAY,v=svg(d,d===PLAY?'fill':'');if(d===WAIT)v.classList.add('spin');if(d===PAUSE)v.style.strokeWidth=4;b.replaceChildren(v);b.setAttribute('aria-label',st.want?'Pause':'Abspielen')}
let lastIcon='';
function paint(){
 const c=cur(),t=status(),k=[st.want,st.playing,st.held].join();
 for(const n of['mini','miniPlay','full'])for(const g in G)$('#'+n).classList.toggle(g,g===c.g);
 const aw=st.home>=0&&!!S[st.home];$('#away').classList.toggle('hide',!aw);if(aw)$('#awayT').textContent=awayText();$('#fad').textContent=aw?'Anderer Sender':'Werbung';$('#fad').setAttribute('aria-label',aw?'Nächster Ersatzsender':'Werbung überspringen');
 $('#miniName').textContent=c.name;$('#miniSong').textContent=aw&&st.playing?awayText():t;
 if(k!==lastIcon){lastIcon=k;icon($('#miniPlay'));icon($('#play'))}
 $('#fname').textContent=c.name;$('#fname').classList.toggle('long',c.name.length>16);$('#fdesc').textContent=c.desc;fit();
 const F=$('#fsong'),m=st.playing&&st.song?st.song.split(' - '):null;
 F.replaceChildren(...(m&&m.length>1?[m.slice(1).join(' - '),el('span','',m[0])]:[t]));
 const real=!!st.song&&st.song!=='Werbung';$('#ffind').classList.toggle('hide',!real);$('#fshare').classList.toggle('hide',!real);
 heart($('#ffav'),c);const V=$('#vol');if(document.activeElement!==V||!dragVol){V.value=Math.round(st.volume*100);V.style.setProperty('--p',V.value+'%')}
 $('#fleft').textContent=st.sleep?clock(left()):'';
 if(full)Native.bar(COL[c.g],true);
 loop();
}
function heart(b,s){const f=favs.includes(s.slug);if(!b.firstChild)b.append(svg(HEART,'hf'));b.setAttribute('aria-pressed',f);b.setAttribute('aria-label',f?s.name+' aus Favoriten entfernen':s.name+' als Favorit merken')}
function fav(s){favs=favs.includes(s.slug)?favs.filter(x=>x!==s.slug):[...favs,s.slug];save('favs',favs)}
function choose(i){if(i===st.idx&&st.want)return open(true);waitSince=Date.now();Native.select(i);st={...st,idx:i,want:true,playing:false,song:'',error:'',home:-1};paint();mark()}
const mark=()=>document.querySelectorAll('.row').forEach(r=>{const a=+r.dataset.i===st.idx;r.classList.toggle('act',a);a?r.setAttribute('aria-current','true'):r.removeAttribute('aria-current')});
// Vor/Zurück: durch die Favoriten, wenn ein Favorit läuft und es mehrere gibt, sonst durch alle
function step(d){const L=favs.length>1&&favs.includes(cur().slug)?S.filter(s=>favs.includes(s.slug)):S,p=L.indexOf(cur());const n=L[(p+d+L.length)%L.length];if(n.i!==st.idx)choose(n.i)}

function render(){const V=$('#view');V.replaceChildren();document.querySelectorAll('nav button').forEach(b=>b.dataset.v===view?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));({sender,klang,titel})[view](V)}
function go(v){view=v;render();$('#view').scrollTop=0}

function sender(V){
 const B=el('div','brand'),lg=svg(LOGO);lg.setAttribute('viewBox','0 0 28 26');B.append(lg,el('h1','','Technolovers'));
 const w=el('div','search'),i=el('input');i.type='search';i.placeholder='Sender suchen';i.setAttribute('aria-label','Sender suchen');i.value=q;i.oninput=()=>{q=i.value;list()};w.append(i);
 const F=el('div','filter'),L=el('div');
 const chips=()=>{const x=F.scrollLeft;F.replaceChildren(...[['all','Alle'],['fav','Favoriten'],...Object.entries(G)].map(([k,n])=>{const b=el('button',k,n);b.setAttribute('aria-pressed',filter===k);b.onclick=()=>{filter=k;chips();list();V.scrollTop=0};return b}));F.scrollLeft=x};
 const list=()=>{L.replaceChildren();const t=q.trim().toLowerCase();
  const X=S.filter(s=>(filter==='all'||(filter==='fav'?favs.includes(s.slug):s.g===filter))&&(!t||(s.name+' '+s.desc+' '+G[s.g]+' '+s.slug).toLowerCase().includes(t)));
  if(!X.length)return L.append(el('p','empty',filter==='fav'&&!favs.length?'Noch keine Favoriten. Tippe bei einem Sender auf das Herz.':'Kein Sender gefunden.'));
  let g='';for(const s of X){if(s.g!==g){g=s.g;L.append(el('h2','grp '+g,G[g]))}
   const r=el('div','row '+s.g),b=el('button','go'),h=el('button','ib');r.dataset.i=s.i;b.append(el('span','nm',s.name),el('span','ds',s.desc));b.onclick=()=>choose(s.i);
   heart(h,s);h.onclick=()=>{fav(s);heart(h,s);if(filter==='fav')list();paint()};r.append(b,h);L.append(r)}
  mark()};
 chips();list();V.append(B,w,F,L);
}

const db=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(Number.isInteger(v)?0:1).replace('.',',');
let ad=Object.assign({secs:120,auto:false},load('ad',{}));function setAd(){save('ad',ad);Native.adSecs(ad.secs);Native.adAuto(!!ad.auto)}
let sndT=0;function setSnd(){save('sound',snd);clearTimeout(sndT);sndT=setTimeout(()=>Native.sound(JSON.stringify(snd)),40)}
function sw(t,sub,get,set){const b=el('button','sw'),s=el('span','',t);b.setAttribute('role','switch');if(sub)s.append(el('small','',sub));b.append(s,el('i'));const p=()=>b.setAttribute('aria-checked',!!get());b.onclick=()=>{set(!get());p();setSnd()};p();return b}
function klang(V){
 const P=el('div','pad '+cur().g);P.append(el('h1','','Klang'));const off=()=>P.classList.toggle('off',!snd.on);
 P.append(sw('Klangregelung',null,()=>snd.on,v=>{snd.on=v;off()}));
 const C=el('div','chips'),bands=[];
 const mine=()=>Object.keys(PRE).find(k=>PRE[k].every((v,i)=>v===snd.gain[i]));
 const chips=()=>{const m=mine();[...C.children].forEach(b=>b.setAttribute('aria-pressed',b.textContent===m))};
 for(const k in PRE){const b=el('button','',k);b.onclick=()=>{snd.gain=[...PRE[k]];snd.on=true;P.querySelector('.sw').setAttribute('aria-checked',true);off();bands.forEach(f=>f());chips();setSnd()};C.append(b)}
 const E=el('div','eq');
 FQ.forEach((f,i)=>{const b=el('div','band'),v=el('div','v'),t=el('div','trk'),u=el('u'),s=el('s');t.append(u,s);b.append(v,t,document.createTextNode(f));b.tabIndex=0;b.setAttribute('role','slider');b.setAttribute('aria-label',f.replace('k','000')+' Hertz');b.setAttribute('aria-valuemin',-12);b.setAttribute('aria-valuemax',12);
  const p=()=>{const g=snd.gain[i],y=(12-g)/24*100;v.textContent=db(g);s.style.top=y+'%';u.style.top=Math.min(50,y)+'%';u.style.height=Math.abs(50-y)+'%';b.setAttribute('aria-valuenow',g)};bands.push(p);p();
  const set=g=>{g=Math.max(-12,Math.min(12,Math.round(g*2)/2));if(Math.abs(g)<.6)g=0;if(g!==snd.gain[i]){snd.gain[i]=g;p();chips();setSnd()}};
  const mv=e=>{const r=t.getBoundingClientRect();set(12-(e.clientY-r.top)/r.height*24)};
  t.onpointerdown=e=>{t.setPointerCapture(e.pointerId);mv(e)};t.onpointermove=e=>{if(t.hasPointerCapture(e.pointerId))mv(e)};
  b.onkeydown=e=>{const d={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[e.key];if(d){e.preventDefault();set(snd.gain[i]+d)}};E.append(b)});
 const X=el('div','fx'),rg=(n,a,b,s,k,f)=>{const l=el('div','lab'),o=el('output'),r=el('input');l.append(el('span','',n),o);r.type='range';r.min=a;r.max=b;r.step=s;r.value=snd[k];r.setAttribute('aria-label',n);const p=()=>{o.textContent=f(snd[k]);r.style.setProperty('--p',(snd[k]-a)/(b-a)*100+'%');r.setAttribute('aria-valuetext',o.textContent)};r.oninput=()=>{snd[k]=+r.value;p();setSnd()};p();let old=0;r.onpointerdown=()=>old=snd[k];r.onpointercancel=()=>{r.value=snd[k]=old;p();setSnd()};/* war nur Scrollen */X.append(l,r)};
 rg('Bass-Verstärkung',0,12,1,'bass',v=>v?'+'+v+' dB':'Aus');
 rg('Stereobreite',0,2,.1,'width',v=>v===0?'Mono':v===1?'Normal':Math.round(v*100)+' %');
 rg('Balance',-1,1,.1,'balance',v=>Math.abs(v)<.05?'Mitte':(v<0?'Links ':'Rechts ')+Math.round(Math.abs(v)*100)+' %');
 X.append(sw('Lautstärke angleichen','Leise Stellen lauter, laute leiser. Gut abends und im Auto.',()=>snd.level,v=>snd.level=v),sw('Balken im Player','Bewegen sich zur Musik.',()=>viz,v=>{viz=v;save('viz',v)}));
 const R=el('button','line','Alles zurücksetzen');R.onclick=()=>{snd={on:true,gain:[...PRE.Neutral],bass:0,width:1,balance:0,level:false};setSnd();const y=V.scrollTop;render();V.scrollTop=y};

 const A=el('div'),D=el('div','chips'),dur=()=>[...D.children].forEach(b=>b.setAttribute('aria-pressed',+b.dataset.s===ad.secs));
 A.append(el('h2','','Werbepause'),el('p','note','Tippe im Player auf „Werbung“. Die App wechselt zu einem ähnlichen Sender und kommt von selbst zurück nach:'));
 for(const[s,n]of[[60,'1 Min.'],[120,'2 Min.'],[180,'3 Min.'],[300,'5 Min.']]){const b=el('button','',n);b.dataset.s=s;b.onclick=()=>{ad.secs=s;setAd();dur()};D.append(b)}
 A.append(D);dur();
 A.append(sw('Automatisch umschalten','Test: Die App achtet auf viel Sprache ohne Beat. Sie braucht dafür etwa 20 Sekunden und kann sich irren.',()=>ad.auto,v=>{ad.auto=v;setAd()}));
 P.append(C,E,X,R,A);off();chips();V.append(P);
}

function titel(V){
 const P=el('div','pad');P.append(el('h1','','Titelliste'));V.append(P);let H=[];try{H=JSON.parse(Native.history())}catch{}
 if(!H.length)return V.append(el('p','empty','Hier erscheinen die Titel, die du gehört hast.'));
 for(const h of H){const r=el('div','hist'),d=el('div','',h.t),b=el('button','ib');const t=new Date(h.at),td=new Date().toDateString()===t.toDateString();
  d.append(el('small','',h.s+' · '+t.toLocaleString('de-DE',td?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})));
  b.append(svg('M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20 20'));b.setAttribute('aria-label',h.t+' bei YouTube suchen');b.onclick=()=>Native.search(h.t);r.append(d,b);V.append(r)}
 const c=el('button','line','Liste leeren');c.onclick=()=>{Native.clearHistory();setTimeout(render,150)};const w=el('div','pad');w.append(c);V.append(w);
}

// Sendername so groß wie möglich, aber nie mitten im Wort getrennt
let fitted='';function fit(){const e=$('#fname'),k=e.textContent+innerWidth;if(!full||k===fitted)return;fitted=k;e.style.overflowWrap='normal';e.style.wordBreak='normal';e.style.hyphens='none';e.style.fontSize='';let z=parseFloat(getComputedStyle(e).fontSize);while(e.scrollWidth>e.clientWidth&&z>30)e.style.fontSize=(z-=2)+'px'}
function open(o){full=o;$('#full').classList.toggle('hide',!o);if(o)fit();o?Native.bar(COL[cur().g],true):Native.bar('#101012',false);if(o)$('#fclose').focus({preventScroll:true});loop()}
// ---- Spektrum: läuft nur, wenn der große Player sichtbar ist und Musik spielt ----
// Eigener Schalter statt Systemeinstellung: Viele Handys schalten Animationen ab (z. B. Akkusparen), die Balken sollen trotzdem laufen
let viz=load('viz',true);const N=28;let run=false,h=new Array(N).fill(0);
function draw(){const c=$('#bars'),d=devicePixelRatio||1,w=c.clientWidth*d,H=c.clientHeight*d;if(!w)return;if(c.width!==w||c.height!==H){c.width=w;c.height=H}
 const x=c.getContext('2d'),s=w/N;x.clearRect(0,0,w,H);x.fillStyle='#101012';for(let i=0;i<N;i++){const b=Math.max(3*d,h[i]/100*H);x.fillRect(i*s,H-b,s*.68,b)}}
function loop(){if(!full){return}if(run)return;if(!viz||document.hidden||!st.playing){h.fill(0);draw();return}
 run=true;let t0=0;const f=t=>{if(!full||!viz||document.hidden||!st.playing){run=false;h.fill(0);if(full)draw();return}
  if(t-t0>38){t0=t;const v=Native.spectrum(N).split(',');for(let i=0;i<N;i++)h[i]=Math.max(+v[i]||0,h[i]-7);draw()}requestAnimationFrame(f)};requestAnimationFrame(f)}
document.addEventListener('visibilitychange',loop);addEventListener('resize',()=>{fit();if(full&&!run)draw()});

let dragVol=false;const V=$('#vol');V.onpointerdown=()=>dragVol=true;V.onpointerup=V.onpointercancel=()=>dragVol=false;V.oninput=()=>{V.style.setProperty('--p',V.value+'%');Native.volume(V.value/100)};
$('#mini').onclick=()=>open(true);$('#fclose').onclick=()=>open(false);$('#miniPlay').onclick=$('#play').onclick=()=>Native.toggle();
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
$('#ffav').onclick=()=>{fav(cur());heart($('#ffav'),cur());if(view==='sender'){const y=$('#view').scrollTop;render();$('#view').scrollTop=y}};
$('#fad').onclick=()=>Native.skipAd();$('#awayB').onclick=()=>Native.goHome();
$('#fklang').onclick=()=>{open(false);go('klang')};$('#ffind').onclick=()=>Native.search(st.song);$('#fshare').onclick=()=>Native.share(st.song+' (gehört auf Technolovers '+cur().name+')');
function sheet(o){$('#sheet').classList.toggle('hide',!o);$('#shade').classList.toggle('hide',!o);if(o)info()}
function info(){$('#sinfo').textContent=st.sleep?'Musik stoppt in '+clock(left())+'. Am Ende wird sie langsam leiser.':'Die Musik wird am Ende langsam leiser und stoppt dann.';$('#soff').classList.toggle('hide',!st.sleep)}
for(const m of[10,15,20,30,45,60,90,120]){const b=el('button','',m+' Min.');b.onclick=()=>{Native.sleep(m);sheet(false)};$('#stimes').append(b)}
$('#soff').onclick=()=>{Native.sleep(0);sheet(false)};$('#shade').onclick=()=>sheet(false);$('#ftimer').onclick=()=>sheet(true);
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>go(b.dataset.v));
setInterval(()=>{if(document.hidden)return;if(st.home>=0&&S[st.home]){$('#awayT').textContent=awayText();if(st.playing)$('#miniSong').textContent=awayText()}if(st.sleep){$('#fleft').textContent=clock(left());if(!$('#sheet').classList.contains('hide'))info()}if(waitSince&&Date.now()-waitSince>9000)paint()},1000);
Native.sound(JSON.stringify(snd));setAd();render();paint();
