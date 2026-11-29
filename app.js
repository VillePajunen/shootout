'use strict';
{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BALLS=[[1,'#c8102e','#fff'],[2,'#f5d000','#222'],[3,'#1d8a3a','#fff'],[4,'#7a4a24','#fff'],[5,'#1f4fd1','#fff'],[6,'#f08cb0','#222'],[7,'#111','#fff']];
const fmt=t=>{t=Math.max(0,Math.ceil(t));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
let S={view:'home',mode:'single',set:{frame:10,sc1:15,sc2:10,split:5,reds:15,snd:true,vol:80,voice:true},names:['Pelaaja 1','Pelaaja 2'],tnames:'',m:null,t:null};
try{const x=JSON.parse(localStorage.getItem('shootout')||'null');if(x){S=Object.assign(S,x);if(S.m)S.m.running=false;if(S.view==='watch')S.view='home';if(!S.set.reds)S.set.reds=15;if(S.set.snd===undefined)Object.assign(S.set,{snd:true,vol:80,voice:true});if(S.m&&S.m.reds===undefined)S.m=null;if(S.m)S.m.p.forEach(p=>{for(const k of['hb','fc','fp','pots','tv'])p[k]=p[k]||0})}}catch(e){}
// Kielet: [koodi, nimi omalla kielellään]. Uusi kieli: lisää tähän ja käännökset i18n.js:ään.
const LANGS=[['fi','Suomi'],['en','English']];
if(!S.lang)S.lang=/^fi\b/i.test(navigator.language||'')?'fi':'en';
const tx=str=>{if(S.lang==='fi'||typeof str!=='string')return str;const D=(window.I18N||{})[S.lang];if(!D)return str;
  const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(str),core=m[2];if(!core)return str;
  if(Object.prototype.hasOwnProperty.call(D.exact,core))return m[1]+D.exact[core]+m[3];
  for(const [re,rep] of D.patterns)if(re.test(core))return m[1]+core.replace(re,rep)+m[3];
  return str};
function translateDom(root){if(S.lang==='fi'||!root)return;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
  while(n=w.nextNode()){if(n.parentElement&&n.parentElement.closest('[data-notr]'))continue;const t=tx(n.nodeValue);if(t!==n.nodeValue)n.nodeValue=t}
  root.querySelectorAll('[aria-label],input[value]').forEach(el=>{if(el.hasAttribute('aria-label'))el.setAttribute('aria-label',tx(el.getAttribute('aria-label')));
    if(el.tagName==='INPUT'&&/^Pelaaja [12]$/.test(el.value))el.value=tx(el.value)})}
const save=()=>{try{localStorage.setItem('shootout',JSON.stringify(S))}catch(e){};pushLive()};
/* live (Firebase Realtime Database) */
const CFG=window.FIREBASE_CONFIG||null;
const baseUrl=()=>window.APP_URL||(location.origin+location.pathname);
let wsnd=false,wlastSec=null,wlastFl=null,fdb=null,srvOff=0,live=null,wref=null,wst=null,wtr=null,whost=false,wstale=false,wcode=null,wmsg='',shareOpen=false,shareMsg='',pendingWatch=null;
if(!S.hk)S.hk=Math.random().toString(36).slice(2,12);
function fb(){
  if(fdb)return fdb;
  if(!CFG||!CFG.databaseURL||!window.firebase)return null;
  try{if(!firebase.apps.length)firebase.initializeApp(CFG);fdb=firebase.database();
    fdb.ref('.info/serverTimeOffset').on('value',x=>{srvOff=x.val()||0})}catch(e){fdb=null}
  return fdb;
}
const nowS=()=>Date.now()+srvOff;
const hashCode=()=>{const x=/^#w-([a-z0-9]{4})$/.exec(location.hash||'');return x?x[1]:null};
const clean=o=>JSON.parse(JSON.stringify(o));
const cut=v=>String(v??'').slice(0,24);
let lastPush=0;
function pushLive(){
  if(!live)return;const m=S.m;let st=null,tr=null;
  if(m)st={p:m.p.map(p=>({n:cut(p.n),s:p.s,hb:p.hb})),cur:m.cur,fl:Math.round(m.frameLeft*10)/10,sl:Math.round(m.shotLeft*10)/10,run:m.running&&!m.done,viol:!!m.viol,done:!!m.done,win:m.winner,reds:m.reds,ph:m.ph,nx:m.nx,brk:m.brk,bih:!!m.bih,lim:limit(m),rem:remain(m)};
  if(S.t&&(!m||m.tref))tr={champ:S.t.champ?cut(S.t.champ):null,r:S.t.rounds.map(rd=>rd.map(x=>({a:cut(x.a),b:x.b?cut(x.b):null,w:x.w,sa:x.sa??null,sb:x.sb??null})))};
  lastPush=Date.now();
  live.set(clean({k:S.hk,t:nowS(),on:true,st,tr})).catch(()=>{});
}
const genCode=()=>Array.from({length:4},()=>'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random()*31)]).join('');
async function startLive(resume){
  const db=fb();
  if(!db){shareMsg='Live ei ole vielä käytössä: Firebase-asetukset puuttuvat tiedostosta config.js (ks. OHJE.md).';render();return}
  try{
    let c=resume&&S.lc?S.lc:null;
    for(let i=0;!c&&i<6;i++){const k=genCode();const v=(await db.ref('games/'+k).get()).val();if(!v||v.k===S.hk||nowS()-(v.t||0)>6*3600e3)c=k}
    if(!c)throw 0;
    live=db.ref('games/'+c);live.child('on').onDisconnect().set(false);
    S.lc=c;S.liveOn=true;shareMsg='';save();render();
  }catch(e){live=null;shareMsg='Live-yhteys ei onnistunut. Tarkista verkkoyhteys ja yritä uudelleen.';render()}
}
async function stopLive(){try{if(live){live.child('on').onDisconnect().cancel();await live.remove()}}catch(e){}live=null;S.liveOn=false;S.lc=null;save();render()}
function startWatch(code){
  code=String(code||'').trim().toLowerCase();
  if(!/^[a-z0-9]{4}$/.test(code)){wmsg='Anna 4-merkkinen koodi';render();return}
  const db=fb();
  if(!db){wmsg='Live ei ole vielä käytössä: Firebase-asetukset puuttuvat (config.js).';render();return}
  if(wref)wref.off();
  wcode=code;wst=null;wtr=null;whost=false;wmsg='';S.view='watch';render();
  wref=db.ref('games/'+code);
  wref.on('value',x=>{const v=x.val();
    const prev=wst;whost=!!(v&&v.on);wst=null;wtr=null;
    if(v){wst=v.st&&typeof v.st==='object'?Object.assign({},v.st,{ts:N(v.t)}):null;
      if(wsnd&&wst&&prev){if(wst.viol&&!prev.viol)SND.expire();if(wst.done&&!prev.done)SND.end();if(N(wst.lim)<N(prev.lim)&&!wst.done)SND.split();if(N(wst.p?.[0]?.s)+N(wst.p?.[1]?.s)>N(prev.p?.[0]?.s)+N(prev.p?.[1]?.s)&&wst.bih&&!prev.bih)SND.foul()}
      if(v.tr&&typeof v.tr==='object'){const r=Object.values(v.tr.r||{}).map(rd=>Object.values(rd||{}));wtr={champ:v.tr.champ||null,r}}}
    if(S.view==='watch')render()},()=>{wmsg='Seuranta katkesi';whost=false;if(S.view==='watch')render()});
}
function unwatchAll(){if(wref)wref.off();wref=null;wst=null;wtr=null;try{if(location.hash)history.replaceState(null,'',location.pathname+location.search)}catch(e){}}
const N=v=>Number.isFinite(+v)?+v:0;
function watchTour(t){
  return `<div class="card"><h2>${t.champ?'Turnauksen voittaja: '+esc(t.champ):'Turnaus'}</h2>${t.r.slice(0,20).map((rd,ri)=>`<div class="tag">Kierros ${ri+1}</div>${rd.slice(0,64).map(x=>{if(!x||typeof x!=='object')return'';const {a,b,w,sa,sb}=x;
    if(!b)return `<div class="m"><div class="who"><span class="w">${esc(a)}</span> <span class="note">vapaa vuoro</span></div></div>`;
    const c=i=>w===0||w===1?(w===i?'w':'l'):'';
    return `<div class="m"><div class="who"><div class="${c(0)}">${esc(a)}</div><div class="${c(1)}">${esc(b)}</div></div><div class="r">${w===0||w===1?N(sa)+'–'+N(sb):'<span class="note">kesken</span>'}</div></div>`}).join('')}`).reverse().join('')}</div>`;
}
function watchView(){
  const top=`<div class="top"><button data-a="unwatch">‹ Valikko</button><small>Live · ${esc(wcode)}</small><button data-a="wsound" aria-pressed="${wsnd}" class="${wsnd?'':'pri'}">${wsnd?'Äänet päällä':'Laita äänet päälle'}</button></div>`;
  if(wmsg)return top+`<div class="card" style="text-align:center"><p>${esc(wmsg)}</p></div>`;
  if(!whost&&!wst&&!wtr)return top+`<div class="card" style="text-align:center"><h2>Odotetaan kirjaajaa…</h2><p class="note">Kirjaajalla pitää olla sovellus auki ja live päällä koodilla ${esc(wcode)}.</p></div>`;
  let h=top;
  if(!whost||wstale)h+=`<div class="bih">Kirjaaja ei ole juuri nyt yhteydessä – tilanne voi olla vanha</div>`;
  if(wst){
  const w=wst,p=Array.isArray(w.p)?w.p.slice(0,2):Object.values(w.p||{}).slice(0,2),cur=N(w.cur);
  const next=w.ph==='red'?'punainen':w.ph==='color'?'väri':COL[N(w.nx)]||'';
  h+=`<div class="clock"><svg viewBox="0 0 240 240"><circle cx="120" cy="120" r="110" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="12"/><circle id="wring" class="ring" cx="120" cy="120" r="110" fill="none" stroke="var(--ink)" stroke-width="12" stroke-linecap="round" stroke-dasharray="691"/></svg>
  <div class="in"><div class="sc" id="wsc">–</div><div class="fc" id="wfc">–</div><div class="lim">laukaisukello ${N(w.lim)} s</div></div></div>
  ${w.viol&&!w.done?'<div class="bih" style="background:var(--bad);color:#fff">Aikarike</div>':''}
  ${w.bih&&!w.done&&p[cur]?`<div class="bih">Pallo kädessä: ${esc(p[cur].n)}</div>`:''}
  ${w.done?`<div class="bih">${(w.win===0||w.win===1)&&p[w.win]?esc(p[w.win].n)+' voitti':'Tasapeli – sininen pallo ratkaisee'}</div>`:''}
  <div class="pl">${p.map((x,i)=>`<div class="p ${i===cur&&!w.done?'cur':''}"><div class="n">${esc(x.n)}</div><div class="s">${N(x.s)}</div><div class="b">${i===cur&&N(w.brk)?'Breikki '+N(w.brk):N(x.hb)?'Paras '+N(x.hb):''}</div></div>`).join('')}</div>
  <div class="info"><span>Punaisia <b>${N(w.reds)}</b></span><span>Pöydällä <b>${N(w.rem)}</b></span><span>Seuraavaksi <b>${esc(next)}</b></span></div>`;
  }else if(wtr)h+=`<div class="card" style="text-align:center"><p>Ei käynnissä olevaa ottelua. Seuraava alkaa pian.</p></div>`;
  else h+=`<div class="card" style="text-align:center"><p>Kirjaaja ei ole vielä aloittanut peliä.</p></div>`;
  if(wtr)h+=watchTour(wtr);
  return h+`<p class="note" style="text-align:center">Vain katselu. Päivittyy kirjaajan laitteesta.</p>`;
}
const watchUrl=()=>baseUrl()+'#w-'+S.lc;
function shareOv(){
  const box=(title,url,txt)=>`<div class="qrbox"><h2>${title}</h2><div class="qr" data-qr="${esc(url)}"></div><p class="note" style="overflow-wrap:anywhere">${esc(url)}</p>${txt}<button data-a="copy" data-v="${esc(url)}">Kopioi linkki</button></div>`;
  return `<div class="ov"><div class="card">
  ${box('Sovelluksen linkki',baseUrl(),'<p class="note">Skannaa ja lisää kotivalikkoon: iPhonessa Safari → Jaa → Lisää Koti-valikkoon, Androidilla Chrome → ⋮ → Lisää aloitusnäytölle.</p>')}
  ${live?box(S.t&&(!S.m||S.m.tref)?'Seuraa turnausta':'Seuraa peliä',watchUrl(),`<p class="code">${esc(S.lc)}</p><p class="note">Skannaa tai avaa linkki: seuranta aukeaa suoraan. Koodin voi myös syöttää valikossa.</p><button data-a="stoplive">Lopeta live</button> `)
   :`<div class="qrbox"><h2>Seuraa peliä tai turnausta</h2><p class="note">Aloita live, niin muut voivat seurata tätä laitetta omalla puhelimellaan.</p><button class="pri" data-a="golive">Aloita live</button></div>`}
  ${shareMsg?`<p class="note">${esc(shareMsg)}</p>`:''}
  <button class="pri" style="width:100%;margin-top:12px" data-a="closeshare">Sulje</button></div></div>`;
}
function drawQR(){document.querySelectorAll('[data-qr]').forEach(el=>{try{const q=qrcode(0,'M');q.addData(el.dataset.qr);q.make();el.innerHTML=q.createSvgTag({cellSize:4,margin:0,scalable:true})}catch(e){el.textContent='QR-koodi ei latautunut – käytä linkkiä.'}})}
setInterval(()=>{if(S.view!=='watch'||!wst)return;const w=wst,el=(w.run&&!w.viol&&whost)?Math.max(0,(nowS()-w.ts)/1000):0;
  const st=nowS()-w.ts>15000;if(st!==wstale){wstale=st;render();return}
  const sl=Math.max(0,N(w.sl)-el),fl=Math.max(0,N(w.fl)-el),L=N(w.lim)||15,r=$('#wring');if(!r)return;
  r.style.strokeDashoffset=String(691*(1-(w.viol?0:sl/L)));r.style.stroke=sl<=5?'var(--bad)':sl<=L/2?'var(--warn)':'var(--ink)';
  $('#wsc').textContent=w.done?'–':Math.ceil(sl);$('#wfc').textContent=fmt(fl);
  if(wsnd&&w.run&&!w.viol&&!w.done&&whost&&!wstale){const sec=Math.ceil(sl);if(sec<=5&&sec>0&&sec!==wlastSec){wlastSec=sec;SND.tick(sec);if(sec===5)say('Viisi')}
    if(wlastFl!==null&&wlastFl>60&&fl<=60&&S.set.frame>1)SND.lastMin()}
  wlastFl=fl},200);

/* audio */
let ac=null;
const silentWav=(()=>{const n=4410,b=new ArrayBuffer(44+n*2),d=new DataView(b),w=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');d.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,44100,true);d.setUint32(28,88200,true);d.setUint16(32,2,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,n*2,true);let s='';new Uint8Array(b).forEach(x=>s+=String.fromCharCode(x));return'data:audio/wav;base64,'+btoa(s)})();
let keep=null,spoke=false;
const unlock=()=>{
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}
  try{if(!keep){keep=new Audio(silentWav);keep.loop=true;keep.setAttribute('playsinline','');keep.volume=.01}if(keep.paused)keep.play().catch(()=>{})}catch(e){}
  try{const C=window.AudioContext||window.webkitAudioContext;ac=ac||new C();if(ac.state!=='running')ac.resume();const b=ac.createBuffer(1,1,22050),src=ac.createBufferSource();src.buffer=b;src.connect(ac.destination);src.start(0)}catch(e){}
  try{if(!spoke&&window.speechSynthesis){const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u);spoke=true}}catch(e){}
};
const audioState=()=>{const en=S.lang!=='fi',a=ac?ac.state:(en?'not created':'ei luotu');return (en?'Sound: ':'Ääni: ')+(a==='running'?(en?'working':'toimii'):a)+(keep&&!keep.paused?(en?' · iOS unlock on':' · iOS-avaus päällä'):'')};
const tone=(f,d,type='square',at=0)=>{if(!S.set.snd)return;try{const C=window.AudioContext||window.webkitAudioContext;ac=ac||new C();if(ac.state!=='running')ac.resume();const t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain(),v=S.set.vol/100*.5;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.setValueAtTime(v,t+d-.03);g.gain.linearRampToValueAtTime(0,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d+.02)}catch(e){}};
const say=t=>{if(!S.set.snd||!S.set.voice)return;try{const u=new SpeechSynthesisUtterance(tx(t));u.lang=S.lang==='fi'?'fi-FI':'en-GB';u.volume=S.set.vol/100;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}};
const SND={
  start(){tone(880,.15);tone(1320,.25,'square',.17)},
  tick(sec){tone(sec<=2?1250:900,.09)},
  expire(){tone(220,.9,'sawtooth');tone(165,.9,'sawtooth');say('Aika')},
  split(){tone(660,.18);tone(880,.18,'square',.22);say('Laukaisukello '+S.set.sc2+' sekuntia')},
  lastMin(){[0,.25,.5].forEach(a=>tone(990,.15,'square',a));say('Viimeinen minuutti')},
  end(){tone(523,.35,'sawtooth');tone(392,.35,'sawtooth',.38);tone(262,.9,'sawtooth',.76);say('Frame päättyi')},
  foul(){tone(300,.25,'triangle')}
};
const beep=(f,d)=>tone(f,d);
const buzz=ms=>{try{navigator.vibrate&&navigator.vibrate(ms)}catch(e){}};
let lock=null;const wake=async()=>{try{lock=await navigator.wakeLock.request('screen')}catch(e){}};

/* match */
function newMatch(a,b,tref){
  const P=n=>({n,s:0,hb:0,fc:0,fp:0,pots:0,tv:0});
  S.m={p:[P(a),P(b)],cur:0,frameLeft:S.set.frame*60,shotLeft:S.set.sc1,started:false,running:false,bih:false,brk:0,reds:S.set.reds,ph:'red',nx:2,hist:[],done:false,winner:null,tref:tref??null,viol:false,lastBeep:null};
  S.view='match';save();render();
}
const limit=m=>(S.set.frame*60-m.frameLeft)<S.set.split*60?S.set.sc1:S.set.sc2;
const snap=m=>m.hist.push(JSON.stringify({p:m.p,cur:m.cur,bih:m.bih,brk:m.brk,reds:m.reds,ph:m.ph,nx:m.nx}));
const allowed=(m,v)=>m.ph==='red'?v===1:m.ph==='color'?v>1:v===m.nx;
const COL=['','punainen','keltainen','vihreä','ruskea','sininen','pinkki','musta'];
const remain=m=>{let c=0;for(let v=(m.ph==='seq'?m.nx:2);v<=7;v++)c+=v;return m.reds*8+(m.ph==='color'?7:0)+c};
const afterColour=m=>{if(m.ph==='color'){m.ph=m.reds>0?'red':'seq';m.nx=2}};
function resetShot(m){m.shotLeft=limit(m);m.viol=false;m.lastBeep=null}
function act(type,v){
  const m=S.m;if(m.done)return;
  if(type==='pot'&&!allowed(m,v))return;
  if(type==='red2'&&!(m.ph==='color'&&m.reds>0))return;
  if(!m.started){m.started=true;m.running=true;wake();SND.start()}
  snap(m);
  const o=1-m.cur;
  if(type==='pot'){m.p[m.cur].s+=v;m.brk+=v;m.bih=false;m.p[m.cur].pots++;m.p[m.cur].hb=Math.max(m.p[m.cur].hb,m.brk);
    if(m.ph==='red'){m.reds--;m.ph='color'}else if(m.ph==='color')afterColour(m);else m.nx++}
  if(type==='red2'){m.reds--;m.p[m.cur].s+=1;m.brk+=1;m.p[m.cur].pots++;m.p[m.cur].hb=Math.max(m.p[m.cur].hb,m.brk)}
  if(type==='miss'){afterColour(m);m.cur=o;m.brk=0;m.bih=false}
  if(type==='foul'){SND.foul();const f=m.p[m.cur];f.fc++;f.fp+=v;if(m.viol)f.tv++;afterColour(m);m.p[o].s+=v;m.cur=o;m.brk=0;m.bih=true}
  resetShot(m);m.running=true;
  if(m.ph==='seq'&&m.nx>7){endFrame();return}
  save();render();
}
function redOff(){const m=S.m;if(m.done||m.reds<1||m.ph==='seq')return;snap(m);m.reds--;if(m.reds===0&&m.ph==='red'){m.ph='seq';m.nx=2}save();render()}
function undo(){const m=S.m;const h=m.hist.pop();if(!h)return;Object.assign(m,JSON.parse(h));resetShot(m);save();render()}
function endFrame(){
  const m=S.m;m.done=true;m.running=false;
  const [a,b]=m.p;m.winner=a.s>b.s?0:b.s>a.s?1:null;
  SND.end();buzz([300,100,300]);save();render();
}
let last=performance.now();
setInterval(()=>{
  const now=performance.now(),dt=(now-last)/1000;last=now;
  const m=S.m;if(S.view!=='match'||!m||!m.running||m.done)return;
  const before=S.set.frame*60-m.frameLeft;
  m.frameLeft-=dt;
  if(before<S.set.split*60&&S.set.frame*60-m.frameLeft>=S.set.split*60){SND.split();toast('Laukaisukello nyt '+S.set.sc2+' s')}
  if(m.frameLeft+dt>60&&m.frameLeft<=60&&S.set.frame>1){SND.lastMin();toast('Viimeinen minuutti')}
  if(!m.viol){
    m.shotLeft-=dt;
    const sec=Math.ceil(m.shotLeft);
    if(sec<=5&&sec>0&&m.lastBeep!==sec){m.lastBeep=sec;SND.tick(sec);if(sec===5)say('Viisi')}
    if(m.shotLeft<=0){m.shotLeft=0;m.viol=true;SND.expire();buzz(500);render()}
  }
  if(m.frameLeft<=0){m.frameLeft=0;endFrame();return}
  tick();
},100);
let saveT=0;
function tick(){
  const m=S.m,L=limit(m),r=$('#ring');if(!r)return;
  const f=m.viol?0:m.shotLeft/L;
  r.style.strokeDashoffset=String(691*(1-f));
  r.style.stroke=m.shotLeft<=5?'var(--bad)':m.shotLeft<=L/2?'var(--warn)':'var(--ink)';
  $('#sc').textContent=m.started?Math.ceil(m.shotLeft):'–';
  $('#fc').textContent=fmt(m.frameLeft);
  $('#lim').textContent=tx('laukaisukello '+L+' s');
  if(++saveT%20===0)save();else if(Date.now()-lastPush>5000)pushLive();
}
let tt;function toast(t){const e=$('#toast');if(!e)return;e.textContent=tx(t);e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,3000)}

function matchView(){
  const m=S.m,L=limit(m),rem=remain(m),diff=Math.abs(m.p[0].s-m.p[1].s),lo=m.p[0].s<m.p[1].s?0:1,need=diff>rem;
  const pl=m.p.map((p,i)=>`<button class="p ${i===m.cur&&!m.done?'cur':''}" data-a="card" data-v="${i}" ${m.done?'disabled':''} aria-label="${i===m.cur?esc(p.n)+' lyö':'Vuoro pelaajalle '+esc(p.n)}"><div class="n">${esc(p.n)}</div><div class="s">${p.s}</div><div class="b">${i===m.cur&&m.brk?'Breikki '+m.brk:p.hb?'Paras '+p.hb:''}</div><div class="hint">${i===m.cur?'Lyö nyt':'Napauta: vuoro tälle'}</div></button>`).join('');
  const dis=m.done?'disabled':'';
  return `<div class="top"><button data-a="back">‹ ${S.m.tref?'Turnaus':'Valikko'}</button><small>${m.started?(m.running?'Käynnissä':'Tauko'):'Aloita lyömällä tai napauta kelloa'}</small><button data-a="share">${live?'Jaa · live '+esc(S.lc):'Jaa'}</button><button data-a="mute" aria-pressed="${S.set.snd}">${S.set.snd?'Ääni päällä':'Mykistetty'}</button></div>
  <div class="clock" data-a="clock" role="button" aria-label="Käynnistä tai nollaa laukaisukello">
    <svg viewBox="0 0 240 240"><circle cx="120" cy="120" r="110" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="12"/><circle id="ring" class="ring" cx="120" cy="120" r="110" fill="none" stroke="var(--ink)" stroke-width="12" stroke-linecap="round" stroke-dasharray="691" stroke-dashoffset="0"/></svg>
    <div class="in"><div class="sc" id="sc">–</div><div class="fc" id="fc">${fmt(m.frameLeft)}</div><div class="lim" id="lim">laukaisukello ${L} s</div></div>
  </div>
  <div id="toast" class="bih" hidden></div>
  ${m.bih&&!m.done?`<div class="bih">Pallo kädessä: ${esc(m.p[m.cur].n)} – valkoinen minne tahansa</div>`:''}
  <div class="pl">${pl}</div>
  <div class="info"><span>Punaisia <b>${m.reds}</b></span><span>Pöydällä <b>${rem}</b></span><span>Ero <b>${diff}</b></span></div>
  ${need?`<div class="note" style="text-align:center;margin:-4px 0 8px">${esc(m.p[lo].n)} tarvitsee snookereita</div>`:''}
  <div class="tag">Seuraavaksi: <b>${m.ph==='red'?'punainen':m.ph==='color'?'väri':COL[m.nx]}</b> (${esc(m.p[m.cur].n)})</div>
  <div class="balls">${BALLS.map(([v,c,t])=>`<button class="ball" ${dis||(allowed(m,v)?'':'disabled')} style="background:${c};color:${t}" data-a="pot" data-v="${v}" aria-label="${v} pistettä">${v}</button>`).join('')}</div>
  <div class="row" style="margin-bottom:10px"><button ${m.done||m.ph!=='color'||m.reds<1?'disabled':''} data-a="red2">+1 punainen samalla lyönnillä</button><button ${m.done||m.ph==='seq'||m.reds<1?'disabled':''} data-a="redoff">Punainen putosi virheessä</button></div>
  <div class="tag">Virhe – pisteet vastustajalle, pallo kädessä</div>
  <div class="fouls">${[4,5,6,7].map(v=>`<button ${dis} data-a="foul" data-v="${v}">+${v}</button>`).join('')}</div>
  <div class="acts">
    <button ${dis} data-a="miss">Ohi / vaihto</button>
    <button ${dis||(!m.started?'disabled':'')} data-a="pause">${m.running?'Tauko':'Jatka'}</button>
    <button ${m.hist.length?'':'disabled'} data-a="undo">Kumoa</button>
  </div>
  <div class="row" style="margin-top:10px"><button ${dis} data-a="endask">Päätä frame</button><button data-a="swap" ${m.started?'disabled':''}>Vaihda aloittaja</button></div>
  <p class="note">Napauta kelloa käynnistääksesi tai nollataksesi laukaisukellon (esim. pallon siivous). Pussitus, ohi ja virhe nollaavat sen automaattisesti. Vuoron voi vaihtaa myös napauttamalla vastustajan korttia. Jokaisessa lyönnissä pallon on osuttava valliin tai mentävä pussiin, muuten virhe.</p>`;
}
const statRows=[['Paras breikki','hb'],['Pussitukset','pots'],['Virheet','fc'],['Virhepisteet vastustajalle','fp'],['Aikarikkeet','tv']];
const statTable=m=>`<table class="st"><thead><tr><th></th>${m.p.map(p=>`<th>${esc(p.n)}</th>`).join('')}</tr></thead><tbody>${statRows.map(([l,k])=>`<tr><td>${l}</td>${m.p.map(p=>`<td>${p[k]}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function overlay(){
  if(shareOpen)return shareOv();
  const m=S.m;if(S.view!=='match'||!m)return'';
  if(m.viol&&!m.done)return `<div class="ov"><div class="card flash"><h2>Aikarike</h2><p>${esc(m.p[m.cur].n)} ylitti laukaisukellon. Vähintään 5 pistettä tai pelattavan pallon arvo vastustajalle.</p><div class="fouls">${[5,6,7].map(v=>`<button data-a="foul" data-v="${v}">+${v}</button>`).join('')}<button data-a="cancelviol">Ei rikettä</button></div></div></div>`;
  if(m.ask)return `<div class="ov"><div class="card"><h2>Päätetäänkö frame?</h2><p>Esim. kaikki pallot pussitettu tai luovutus.</p><div class="row"><button data-a="noend">Peruuta</button><button class="pri" data-a="end">Päätä</button></div></div></div>`;
  if(m.done){
    const [a,b]=m.p;
    if(m.winner===null)return `<div class="ov"><div class="card"><h2>Tasapeli ${a.s}–${b.s}</h2>${statTable(m)}<p>Sininen pallo ratkaisee: kumpikin lyö sinisen D:stä vuorotellen. Kuka voitti?</p><div class="row">${m.p.map((p,i)=>`<button class="pri" data-a="blue" data-v="${i}">${esc(p.n)}</button>`).join('')}</div></div></div>`;
    return `<div class="ov"><div class="card"><h2>${esc(m.p[m.winner].n)} voitti</h2><p class="champ" style="padding:6px 0">${a.s} – ${b.s}</p>${m.blue?'<p class="note">Ratkaistu sinisellä pallolla</p>':''}${statTable(m)}<div class="row">${m.tref?'<button class="pri" data-a="toTour">Tallenna turnaukseen</button>':'<button data-a="again">Uusi peli</button><button class="pri" data-a="home">Valikko</button>'}</div></div></div>`;
  }
  return'';
}

/* tournament */
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function drawRound(names){const s=shuffle(names),r=[];for(let i=0;i<s.length;i+=2){r.push(s[i+1]===undefined?{a:s[i],b:null,w:0}:{a:s[i],b:s[i+1],w:null})}return r}
const roundName=n=>n===2?'Finaali':n<=4?'Välierät':n<=8?'Puolivälierät':n+' pelaajan kierros';
function tourView(){
  const t=S.t,r=t.rounds[t.rounds.length-1],allDone=r.every(x=>x.w!==null);
  const cnt=r.reduce((n,x)=>n+(x.b?2:1),0);
  let h=`<div class="top"><button data-a="home">‹ Valikko</button><small>Satunnainen arvonta</small><button data-a="share">${live?'Jaa · live '+esc(S.lc):'Jaa'}</button></div><h1>${t.champ?'Turnaus päättyi':roundName(cnt)}</h1>`;
  if(t.champ)h+=`<div class="card champ">🏆 ${esc(t.champ)}</div>`;
  h+=t.rounds.map((rd,ri)=>`<div class="card"><h2>${ri===t.rounds.length-1&&!t.champ?'Nykyinen kierros':'Kierros '+(ri+1)}</h2>${rd.map((x,mi)=>{
    if(!x.b)return `<div class="m"><div class="who"><span class="w">${esc(x.a)}</span> <span class="note">vapaa vuoro</span></div></div>`;
    const cls=i=>x.w===null?'':x.w===i?'w':'l';
    return `<div class="m"><div class="who"><div class="${cls(0)}">${esc(x.a)}</div><div class="${cls(1)}">${esc(x.b)}</div></div>${x.w!==null?`<div class="r">${x.sa}–${x.sb}${x.blue?' (sin.)':''}</div>`:ri===t.rounds.length-1?`<button class="pri" data-a="play" data-v="${mi}">Pelaa</button>`:''}</div>`}).join('')}</div>`).reverse().join('');
  const ag={};t.rounds.flat().forEach(x=>{(x.st||[]).forEach((p,i)=>{const a=ag[p.n]=ag[p.n]||{n:p.n,g:0,w:0,s:0,hb:0,fc:0,tv:0};a.g++;a.w+=x.w===i?1:0;a.s+=p.s;a.hb=Math.max(a.hb,p.hb);a.fc+=p.fc;a.tv+=p.tv})});
  const L=Object.values(ag).sort((a,b)=>b.hb-a.hb||b.w-a.w);
  if(L.length){const top=L[0];h+=`<div class="card"><h2>Tilastot</h2>${top.hb?`<p>Turnauksen paras breikki: <b>${top.hb}</b> – ${esc(top.n)}</p>`:''}<div class="scroll"><table class="st"><thead><tr><th>Pelaaja</th><th>Ott.</th><th>Voit.</th><th>Pisteet</th><th>Paras</th><th>Virheet</th><th>Aikar.</th></tr></thead><tbody>${L.map(a=>`<tr><td>${esc(a.n)}</td><td>${a.g}</td><td>${a.w}</td><td>${a.s}</td><td>${a.hb}</td><td>${a.fc}</td><td>${a.tv}</td></tr>`).join('')}</tbody></table></div></div>`}
  if(allDone&&!t.champ)h=h.replace('</h1>','</h1><button class="pri" style="width:100%;margin-bottom:14px" data-a="nextRound">'+(r.length===1?'Julista voittaja':'Arvo seuraava kierros')+'</button>');
  return h;
}

/* home */
function homeView(){
  const s=S.set;
  return `<div class="top"><h1 style="margin:0">Snooker Shoot Out</h1><div class="row" style="flex:0 0 auto;gap:6px"><label class="langsel" data-notr><span class="sr">Kieli / Language</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><select id="langsel" aria-label="Kieli / Language">${LANGS.map(([c,n])=>`<option value="${c}" ${S.lang===c?'selected':''}>${n}</option>`).join('')}</select></label><button data-a="share" style="flex:none">${live?'Jaa · live '+esc(S.lc):'Jaa'}</button></div></div>
  <p style="color:var(--mute);margin-top:-4px">Yksi frame, ${s.reds} punaista, ${s.frame} min, laukaisukello ${s.sc1} s / ${s.sc2} s, kaikista virheistä pallo kädessä.</p>
  <div class="card"><div class="seg" style="margin-bottom:14px"><button class="${S.mode==='single'?'on':''}" data-a="mode" data-v="single">Yksittäinen peli</button><button class="${S.mode==='tour'?'on':''}" data-a="mode" data-v="tour">Turnaus</button></div>
  ${S.mode==='single'?`<div class="row"><div><label for="n0">Pelaaja 1 (aloittaa)</label><input id="n0" value="${esc(S.names[0])}"></div><div><label for="n1">Pelaaja 2</label><input id="n1" value="${esc(S.names[1])}"></div></div><p class="note">Ratkaise aloittaja lagilla: kumpikin lyö valkoisen baulk-viivalta yläpäätyyn ja takaisin, lähemmäs alavallia jäänyt valitsee.</p><button class="pri" style="width:100%" data-a="startSingle">Aloita peli</button>`
  :`<label for="tn">Pelaajat, yksi per rivi (vähintään 2)</label><textarea id="tn" rows="6" style="width:100%;font:16px Barlow;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">${esc(S.tnames)}</textarea><p class="note">Pudotuspeli, parit arvotaan joka kierrokselle uudelleen kuten ammattilaisturnauksessa. Pariton määrä → vapaa vuoro.</p><button class="pri" style="width:100%" data-a="startTour">${S.t&&!S.t.champ?'Aloita uusi turnaus':'Arvo 1. kierros'}</button>${S.t&&!S.t.champ?'<button style="width:100%;margin-top:8px" data-a="toTourView">Jatka käynnissä olevaa turnausta</button>':''}`}
  </div>
  <div class="card"><h2>Seuraa peliä</h2><div class="row" style="align-items:end"><div><label for="wcode">Kirjaajan live-koodi</label><input id="wcode" maxlength="4" autocapitalize="off" autocomplete="off" value="${esc(wcode||'')}"></div><button class="pri" data-a="watch" style="flex:0 0 auto">Seuraa</button></div>${wmsg?`<p class="note">${esc(wmsg)}</p>`:''}</div>
  ${S.m&&!S.m.done?'<button style="width:100%;margin-bottom:14px" data-a="resume">Jatka keskeneräistä peliä</button>':''}
  <details class="card"><summary style="cursor:pointer;font-weight:600;min-height:28px">Asetukset</summary>
  <div class="row" style="margin-top:12px">${[['reds','Punaisia (1–15)'],['frame','Framen pituus (min)'],['split','Lyhyempi kello alkaa (min)'],['sc1','Laukaisukello alussa (s)'],['sc2','Laukaisukello lopussa (s)']].map(([k,l])=>`<div><label for="s_${k}">${l}</label><input id="s_${k}" type="number" inputmode="numeric" min="1" value="${s[k]}" data-set="${k}"></div>`).join('')}</div>
  <div class="row" style="margin-top:12px;align-items:end">
    <label style="display:flex;gap:8px;align-items:center;min-height:44px;color:var(--ink)"><input type="checkbox" style="width:22px;min-height:22px" data-chk="snd" ${s.snd?'checked':''}> Äänet</label>
    <label style="display:flex;gap:8px;align-items:center;min-height:44px;color:var(--ink)"><input type="checkbox" style="width:22px;min-height:22px" data-chk="voice" ${s.voice?'checked':''}> Puhutut ilmoitukset</label>
    <div><label for="vol">Äänenvoimakkuus ${s.vol} %</label><input id="vol" type="range" min="10" max="100" step="10" value="${s.vol}" data-set="vol" style="padding:0"></div>
  </div>
  <button style="margin-top:10px" data-a="test">Testaa äänet</button> <span id="ast" class="note"></span>
  <button style="margin-top:10px" data-a="defaults">Palauta viralliset (15 punaista, 10 / 5 / 15 / 10)</button></details>
  <p class="note">Säännöt mukailevat WPBSA:n Shoot Out -sääntöjä. Tasatilanteessa sininen pallo ratkaisee.</p>`;
}

function render(){
  $('#app').innerHTML=S.view==='watch'?watchView():S.view==='match'&&S.m?matchView():S.view==='tour'&&S.t?tourView():homeView();
  $('#ovl').innerHTML=overlay();
  document.documentElement.lang=S.lang;translateDom($('#app'));translateDom($('#ovl'));
  if(shareOpen)drawQR();
  if(S.view==='match'&&S.m)tick();
}

document.addEventListener('touchend',unlock,{passive:true});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b||b.disabled)return;
  const a=b.dataset.a,v=b.dataset.v,m=S.m;
  unlock();
  const fx={
    mode(){S.mode=v;save();render()},
    startSingle(){S.names=[$('#n0').value.trim()||tx('Pelaaja 1'),$('#n1').value.trim()||tx('Pelaaja 2')];newMatch(S.names[0],S.names[1])},
    startTour(){S.tnames=$('#tn').value;const n=[...new Set(S.tnames.split('\n').map(x=>x.trim()).filter(Boolean))];if(n.length<2){$('#tn').focus();return}S.t={rounds:[drawRound(n)],champ:null};S.view='tour';save();render()},
    toTourView(){S.view='tour';render()},
    resume(){S.view='match';render()},
    home(){if(m&&m.done&&!m.tref)S.m=null;S.view='home';save();render()},
    back(){if(m)m.running=false;S.view=m&&m.tref?'tour':'home';save();render()},
    again(){newMatch(m.p[0].n,m.p[1].n)},
    clock(){if(m.done)return;if(!m.started){m.started=true;wake();SND.start()}resetShot(m);m.running=true;save();render()},
    share(){shareOpen=true;shareMsg='';render()},closeshare(){shareOpen=false;render()},golive(){startLive(false)},stoplive:stopLive,
    copy(){const u=v;try{navigator.clipboard.writeText(u).then(()=>{shareMsg='Linkki kopioitu';render()},()=>{shareMsg='Kopiointi estetty – kopioi linkki tekstistä';render()})}catch(e){shareMsg='Kopiointi estetty – kopioi linkki tekstistä';render()}},
    live:startLive,watch(){startWatch($('#wcode').value)},wsound(){wsnd=!wsnd;if(wsnd){if(!S.set.snd){S.set.snd=true;save()}SND.start()}render()},unwatch(){unwatchAll();S.view='home';render()},
    card(){if(+v!==m.cur)act('miss')},pot(){act('pot',+v)},red2(){act('red2')},redoff:redOff,foul(){act('foul',+v)},miss(){act('miss')},undo,
    pause(){m.running=!m.running;save();render()},
    cancelviol(){resetShot(m);save();render()},
    swap(){m.p.reverse();save();render()},
    endask(){m.ask=true;render()},noend(){m.ask=false;render()},end(){m.ask=false;endFrame()},
    blue(){m.winner=+v;m.blue=true;save();render()},
    toTour(){const x=S.t.rounds[S.t.rounds.length-1][m.tref.i];const flip=m.p[0].n!==x.a;x.sa=flip?m.p[1].s:m.p[0].s;x.sb=flip?m.p[0].s:m.p[1].s;x.w=(m.p[m.winner].n===x.a)?0:1;x.blue=!!m.blue;x.st=m.p.map(p=>({n:p.n,s:p.s,hb:p.hb,fc:p.fc,tv:p.tv}));S.m=null;S.view='tour';save();render()},
    play(){const x=S.t.rounds[S.t.rounds.length-1][+v];newMatch(x.a,x.b,{i:+v})},
    nextRound(){const r=S.t.rounds[S.t.rounds.length-1],w=r.map(x=>x.w===0?x.a:x.b);if(w.length===1)S.t.champ=w[0];else S.t.rounds.push(drawRound(w));save();render()},
    mute(){S.set.snd=!S.set.snd;save();render()},
    test(){setTimeout(()=>{const e=$('#ast');if(e)e.textContent=audioState()},300);SND.start();[5,4,3,2,1].forEach((x,i)=>setTimeout(()=>{SND.tick(x);if(x===5)say('Viisi')},600+i*1000));setTimeout(SND.expire,5600)},
    defaults(){Object.assign(S.set,{frame:10,sc1:15,sc2:10,split:5,reds:15});save();render()}
  };
  fx[a]&&fx[a]();
});
document.addEventListener('change',e=>{const k=e.target.dataset.set;if(!k)return;if(e.target.dataset.chk)return;let n=Math.max(1,parseInt(e.target.value)||1);if(k==='reds')n=Math.min(15,n);S.set[k]=n;save();render()});
document.addEventListener('change',e=>{const c=e.target.dataset.chk;if(!c)return;S.set[c]=e.target.checked;save();if(c==='snd'&&S.set.snd)SND.start()});
document.addEventListener('change',e=>{if(e.target.id!=='langsel')return;S.lang=e.target.value;save();render()});
document.addEventListener('input',e=>{if(e.target.id==='tn'){S.tnames=e.target.value;save()}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.m&&S.m.running)wake()});
render();
{const c=hashCode();if(c)startWatch(c);else if(S.liveOn&&S.lc)startLive(true)}
window.addEventListener('hashchange',()=>{const c=hashCode();if(c&&c!==wcode)startWatch(c)});
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
