'use strict';
/* ====== ゲーム本体: UI・入力・描画・演出 ====== */
(function(){
const $=id=>document.getElementById(id);
const MONTH_NOW=new Date().getMonth()+1;
const cfg={prefIdx:-1,spotIdx:-1,month:MONTH_NOW,tod:2,reel:'spin',rig:'sabiki',wtIdx:1,line:1,bait:'amiebi',color:'natural',hook:1,leader:1};
let renderer,camera,scene,world,sim,mode='boot',paused=true,started=false;
let photoScene,photoCam,photoHolder,photoFish=null,photoShift={x:0,z:0},photoT=0,photoLook=null,rulerMesh,titleTimer=0;
let clockT=0,lastTs=0;
const V3=()=>new THREE.Vector3();

/* ---------- 保存 ---------- */
const LSK='zenkoku_choko_v1'; // キーは変更しない: 公開後のアップデートでも図鑑データがそのまま引き継がれる
const SAVE_VER=2;
function migrateSave(raw){
  // v1: 図鑑 {種ID:{n,max,maxW}} がそのまま入っていた形式。v2: {v,zukan,log}
  const out={v:SAVE_VER,zukan:{},log:[]};
  if(!raw||typeof raw!=='object') return out;
  if(raw.v>=2&&raw.zukan&&typeof raw.zukan==='object'){ Object.assign(out,raw); out.v=Math.max(SAVE_VER,raw.v); if(!Array.isArray(out.log)) out.log=[]; return out; }
  for(const k of Object.keys(raw)){ const r=raw[k]; if(r&&typeof r==='object'&&('n' in r||'max' in r)) out.zukan[k]={n:+r.n||0,max:+r.max||0,maxW:+r.maxW||0}; }
  return out;
}
function loadSave(){
  let txt=null; try{ txt=localStorage.getItem(LSK); }catch(e){}
  let raw=null; try{ raw=txt?JSON.parse(txt):null; }catch(e){ try{ localStorage.setItem(LSK+'_corrupt_'+Date.now(),txt); }catch(e2){} }
  const s=migrateSave(raw);
  if(raw&&!(raw.v>=2)){ try{ localStorage.setItem(LSK+'_backup_v1',txt); }catch(e){} } // 旧形式は一度だけ退避しておく
  return s;
}
let SAVE=loadSave();
function persist(){ try{ localStorage.setItem(LSK,JSON.stringify(SAVE)); }catch(e){} }
function saveZ(){ persist(); }
let zukanData=SAVE.zukan; let lastCatch=null;
function exportSave(){
  const blob=new Blob([JSON.stringify({app:'zenkoku-choko',...SAVE,exportedAt:new Date().toISOString()},null,1)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='zenkoku-choko-save.json'; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1000);
}
function importSave(file){
  const fr=new FileReader(); fr.onload=()=>{ try{ const inc=migrateSave(JSON.parse(fr.result)); let n=0;
    for(const k of Object.keys(inc.zukan)){ const r=inc.zukan[k], c=zukanData[k]; if(!c){ zukanData[k]=r; n++; } else { c.n=Math.max(c.n,r.n); c.max=Math.max(c.max,r.max); c.maxW=Math.max(c.maxW,r.maxW); } }
    const seen=new Set(SAVE.log.map(l=>l.t+':'+l.id)); for(const l of inc.log) if(!seen.has(l.t+':'+l.id)) SAVE.log.push(l); SAVE.log.sort((x,y)=>x.t-y.t); SAVE.log=SAVE.log.slice(-300);
    persist(); buildZukan(); alert('データを読み込みました(新しく見つかった魚: '+n+'種)'); }catch(e){ alert('読み込めませんでした: ファイルの形式が違います'); } };
  fr.readAsText(file);
}

/* ---------- 音 ---------- */
const Snd={ctx:null,on:true,master:null,drag:null,dragG:null,
  init(){ if(this.ctx) return; try{ const AC=window.AudioContext||window.webkitAudioContext; this.ctx=new AC(); this.master=this.ctx.createGain(); this.master.gain.value=.5; this.master.connect(this.ctx.destination);
      // 波の環境音
      const len=this.ctx.sampleRate*3, buf=this.ctx.createBuffer(1,len,this.ctx.sampleRate), d=buf.getChannelData(0); let b=0; for(let i=0;i<len;i++){ b=b*.98+(Math.random()*2-1)*.1; d[i]=b; }
      const src=this.ctx.createBufferSource(); src.buffer=buf; src.loop=true; const lp=this.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=700; const g=this.ctx.createGain(); g.gain.value=.5;
      const lfo=this.ctx.createOscillator(); lfo.frequency.value=.12; const lg=this.ctx.createGain(); lg.gain.value=.3; lfo.connect(lg); lg.connect(g.gain); lfo.start();
      src.connect(lp); lp.connect(g); g.connect(this.master); src.start(); this.amb=g;
      this.drag=this.ctx.createOscillator(); this.drag.type='sawtooth'; this.drag.frequency.value=1100; this.dragG=this.ctx.createGain(); this.dragG.gain.value=0; const hp=this.ctx.createBiquadFilter(); hp.type='bandpass'; hp.frequency.value=1500; hp.Q.value=2;
      this.drag.connect(hp); hp.connect(this.dragG); this.dragG.connect(this.master); this.drag.start();
    }catch(e){ this.ctx=null; } },
  resume(){ if(this.ctx&&this.ctx.state==='suspended') this.ctx.resume(); },
  setOn(v){ this.on=v; if(this.master) this.master.gain.value=v?.5:0; },
  tone(f,dur,type,vol,slide){ if(!this.ctx||!this.on) return; const t=this.ctx.currentTime, o=this.ctx.createOscillator(), g=this.ctx.createGain(); o.type=type||'sine'; o.frequency.setValueAtTime(f,t); if(slide) o.frequency.exponentialRampToValueAtTime(slide,t+dur);
    g.gain.setValueAtTime(vol||.2,t); g.gain.exponentialRampToValueAtTime(.0001,t+dur); o.connect(g); g.connect(this.master); o.start(t); o.stop(t+dur+.02); },
  noise(dur,f0,f1,vol){ if(!this.ctx||!this.on) return; const t=this.ctx.currentTime, n=Math.floor(this.ctx.sampleRate*dur), buf=this.ctx.createBuffer(1,n,this.ctx.sampleRate), d=buf.getChannelData(0); for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*(1-i/n);
    const s=this.ctx.createBufferSource(); s.buffer=buf; const f=this.ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.setValueAtTime(f0,t); f.frequency.exponentialRampToValueAtTime(f1,t+dur); const g=this.ctx.createGain(); g.gain.value=vol; s.connect(f); f.connect(g); g.connect(this.master); s.start(t); },
  whoosh(p){ this.noise(.35,400+p*600,1800,.25*(.4+p)); },
  splash(big){ this.noise(.5,2500,300,.35+big*.2); },
  click(){ this.tone(1900,.018,'square',.04); },
  ping(){ this.tone(880,.12,'triangle',.3); this.tone(1320,.2,'triangle',.25); },
  tap(){ this.tone(520,.05,'sine',.12); },
  bad(){ this.tone(220,.3,'sawtooth',.18,110); },
  good(){ this.tone(660,.1,'triangle',.2); setTimeout(()=>this.tone(990,.18,'triangle',.2),90); },
  setDrag(v){ if(this.dragG&&this.on) this.dragG.gain.value=Math.min(.12,v*.1); }
};

/* ---------- 写真モード(釣果/図鑑/タイトル) ---------- */
function rulerTexture(){
  const c=document.createElement('canvas'); c.width=2048; c.height=200; const g=c.getContext('2d');
  g.fillStyle='#e9e0c6'; g.fillRect(0,0,2048,200); g.fillStyle='#2a2418'; g.font='bold 30px sans-serif'; g.textBaseline='top';
  const px=2048/180; for(let cm=0;cm<=180;cm++){ const x=cm*px; const h=cm%10===0?70:cm%5===0?46:28; g.fillRect(x,0,cm%10===0?3:1.5,h); if(cm%10===0&&cm<180){ g.fillText(String(cm),x+6,74); } }
  g.font='24px sans-serif'; g.fillText('cm',2000,150);
  const t=new THREE.CanvasTexture(c); t.anisotropy=4; return t;
}
function initPhoto(){
  photoScene=new THREE.Scene(); photoScene.background=new THREE.Color(0x0b1626);
  photoCam=new THREE.PerspectiveCamera(36,innerWidth/innerHeight,0.02,60);
  photoScene.add(new THREE.HemisphereLight(0xdfe9ff,0x2a2018,.75));
  const key=new THREE.DirectionalLight(0xfff0dc,1.15); key.position.set(-.6,2,1.2); photoScene.add(key);
  const rim=new THREE.DirectionalLight(0x6fa8ff,.55); rim.position.set(1.2,1,-1.6); photoScene.add(rim);
  const wc=document.createElement('canvas'); wc.width=wc.height=256; const g=wc.getContext('2d'); g.fillStyle='#1a2a3a'; g.fillRect(0,0,256,256);
  for(let i=0;i<9;i++){ g.fillStyle=`hsl(210,${18+Math.random()*10}%,${14+Math.random()*6}%)`; g.fillRect(0,i*28,256,26); }
  const wt=new THREE.CanvasTexture(wc); wt.wrapS=wt.wrapT=THREE.RepeatWrapping; wt.repeat.set(4,2);
  const board=new THREE.Mesh(new THREE.PlaneGeometry(14,8),new THREE.MeshStandardMaterial({map:wt,roughness:.8})); board.rotation.x=-Math.PI/2; board.position.y=-.002; photoScene.add(board);
  rulerMesh=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.16),new THREE.MeshStandardMaterial({map:rulerTexture(),roughness:.6})); rulerMesh.rotation.x=-Math.PI/2; photoScene.add(rulerMesh);
  photoHolder=new THREE.Group(); photoScene.add(photoHolder);
}
function showPhotoFish(sp,Lcm,opt){
  opt=opt||{};
  if(photoFish){ photoHolder.remove(photoFish); photoFish.userData.dispose&&photoFish.userData.dispose(); photoFish=null; }
  const f=createFish(sp,Lcm,{silhouette:!!opt.silhouette}); const A=f.userData.arch, L=Lcm/100;
  if(!A.flat) f.rotation.x=-Math.PI/2;
  const hw=(A.flat?A.h*A.wr/2:A.h/2*A.wr)*L; f.position.y=A.flat?A.h*L*.55:hw*.85;
  photoFish=f; photoHolder.add(f); photoLook=null;
  rulerMesh.position.set(-L/2+.9,.002,L*(A.flat?A.h*A.wr/2:A.h/2)*1.0+.12);
  rulerMesh.visible=!opt.noRuler;
  const asp=innerWidth/innerHeight, t=Math.tan(18*Math.PI/180);
  const hgt=Math.max(L*1.5/(2*t*asp), (L*.55+.3)/(2*t), .28);
  photoCam.position.set(0,hgt,0); photoCam.up.set(0,0,-1);
  photoShift.x=(opt.shiftX||0)*(2*t*hgt*asp); photoShift.z=(opt.shiftZ||0)*(2*t*hgt);
  photoCam.position.x=photoShift.x; photoCam.position.z=photoShift.z; photoCam.lookAt(photoShift.x,0,photoShift.z);
}
function updatePhoto(dt){
  photoT+=dt;
  if(photoFish){ photoFish.userData.update(photoT,.18); photoFish.rotation.y=Math.sin(photoT*.5)*.06; }
  if(mode==='title'){ titleTimer-=dt; if(titleTimer<=0){ titleTimer=7; const cand=SPECIES.filter(s=>s.L[1]>=15); const sp=cand[Math.floor(Math.random()*cand.length)];
      showPhotoFish(sp,sp.L[1]*1.15,{shiftX:-.2,shiftZ:.0,noRuler:false}); $('fn-n').textContent=sp.n; $('fn-s').textContent=sp.sci; } }
}

/* ---------- セットアップUI ---------- */
function curPref(){ return PREFS[cfg.prefIdx]; }
function curSpot(){ return cfg.prefIdx<0||cfg.spotIdx<0?null:curPref().spots[cfg.spotIdx]; }
function chip(label,pressed,fn,cls){ const b=document.createElement('button'); b.className=cls||'chip'; b.textContent=label; b.setAttribute('aria-pressed',pressed?'true':'false'); b.onclick=fn; return b; }
function buildSetup(){
  const pg=$('pref-groups'); pg.innerHTML='';
  for(const g of REGION_ORDER){ const d=document.createElement('div'); d.className='region'; d.innerHTML=`<h4>${g}</h4>`; const c=document.createElement('div'); c.className='chips';
    PREFS.forEach((p,i)=>{ if(p.g===g) c.appendChild(chip(p.n,i===cfg.prefIdx,()=>{ cfg.prefIdx=i; cfg.spotIdx=-1; buildSetup(); refreshSetup(); })); });
    d.appendChild(c); pg.appendChild(d); }
  const sl=$('spot-list'); sl.innerHTML='';
  if(cfg.prefIdx>=0){ $('spot-sub').textContent=`${curPref().n}の釣り場(${curPref().spots.length}か所)`;
    curPref().spots.forEach((s,i)=>{ const b=document.createElement('button'); b.className='card'; b.setAttribute('aria-pressed',i===cfg.spotIdx?'true':'false');
      const T=SPOT_TYPES[s.t]; b.innerHTML=`<span class="t">${s.n}</span><span><span class="tag ${s.w}">${s.w==='f'?'淡水':'海水'}</span><span class="tag">${T.n}</span></span><span class="d">${T.desc}</span>`;
      b.onclick=()=>{ cfg.spotIdx=i; buildSetup(); refreshSetup(); }; sl.appendChild(b); }); }
  const mr=$('month-row'); mr.innerHTML=''; for(let m=1;m<=12;m++) mr.appendChild(chip(m+'月',m===cfg.month,()=>{ cfg.month=m; buildSetup(); refreshSetup(); }));
  const tr=$('tod-row'); tr.innerHTML=''; TODS.forEach((t,i)=>tr.appendChild(chip(t.ic+' '+t.n,i===cfg.tod,()=>{ cfg.tod=i; buildSetup(); refreshSetup(); })));
  const rr=$('reel-row'); rr.innerHTML=''; for(const k of ['spin','bait']){ const R=REELS[k]; const b=document.createElement('button'); b.className='card'; b.setAttribute('aria-pressed',cfg.reel===k?'true':'false');
    b.innerHTML=`<span class="t">${R.n}</span><span class="d">${R.sub}<br>ギア比 ${R.ratio}</span>`; b.onclick=()=>{ cfg.reel=k; buildSetup(); refreshSetup(); }; rr.appendChild(b); }
  const rg=$('rig-grid'); rg.innerHTML=''; for(const k of Object.keys(RIGS)){ const R=RIGS[k]; const b=document.createElement('button'); b.className='card'; b.setAttribute('aria-pressed',cfg.rig===k?'true':'false');
    b.innerHTML=`<span class="t">${R.ic} ${R.n}</span><span><span class="tag">${R.kind==='lure'?'ルアー':'エサ'}</span></span><span class="d">${R.sub}</span>`; b.onclick=()=>{ cfg.rig=k; cfg.bait=DEFAULT_BAIT[k]||cfg.bait; cfg.wtIdx=Math.min(cfg.wtIdx,RIGS[k].wt.length-1); cfg.leader=R.kind==='lure'?(k==='popper'?3:2):1; buildSetup(); refreshSetup(); }; rg.appendChild(b); }
  const wr=$('wt-row'); wr.innerHTML=''; RIGS[cfg.rig].wt.forEach((w,i)=>wr.appendChild(chip(['軽','中','重'][i]+' '+w+' g',i===cfg.wtIdx,()=>{ cfg.wtIdx=i; buildSetup(); refreshSetup(); })));
  const lr=$('line-row'); lr.innerHTML=''; LINES.forEach((l,i)=>lr.appendChild(chip(l.n+' ('+l.kg+'kg)',i===cfg.line,()=>{ cfg.line=i; buildSetup(); refreshSetup(); })));
  const isLure=RIGS[cfg.rig].kind==='lure';
  const br=$('bait-row'); br.innerHTML=''; $('bait-label').textContent=isLure?'ルアーカラー(時間帯・水色で効きが変わる)':'エサ(魚の食性に合うほど食いが良い)';
  if(isLure) Object.keys(LURE_COLORS).forEach(k=>br.appendChild(chip(LURE_COLORS[k].n,cfg.color===k,()=>{ cfg.color=k; buildSetup(); refreshSetup(); })));
  else Object.keys(BAITS).filter(k=>BAITS[k].use.includes(cfg.rig)).forEach(k=>br.appendChild(chip(BAITS[k].ic+' '+BAITS[k].n,cfg.bait===k,()=>{ cfg.bait=k; buildSetup(); refreshSetup(); })));
  const hr=$('hook-row'); hr.innerHTML=''; HOOKS.forEach((h,i)=>hr.appendChild(chip(h.n,i===cfg.hook,()=>{ cfg.hook=i; buildSetup(); refreshSetup(); })));
  const er=$('leader-row'); er.innerHTML=''; LEADERS.forEach((l,i)=>er.appendChild(chip(l.n,i===cfg.leader,()=>{ cfg.leader=i; buildSetup(); refreshSetup(); })));
  $('rig-diagram').innerHTML=rigDiagram();
}
function rigDiagram(){
  const r=cfg.rig, H=HOOKS[cfg.hook].n.split(' ')[1]||'', Ld=LEADERS[cfg.leader].n, bt=(BAITS[cfg.bait]||{}).n||'', col=LURE_COLORS[cfg.color].n.split('(')[0];
  const L=(x1,y1,x2,y2,c)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c||'#dfe8f5'}" stroke-width="1.2"/>`;
  const T=(x,y,s,a)=>`<text x="${x}" y="${y}" font-size="10" fill="#c9bfa6" text-anchor="${a||'start'}">${s}</text>`;
  const hook=(x,y)=>`<path d="M${x} ${y} v10 a5 5 0 1 1 -6 -3" fill="none" stroke="#e8e8e8" stroke-width="1.6"/>`;
  const dot=(x,y,c,rr)=>`<circle cx="${x}" cy="${y}" r="${rr||3}" fill="${c}"/>`;
  let s='<svg viewBox="0 0 230 250" width="100%" role="img" aria-label="仕掛け図"><rect x="0" y="0" width="230" height="250" rx="4" fill="rgba(10,22,38,.55)"/>'+T(10,16,'▲ 竿先');
  const bc=(BAITS[cfg.bait]||{col:0xcccccc}).col.toString(16).padStart(6,'0');
  if(r==='float'){ s+=L(40,20,40,60)+`<rect x="34" y="60" width="12" height="22" rx="5" fill="#e0452a"/><rect x="38" y="46" width="4" height="14" fill="#f2ecde"/>`+L(40,82,40,150)+dot(40,120,'#777',3)+L(40,150,40,170,'#9fd0ff')+hook(40,170)+dot(41,190,'#'+bc,4)+T(56,66,'ウキ')+T(52,122,'ガン玉')+T(52,160,'ハリス '+Ld)+T(58,190,'針 '+H+' / '+bt)+T(52,40,'道糸 '+LINES[cfg.line].n); }
  else if(r==='sabiki'){ s+=L(40,20,40,200)+`<rect x="30" y="196" width="20" height="22" rx="3" fill="#c97a4a"/>`+T(56,214,'カゴ(コマセ:'+bt+')'); for(let i=0;i<6;i++){ const y=50+i*24; s+=L(40,y,62,y+6,'#f2a0b8')+hook(62,y+6)+dot(60,y+12,'#f2a0b8',2); } s+=T(78,70,'ハリス '+Ld)+T(78,92,'サバ皮・魚皮の擬餌針 '+H)+T(52,40,'道糸')+T(100,150,'(6本針)'); }
  else if(r==='nage'){ s+=L(40,20,40,120)+L(40,120,40,150)+L(40,150,70,150,'#9fd0ff')+L(40,150,40,185,'#cfd6dc')+`<ellipse cx="40" cy="195" rx="7" ry="10" fill="#777"/>`+hook(70,150)+dot(72,172,'#'+bc,4)+T(84,150,'ハリス '+Ld)+T(84,180,'針 '+H+' / '+bt)+T(52,200,'オモリ')+T(52,128,'天秤')+T(52,40,'道糸'); }
  else if(r==='bottom'){ s+=L(40,20,40,190)+`<ellipse cx="40" cy="200" rx="7" ry="10" fill="#777"/>`+L(40,120,66,128,'#9fd0ff')+hook(66,128)+dot(68,150,'#'+bc,4)+L(40,165,66,173,'#9fd0ff')+hook(66,173)+dot(68,195,'#'+bc,4)+T(84,126,'胴付き仕掛け(2本針)')+T(84,150,'針 '+H)+T(84,172,bt)+T(52,205,'オモリ')+T(52,40,'道糸')+T(84,220,'ハリス '+Ld); }
  else if(r==='live'){ s+=L(40,20,40,110)+dot(40,110,'#e0a040',4)+L(40,110,40,150,'#9fd0ff')+hook(40,150)+`<ellipse cx="62" cy="180" rx="22" ry="8" fill="#9ab0c0"/><polygon points="84,180 98,172 98,188" fill="#9ab0c0"/>`+T(52,106,'ガン玉')+T(70,150,'ハリス '+Ld)+T(30,210,'泳がせ: '+bt+' / 針 '+H)+T(52,40,'道糸'); }
  else { s+=L(40,20,40,80)+`<rect x="37" y="80" width="6" height="10" fill="#aaa"/>`+L(40,90,40,130,'#9fd0ff')+`<ellipse cx="40" cy="150" rx="${r==='spoon'?10:8}" ry="${r==='jig'?16:r==='spoon'?5:7}" fill="#${LURE_COLORS[cfg.color].hex.toString(16).padStart(6,'0')}"/>`+hook(40,162)+T(52,86,'スナップ')+T(52,112,'リーダー '+Ld)+T(58,150,RIGS[r].n+' ('+col+')')+T(58,172,'針 '+H)+T(52,40,'道糸 '+LINES[cfg.line].n); }
  return s+'</svg>';
}
function refreshSetup(){
  const sp=curSpot(); const pref=cfg.prefIdx>=0?curPref():null;
  $('btn-start').disabled=!sp;
  const tempEl=$('r-temp'), note=$('r-note'), fc=$('forecast'); fc.innerHTML='';
  const R=REELS[cfg.reel], wt=RIGS[cfg.rig].wt[cfg.wtIdx];
  const warns=[]; if(cfg.reel==='bait'&&wt<10) warns.push('ベイトリールに軽いリグは飛ばしにくく、バックラッシュしやすい。飛行中に'+(isTouch?'「↓抑え」ボタン':'↓キー')+'でサミングを。');
  if(cfg.reel==='spin'&&wt>45) warns.push('重いリグはスピニングでも投げられるが、ベイトの方が扱いやすい。');
  if(!sp){ tempEl.textContent='--'; note.textContent=''; $('sum-text').textContent='釣り場を選ぶと、この設定で期待できる魚が表示されます。'; $('warn').textContent=warns.join(' '); return; }
  const T=waterTemp(pref,sp,cfg.month); tempEl.textContent=T.toFixed(1);
  note.textContent=T<6?'水が冷たく、魚影は薄い':T>29?'水温が高く、魚の活性が落ちる':T>=14&&T<=26?'魚が活発に動く水温':'';
  const f=forecast(pref,sp,cfg.month,cfg.tod,cfg.rig,cfg.line,{bait:cfg.bait,color:cfg.color,hook:cfg.hook,leader:cfg.leader});
  const gg=(typeof GEO!=='undefined'&&GEO[sp.n])||{}, ff=gg.f!==undefined?gg.f:((sp.w!=='f'&&typeof GEO_PREF_FACE!=='undefined'&&GEO_PREF_FACE[pref.n])||null);
  const dirN=ff===null?'':['北','北東','東','南東','南','南西','西','北西'][Math.round(((ff%360)+360)%360/45)%8];
  $('sum-text').innerHTML=`${pref.n} ${sp.n}${dirN?'<br>'+(sp.w==='f'?'水面':'海')+'は'+dirN+'向き':''}<br>${cfg.month}月・${TODS[cfg.tod].n}・${R.n}・${RIGS[cfg.rig].n}(${wt}g)`;
  if(!f.list.length||f.total<0.12){ fc.innerHTML='<li class="none">この条件ではほとんど釣れそうにありません。仕掛けや月・場所を変えてみよう。</li>'; }
  else { const top=f.list.slice(0,7), mx=top[0].h; for(const x of top){ const li=document.createElement('li'); li.innerHTML=`<span>${x.sp.n}</span><span class="bar"><i style="width:${Math.max(6,x.h/mx*100)}%"></i></span>`; fc.appendChild(li); } }
  if(f.list.length&&f.total<0.4) warns.push('魚の反応は弱めの条件です。');
  $('warn').textContent=warns.join(' ');
}

/* ---------- 画面遷移 ---------- */
function show(id,on){ $(id).classList.toggle('hidden',!on); }
function toTitle(){ mode='title'; ['setup','hud','catch','zukan','pause'].forEach(i=>show(i,false)); show('title',true); show('fishname',true); titleTimer=0; if(world) leaveWorld(); }
function toSetup(){ savePos(); mode='setup'; ['title','hud','catch','zukan','pause','fishname'].forEach(i=>show(i,false)); show('setup',true); if(world) leaveWorld(); buildSetup(); refreshSetup(); }
function toZukan(){ mode='zukan'; ['title','setup','hud','catch','pause'].forEach(i=>show(i,false)); show('zukan',true); show('fishname',false); buildZukan(); }
function buildZukan(sel){
  const list=$('z-list'); list.innerHTML=''; let got=0; SPECIES.forEach(s=>{ if(zukanData[s.id]) got++; });
  $('z-count').textContent=`${got} / ${SPECIES.length} 種 発見`;
  const pick=(s)=>{ const rec=zukanData[s.id]; [...list.children].forEach(c=>c.setAttribute('aria-pressed',c.dataset.id===s.id?'true':'false'));
    showPhotoFish(s,rec?Math.max(rec.max,s.L[1]):s.L[1],{silhouette:!rec,shiftX:-.14,shiftZ:-.05});
    $('z-info').innerHTML=rec?`<h3>${s.n}</h3><div class="sci">${s.sci}</div><p>${s.txt}</p><p>記録: 最大 ${rec.max.toFixed(1)} cm / ${fmtW(rec.maxW)} ・ ${rec.n} 匹</p>`:`<h3>？？？</h3><div class="sci">未発見</div><p>この魚はまだ釣ったことがない。分布: ${s.w==='f'?'淡水':'海水'} / 大きさの目安 ${s.L[0]}〜${s.L[2]} cm</p>`; };
  SPECIES.forEach(s=>{ const rec=zukanData[s.id]; const b=document.createElement('button'); b.dataset.id=s.id; b.setAttribute('aria-pressed','false'); b.innerHTML=`<span>${rec?s.n:'？？？？'}</span><span class="q">${rec?rec.n+'匹':''}</span>`; b.onclick=()=>pick(s); list.appendChild(b); });
  pick(sel||SPECIES[0]);
}
function fmtW(kg){ return kg<1?Math.round(kg*1000)+' g':kg.toFixed(2)+' kg'; }

/* ---------- 3D初期化 ---------- */
function initThree(){
  renderer=new THREE.WebGLRenderer({canvas:$('gl'),antialias:true}); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.setSize(innerWidth,innerHeight,false);
  camera=new THREE.PerspectiveCamera(68,innerWidth/innerHeight,0.08,6000); camera.rotation.order='YXZ';
  initPhoto();
  addEventListener('resize',()=>{ renderer.setSize(innerWidth,innerHeight,false); camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); photoCam.aspect=innerWidth/innerHeight; photoCam.updateProjectionMatrix(); });
}

/* ---------- ゲーム世界 ---------- */
const P={x:0,z:0,y:0,yaw:Math.PI,pitch:.12};
const aim={yaw:Math.PI,pitch:.45}; let aimT=-9; let lsim=null; const LN=44;
let rod={root:null,segs:[],tip:null,crank:null,pitch:.45,kick:0,swing:0,tap:0,hitK:0,bend:0};
let rigMesh=null,lineObj=null,lineAttr=null,marker=null,ripples=[],fishObj=null,fishState={x:0,z:0,hd:0,jump:0,y:-.5},netObj=null,landAnim=null;
let hudT=0,msgT=0,prevState='ready',caughtList=[];
function leaveWorld(){ if(world){ world.dispose(); world=null; } if(rod&&rod.root&&rod.root.parent) rod.root.parent.remove(rod.root); lsim=null; if(camera.parent) camera.parent.remove(camera); scene=null; sim=null; rigMesh=lineObj=marker=fishObj=netObj=null; ripples=[]; Snd.setDrag(0); if(document.pointerLockElement) document.exitPointerLock(); }

function buildRod(){
  const root=new THREE.Group(); scene.add(root); root.rotation.order='YXZ';
  const blank=new THREE.MeshStandardMaterial({color:0x1b2430,roughness:.35,metalness:.4}), cork=new THREE.MeshStandardMaterial({color:0xb08a5a,roughness:.9}), metal=new THREE.MeshStandardMaterial({color:0xb9c0c8,roughness:.25,metalness:.8}), red=new THREE.MeshStandardMaterial({color:0xe0452a,roughness:.5});
  const grip=new THREE.Mesh(new THREE.CylinderGeometry(.017,.017,.34,10),cork); grip.rotation.x=Math.PI/2; grip.position.z=.15; root.add(grip);
  const lens=[.55,.55,.5,.45,.4], r0=[.011,.009,.0075,.006,.0045], r1=[.009,.0075,.006,.0045,.0028]; let parent=root, off=0; const segs=[];
  for(let i=0;i<5;i++){ const g=new THREE.Group(); g.position.z=-off; parent.add(g);
    const geo=new THREE.CylinderGeometry(r1[i],r0[i],lens[i],8); geo.rotateX(-Math.PI/2); geo.translate(0,0,-lens[i]/2); const m=new THREE.Mesh(geo,i===0?red:blank); g.add(m);
    segs.push(g); parent=g; off=lens[i]; }
  const tip=new THREE.Object3D(); tip.position.z=-off; parent.add(tip);
  // リール
  const reel=new THREE.Group(); reel.position.set(0,-.04,.0); root.add(reel);
  if(cfg.reel==='spin'){ const sp=new THREE.Mesh(new THREE.CylinderGeometry(.034,.03,.05,16),metal); sp.position.y=-.03; reel.add(sp); const rot=new THREE.Mesh(new THREE.CylinderGeometry(.036,.036,.012,16),metal); rot.position.y=-.005; reel.add(rot); const leg=new THREE.Mesh(new THREE.BoxGeometry(.012,.04,.03),metal); leg.position.y=.0; reel.add(leg); }
  else { const bd=new THREE.Mesh(new THREE.BoxGeometry(.07,.05,.045),new THREE.MeshStandardMaterial({color:0x1a1a1e,roughness:.3,metalness:.6})); bd.position.y=.02; reel.add(bd); const sp=new THREE.Mesh(new THREE.CylinderGeometry(.02,.02,.062,12),metal); sp.rotation.z=Math.PI/2; sp.position.y=.02; reel.add(sp); }
  // 手と腕(一人称): 指がグリップを握り込む形
  const skin=new THREE.MeshStandardMaterial({color:0xe2b496,roughness:.52}), sleeve=new THREE.MeshStandardMaterial({color:0x4a6a96,roughness:.85}), cuff=new THREE.MeshStandardMaterial({color:0x2f4566,roughness:.8});
  const makeHand=(z,side,gr)=>{
    const h=new THREE.Group(); h.position.set(0,0,z); root.add(h); const R=gr+.0085;
    const V=(x,y,z)=>new THREE.Vector3(x,y,z), UP=V(0,1,0);
    const limb=(p,q,r1,r2)=>{ const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z, L=Math.hypot(dx,dy,dz)||.001; const m=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,L,9),skin); m.position.set(p.x+dx/2,p.y+dy/2,p.z+dz/2); m.quaternion.setFromUnitVectors(UP,new THREE.Vector3(dx/L,dy/L,dz/L)); h.add(m); return m; };
    const ball=(p,r,sx,sy,sz,mat)=>{ const m=new THREE.Mesh(new THREE.SphereGeometry(r,10,8),mat||skin); m.position.set(p.x,p.y,p.z); if(sx) m.scale.set(sx,sy,sz); h.add(m); return m; };
    const nailM=new THREE.MeshStandardMaterial({color:0xf0cdbb,roughness:.35});
    // 手のひら・甲
    ball(V(side*.004,gr+.016,.0),1,1,1,1).scale.set(.033,.017,.046);
    ball(V(side*.004,gr+.022,.0),1,1,1,1).scale.set(.03,.013,.042);
    // 指: 付け根→第一関節→第二関節→指先 の3節で握り込む
    const flen=[1,1.08,1.04,.88], rad=[.0088,.0092,.0088,.0078];
    for(let i=0;i<4;i++){
      const z=-.033+i*.0215, th0=Math.PI*.42, tot=Math.PI*1.22*flen[i];
      const ang=f=>th0+tot*f, pt=(f,rr)=>V(Math.cos(ang(f))*(rr||R),Math.sin(ang(f))*(rr||R),z);
      const P=[pt(0,R+.003),pt(.42),pt(.72),pt(1,R-.001)];
      limb(P[0],P[1],rad[i],rad[i]*.92); limb(P[1],P[2],rad[i]*.92,rad[i]*.82); limb(P[2],P[3],rad[i]*.82,rad[i]*.7);
      ball(P[0],rad[i]*1.12); ball(P[1],rad[i]*.95); ball(P[2],rad[i]*.85); ball(P[3],rad[i]*.72);
      const n=ball(pt(.97,R+.003),.0058,1,.55,1.1,nailM); n.rotation.z=ang(.97)+Math.PI/2;
    }
    // 親指: 2節。グリップの手前側に沿わせる
    { const tb=V(side*-.012,gr+.012,-.034), t1=V(side*-.02,gr+.024,-.052), t2=V(side*-.015,gr+.03,-.07);
      limb(tb,t1,.0105,.0095); limb(t1,t2,.0095,.0082); ball(tb,.0108); ball(t1,.0098); ball(t2,.0086); const n=ball(V(t2.x,t2.y+.004,t2.z-.002),.0056,1,.5,1.1,nailM); n.rotation.x=-.4; }
    // 手首〜前腕(袖)
    const dir=new THREE.Vector3(side*.3,-.22,.93).normalize(); const fl=.42;
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(.03,.022,fl,12),sleeve); arm.position.set(side*.006,gr+.022,.075).addScaledVector(dir,fl/2+.012); arm.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir); h.add(arm);
    const cf=new THREE.Mesh(new THREE.CylinderGeometry(.0235,.0235,.034,12),cuff); cf.position.set(side*.006,gr+.022,.075).addScaledVector(dir,.03); cf.quaternion.copy(arm.quaternion); h.add(cf);
    return h; };
  makeHand(.2,1,.0175);   // 右手: 後ろのグリップ
  makeHand(-.09,-1,.012); // 左手: 前方(ブランクス)
  const crank=new THREE.Group(); crank.position.set(.045,.0,0); reel.add(crank);
  const arm=new THREE.Mesh(new THREE.BoxGeometry(.006,.006,.05),metal); arm.position.z=.0; crank.add(arm); const knob=new THREE.Mesh(new THREE.SphereGeometry(.011,8,6),red); knob.position.set(.01,0,.025); crank.add(knob);
  root.rotation.x=.45; rod={root,segs,tip,crank,pitch:.45,kick:0,swing:0,tap:0,hitK:0,bend:0};
}
function makeRigMesh(id){
  const g=new THREE.Group(); const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.4,metalness:.3},o||{}));
  const hs=[.7,1,1.4][cfg.hook], baitCol=(BAITS[cfg.bait]||{col:0xcccccc}).col, lureCol=LURE_COLORS[cfg.color].hex;
  const hang=new THREE.Group(); g.add(hang); const term=new THREE.Group(); hang.add(term);
  const ln=new THREE.Mesh(new THREE.CylinderGeometry(.004,.004,1,4),new THREE.MeshBasicMaterial({color:0xdfe8f5,transparent:true,opacity:.6})); hang.add(ln); ln.visible=false;
  const hook=(parent,x,y,z)=>{ const h=new THREE.Mesh(new THREE.TorusGeometry(.022*hs,.0025,4,12,Math.PI*1.5),M(0xe8e8e8,{metalness:.9,roughness:.2})); h.position.set(x,y,z); parent.add(h); return h; };
  const bait=(parent,x,y,z)=>{ const k=cfg.bait; let m; if(k==='aoiso'||k==='mimizu'){ m=new THREE.Mesh(new THREE.CylinderGeometry(.006,.006,.09,5),M(baitCol,{roughness:.8})); m.rotation.z=.6; }
    else if(k==='neriesa'){ m=new THREE.Mesh(new THREE.SphereGeometry(.014,8,6),M(baitCol,{roughness:.9})); }
    else if(k==='kirimi'){ m=new THREE.Mesh(new THREE.BoxGeometry(.012,.07,.02),M(baitCol,{roughness:.7})); }
    else { m=new THREE.Mesh(new THREE.CylinderGeometry(.008,.006,.05,6),M(baitCol,{roughness:.6})); m.rotation.z=.4; }
    m.position.set(x,y,z); parent.add(m); return m; };
  const sink=(parent,x,y,z,s)=>{ const m=new THREE.Mesh(new THREE.SphereGeometry(.018*(s||1),8,6),M(0x666a70,{metalness:.8})); m.position.set(x,y,z); parent.add(m); return m; };
  const branch=(parent,y,len,col,withBait,ang)=>{ const a=ang===undefined?Math.PI/2:ang, sa=Math.sin(a), ca=Math.cos(a), ex=len*sa, ey=y-len*ca; const c=new THREE.Mesh(new THREE.CylinderGeometry(.0025,.0025,Math.max(.001,len),3),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.7})); c.rotation.z=a; c.position.set(ex/2,(y+ey)/2,0); parent.add(c); hook(parent,ex,ey-.03*hs,0); if(withBait) bait(parent,ex+.01,ey-.07*hs,0); };
  if(id==='float'){ const b=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,.22,10),M(0xe0452a)); b.position.y=.1; g.add(b); const t=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.2,6),M(0xf2ecde)); t.position.y=.3; g.add(t); const tip=new THREE.Mesh(new THREE.CylinderGeometry(.013,.013,.07,6),M(0xe0452a)); tip.position.y=.42; g.add(tip);
    ln.visible=true; sink(term,0,.45,0,.9); hook(term,0,-.03,0); bait(term,.005,-.09,0); }
  else if(id==='sabiki'){ ln.visible=true; const bk=new THREE.Mesh(new THREE.CylinderGeometry(.03,.025,.08,8),M(0xc97a4a)); bk.position.y=.05; term.add(bk); sink(term,0,-.05,0,1.4);
    for(let i=0;i<6;i++){ const by=.22+i*.2; branch(term,by,.1,0xf2a0b8,false,.3); const sk=new THREE.Mesh(new THREE.ConeGeometry(.006,.05,4),M(0xf2a0b8)); sk.rotation.z=.3+Math.PI; sk.position.set(.1*Math.sin(.3)*.8,by-.1*Math.cos(.3)*.8-.02,0); term.add(sk); } }
  else if(id==='nage'||id==='bottom'){ ln.visible=true; const sw=new THREE.Mesh(new THREE.SphereGeometry(.03,8,6),M(0x666a70,{metalness:.8})); sw.scale.y=1.4; sw.position.y=-.03; term.add(sw);
    if(id==='nage'){ const arm=new THREE.Mesh(new THREE.CylinderGeometry(.003,.003,.3,4),M(0xcfd6dc,{metalness:.8})); arm.rotation.z=Math.PI/2; arm.position.set(.15,.28,0); term.add(arm); branch(term,.28,.0,0xffffff,false); const lead=new THREE.Mesh(new THREE.CylinderGeometry(.002,.002,.35,3),new THREE.MeshBasicMaterial({color:0x9fd0ff,transparent:true,opacity:.6})); lead.rotation.z=Math.PI/2; lead.position.set(.3+.17,.28,0); term.add(lead); hook(term,.65,.25,0); bait(term,.66,.2,0); }
    else { branch(term,.35,.3,0x9fd0ff,true,1.0); branch(term,.7,.3,0x9fd0ff,true,1.0); } }
  else if(id==='live'){ ln.visible=true; sink(term,0,.4,0,1.1); hook(term,0,.0,0);
    let f=null; try{ f=createFish(SP_BY_ID.aji,14,{}); f.rotation.y=Math.PI/2; f.scale.setScalar(1); f.position.set(.0,-.08,0); term.add(f); g.userData.fish=f; }catch(e){ const m=new THREE.Mesh(new THREE.SphereGeometry(.05,8,6),M(0x9ab0c0)); m.scale.z=2.2; term.add(m); } }
  else if(id==='popper'){ const b=new THREE.Mesh(new THREE.SphereGeometry(.07,12,8),M(lureCol)); b.scale.set(.8,.8,1.7); b.position.y=.02; g.add(b); const e=new THREE.Mesh(new THREE.SphereGeometry(.06,10,6),M(0xe86a2a)); e.scale.set(.75,.4,1.6); e.position.y=-.03; g.add(e); const th=new THREE.Mesh(new THREE.TorusGeometry(.03,.003,4,10),M(0xdddddd,{metalness:.9})); th.position.set(0,-.06,-.1); g.add(th); }
  else if(id==='minnow'||id==='jig'||id==='spoon'){ const b=new THREE.Mesh(new THREE.SphereGeometry(.06,12,8),M(lureCol,{metalness:.7,roughness:.2})); b.scale.set(id==='spoon'?1.2:.6,id==='spoon'?.25:.7,id==='minnow'?2.2:1.8); g.add(b);
    const e=new THREE.Mesh(new THREE.SphereGeometry(.012,6,6),M(0xe0452a)); e.position.set(0,.02,.12); g.add(e); if(id==='minnow'){ const lip=new THREE.Mesh(new THREE.BoxGeometry(.05,.004,.04),M(0x333333)); lip.position.set(0,-.02,.17); g.add(lip); }
    hook(g,0,-.07,.04); hook(g,0,-.07,-.09); }
  else if(id==='worm'){ const b=new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),M(lureCol)); g.add(b); const t=new THREE.Mesh(new THREE.ConeGeometry(.02,.14,6),M(lureCol)); t.rotation.x=Math.PI/2; t.position.z=.09; g.add(t); hook(g,0,-.04,0); }
  g.userData.setDepth=(d)=>{ if(!ln.visible) return; ln.scale.y=Math.max(.01,d); ln.position.y=-d/2; term.position.y=-d; };
  return g;
}
function setupRig(){
  rigMesh=makeRigMesh(cfg.rig); scene.add(rigMesh);
  const N=LN; const geo=new THREE.BufferGeometry(); lineAttr=new THREE.BufferAttribute(new Float32Array(N*3),3); geo.setAttribute('position',lineAttr);
  lineObj=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0xf0f4ff,transparent:true,opacity:.85})); lineObj.frustumCulled=false; scene.add(lineObj);
  marker=new THREE.Mesh(new THREE.RingGeometry(.9,1.0,32),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.7,depthWrite:false,side:THREE.DoubleSide})); marker.rotation.x=-Math.PI/2; marker.visible=false; scene.add(marker);
  for(let i=0;i<12;i++){ const m=new THREE.Mesh(new THREE.RingGeometry(.9,1.0,40),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide})); m.rotation.x=-Math.PI/2; m.visible=false; scene.add(m); ripples.push({m,life:0,max:1,size:2,x:0,z:0}); }
  // タモ網
  netObj=new THREE.Group(); const hd=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,3.4,6),new THREE.MeshStandardMaterial({color:0x2a2f38})); hd.rotation.x=Math.PI/2; hd.position.z=1.7; netObj.add(hd);
  const hoop=new THREE.Mesh(new THREE.TorusGeometry(.38,.02,6,28),new THREE.MeshStandardMaterial({color:0xc9ced4,metalness:.7,roughness:.3})); netObj.add(hoop);
  const bag=new THREE.Mesh(new THREE.SphereGeometry(.38,14,8,0,Math.PI*2,Math.PI/2,Math.PI/2),new THREE.MeshBasicMaterial({color:0xc8d0d8,wireframe:true,transparent:true,opacity:.8})); bag.rotation.x=Math.PI/2*0; netObj.add(bag); netObj.visible=false; scene.add(netObj);
}
function ripple(x,z,size,life){ const r=ripples.find(q=>q.life<=0); if(!r) return; r.life=r.max=life||1.4; r.size=size||2; r.x=x; r.z=z; r.m.visible=true; r.m.position.set(x,(world?world.waveH(x,z,clockT):0)+.05,z); }

/* ---------- 入力 ---------- */
const POSK='zenkoku_choko_pos_v1'; let posMem={}; try{ posMem=JSON.parse(localStorage.getItem(POSK)||'{}'); }catch(e){}
function posKey(){ return cfg.prefIdx+':'+cfg.spotIdx; }
function savePos(){ if(!world||!started) return; posMem[posKey()]={x:+P.x.toFixed(2),z:+P.z.toFixed(2),yaw:+P.yaw.toFixed(3),pitch:+P.pitch.toFixed(3)}; try{ localStorage.setItem(POSK,JSON.stringify(posMem)); }catch(e){} }
setInterval(()=>{ if(mode==='game') savePos(); },2000);
const keys={}; let edge={space:false,spaceUp:false,up:false,r:false}; let presses=0,lastReel=null,dragDelta=0,tanaDelta=0;
let locked=false,dragging=false;
function canvasFocus(){ try{ $('gl').focus(); }catch(e){} }
addEventListener('keydown',e=>{
  const c=e.code;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(c)) e.preventDefault();
  Snd.init(); Snd.resume();
  if(mode==='catch'){ if(!e.repeat&&(c==='Enter'||c==='Space')) closeCatch(); return; }
  if(mode!=='game') return;
  if(e.repeat) return;
  if(c==='Escape'){ if(performance.now()-lockExitAt>400) togglePause(); return; }
  if(!started||paused) return;
  keys[c]=true;
  if(c==='Space') edge.space=true;
  if(c==='ArrowUp') edge.up=true;
  if(c==='KeyR') edge.r=true;
  if(c==='KeyC'){ aim.yaw=P.yaw; aim.pitch=.45; aimT=clockT; msg('竿を視線の向きに合わせた','warn'); }
  if(c==='ArrowLeft'&&lastReel!=='L'){ presses++; lastReel='L'; Snd.click(); }
  if(c==='ArrowRight'&&lastReel!=='R'){ presses++; lastReel='R'; Snd.click(); }
  if(c==='BracketLeft') dragDelta-=.05; if(c==='BracketRight') dragDelta+=.05;
  if(c==='KeyZ'){ tanaDelta-=.5; hudT=0; } if(c==='KeyX'){ tanaDelta+=.5; hudT=0; }
  if(c==='KeyH') $('h-help').classList.toggle('hidden');
  if(c==='KeyM'){ Snd.setOn(!Snd.on); $('p-sound').textContent='音: '+(Snd.on?'オン':'オフ'); msg(Snd.on?'音 オン':'音 オフ','warn'); }
});
function releaseKeys(){ for(const k in keys) keys[k]=false; edge={space:false,spaceUp:false,up:false,r:false}; presses=0; lastReel=null; }
addEventListener('blur',releaseKeys); document.addEventListener('visibilitychange',()=>{ if(document.hidden) releaseKeys(); });
addEventListener('keyup',e=>{ keys[e.code]=false; if(e.code==='Space') edge.spaceUp=true; });
addEventListener('blur',()=>{ for(const k in keys) keys[k]=false; });
addEventListener('wheel',e=>{ if(mode==='game'&&started&&!paused) dragDelta+=e.deltaY<0?.05:-.05; },{passive:true});
document.addEventListener('mousemove',e=>{ if(mode!=='game'||!started||paused) return; if(e.buttons&2){ aim.yaw-=e.movementX*.0024; aim.pitch=clamp(aim.pitch-e.movementY*.0024,.05,1.35); aimT=clockT; } else if(locked||dragging){ P.yaw-=e.movementX*.0024; P.pitch=clamp(P.pitch-e.movementY*.0024,-1.2,1.35); } });
window.addEventListener('contextmenu',e=>{ if(mode==='game') e.preventDefault(); });
document.addEventListener('mousedown',e=>{ if(mode==='game'&&started&&!paused&&e.button===0&&e.target===$('gl')) dragging=true; });
addEventListener('mouseup',()=>{ dragging=false; });
/* ===== タッチ操作(スマホ・タブレット) ===== */
const isTouch=(()=>{ try{ return /[?&]touch=1/.test(location.search)||matchMedia('(pointer:coarse)').matches||('ontouchstart' in window); }catch(e){ return false; } })();
if(isTouch) document.body.classList.add('touch');
(function setupTouch(){
  if(!isTouch) return;
  const gl=$('gl'), T=$('touch'); let rodMode=false;
  const active=()=>mode==='game'&&started&&!paused;
  setInterval(()=>{ T.classList.toggle('hidden',!active()); },250);
  // 視点ドラッグ(1本指)・仮想スティック: Touch Events で複数指を安全に扱う
  const joy=$('joy'), knob=$('joy-k'); let lookId=null,lx=0,ly=0,jid=null;
  const inUI=el=>!!(el&&el.closest&&el.closest('#touch,#pause,#catch,#h-start,.overlay'));
  const setStick=(dx,dy)=>{ const R=64, l=Math.hypot(dx,dy)||1, k=Math.min(1,l/R); const nx=dx/l*k, ny=dy/l*k; knob.style.transform='translate('+(nx*40)+'px,'+(ny*40)+'px)';
    keys.KeyW=ny<-.3; keys.KeyS=ny>.3; keys.KeyA=nx<-.3; keys.KeyD=nx>.3; };
  const stickReset=()=>{ jid=null; keys.KeyW=keys.KeyS=keys.KeyA=keys.KeyD=false; knob.style.transform=''; };
  const jpos=t=>{ const r=joy.getBoundingClientRect(); setStick(t.clientX-(r.left+r.width/2),t.clientY-(r.top+r.height/2)); };
  document.addEventListener('touchstart',e=>{ if(!active()){ return; } for(const t of e.changedTouches){
      if(jid===null&&joy.contains(t.target)){ jid=t.identifier; jpos(t); e.preventDefault(); }
      else if(lookId===null&&!inUI(t.target)){ lookId=t.identifier; lx=t.clientX; ly=t.clientY; Snd.init(); Snd.resume(); } } },{passive:false});
  document.addEventListener('touchmove',e=>{ if(jid===null&&lookId===null) return; if(!active()){ stickReset(); lookId=null; return; }
    for(const t of e.changedTouches){
      if(t.identifier===jid){ jpos(t); e.preventDefault(); }
      else if(t.identifier===lookId){ const dx=t.clientX-lx, dy=t.clientY-ly; lx=t.clientX; ly=t.clientY;
        if(rodMode){ aim.yaw-=dx*.0055; aim.pitch=clamp(aim.pitch-dy*.0055,.05,1.35); aimT=clockT; } else { P.yaw-=dx*.0055; P.pitch=clamp(P.pitch-dy*.0055,-1.2,1.35); } e.preventDefault(); } } },{passive:false});
  const tend=e=>{ for(const t of e.changedTouches){ if(t.identifier===jid) stickReset(); if(t.identifier===lookId) lookId=null; } };
  document.addEventListener('touchend',tend); document.addEventListener('touchcancel',tend);
  // ボタン
  const btn=(id,down,up)=>{ const el=$(id); el.addEventListener('pointerdown',e=>{ e.preventDefault(); try{ el.setPointerCapture(e.pointerId); }catch(_){} el.classList.add('on'); Snd.init(); Snd.resume(); if(active()) down&&down(); });
    const end=e=>{ el.classList.remove('on'); if(up) up(); }; el.addEventListener('pointerup',end); el.addEventListener('pointercancel',end); el.addEventListener('contextmenu',e=>e.preventDefault()); };
  btn('t-cast',()=>{ if(!keys.Space){ keys.Space=true; edge.space=true; } },()=>{ if(keys.Space){ keys.Space=false; edge.spaceUp=true; } });
  btn('t-up',()=>{ keys.ArrowUp=true; edge.up=true; },()=>{ keys.ArrowUp=false; });
  btn('t-down',()=>{ keys.ArrowDown=true; },()=>{ keys.ArrowDown=false; });
  btn('t-reel',()=>{ presses++; Snd.click(); }); // 連打で巻く(1タップ=1回転)
  btn('t-dm',()=>{ dragDelta-=.05; }); btn('t-dp',()=>{ dragDelta+=.05; });
  btn('t-ret',()=>{ edge.r=true; });
  btn('t-zm',()=>{ tanaDelta-=.5; hudT=0; }); btn('t-zp',()=>{ tanaDelta+=.5; hudT=0; });
  btn('t-c',()=>{ aim.yaw=P.yaw; aim.pitch=.45; aimT=clockT; msg('竿を視線の向きに合わせた','warn'); });
  btn('t-menu',()=>{ togglePause(); });
  const rb=$('t-rod'); rb.addEventListener('pointerdown',e=>{ e.preventDefault(); rodMode=!rodMode; rb.classList.toggle('on',rodMode); rb.textContent='竿操作 '+(rodMode?'ON':'OFF'); });
  // 画面の拡大・長押しメニューを抑止
  document.addEventListener('gesturestart',e=>e.preventDefault());
})();
let lockExitAt=0;
document.addEventListener('pointerlockchange',()=>{ const was=locked; locked=document.pointerLockElement===$('gl'); if(was&&!locked&&mode==='game'&&started&&!paused){ lockExitAt=performance.now(); togglePause(); } });
document.addEventListener('pointerlockerror',()=>{ locked=false; });
function tryLock(){ try{ const p=$('gl').requestPointerLock(); if(p&&p.catch) p.catch(()=>{}); }catch(e){} }
function togglePause(){ if(!started) return; paused=!paused; show('pause',paused); if(paused&&document.pointerLockElement) document.exitPointerLock(); if(!paused) canvasFocus(); }

/* ---------- ゲーム開始 ---------- */
function startGame(){
  const pref=curPref(), spot=curSpot();
  Snd.init(); Snd.resume();
  ['title','setup','catch','zukan','pause','fishname'].forEach(i=>show(i,false)); show('hud',true); show('h-start',true);
  mode='game'; started=false; paused=true; caughtList=[];
  scene=new THREE.Scene(); scene.add(camera);
  world=buildWorld(scene,spot,cfg.month,cfg.tod);
  buildRod(); setupRig();
  const wt=RIGS[cfg.rig].wt[cfg.wtIdx];
  sim=new FishingSim({pref,spot,month:cfg.month,tod:cfg.tod,reel:cfg.reel,rig:cfg.rig,line:cfg.line,wt,bait:cfg.bait,color:cfg.color,hook:cfg.hook,leader:cfg.leader},{depth:world.depth,flow:world.flow});
  P.x=world.spawn.x; P.z=world.spawn.z; P.yaw=world.spawn.yaw; P.pitch=.0; lsim=null;
  { const m=posMem[posKey()]; if(m&&isFinite(m.x)&&isFinite(m.z)&&world.walkable(m.x,m.z)){ P.x=m.x; P.z=m.z; P.yaw=m.yaw; P.pitch=m.pitch; } } aim.yaw=P.yaw; aim.pitch=.45; P.y=world.standHeight(P.x,P.z)+1.55;
  $('h-spot').textContent=`${pref.n}・${spot.n}`;
  $('h-count').textContent='0'; $('h-last').textContent='';
  $('h-help').innerHTML=`<b>歩く</b><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <kbd>Shift</kbd>走る<br><b>視点</b>マウス(ドラッグ可) / <kbd>Q</kbd><kbd>E</kbd>旋回 <kbd>T</kbd><kbd>G</kbd>上下<br><b>竿の向き</b>右ドラッグ / <kbd>J</kbd><kbd>L</kbd>左右 <kbd>I</kbd><kbd>K</kbd>上下 <kbd>C</kbd>視線に合わせる<br><b>キャスト</b><kbd>Space</kbd>長押し→離す(上向きほど遠投)<br><b>巻く</b><kbd>←</kbd><kbd>→</kbd>交互に押す<br><b>アワセ</b>アタリで<kbd>↑</kbd><br><b>ファイト</b><kbd>↑</kbd>竿を立てる <kbd>↓</kbd>寝かせる<br><b>ドラグ</b><kbd>[</kbd><kbd>]</kbd> / ホイール<br><b>タナ</b><kbd>Z</kbd>浅く <kbd>X</kbd>深く(ウキ・サビキ・泳がせ)<br><b>その他</b><kbd>R</kbd>回収 <kbd>Space</kbd>巻き中シャクリ`+(cfg.reel==='bait'?'<br><b>サミング</b>飛行中に<kbd>↓</kbd>長押し':'');
  show('g-cast',false); show('g-fight',false); show('g-bite',false);
  prevState='ready'; clockT=0; hudT=0;
}
$('h-start').addEventListener('click',()=>{ started=true; paused=false; show('h-start',false); tryLock(); canvasFocus(); Snd.init(); Snd.resume(); setTimeout(()=>{ if(mode==='game') $('h-help').classList.add('hidden'); },16000); });

/* ---------- メッセージ ---------- */
function clearMsg(){ const el=$('h-msg'); el.className=''; el.textContent=''; ['h-prompt','h-hint'].forEach(i=>{ const e=$(i); if(e) e.textContent=''; }); }
function msg(t,lv,cls){ const el=$('h-msg'); el.textContent=t; el.className=''; void el.offsetWidth; el.className='show '+(cls||lv||''); }

/* ---------- イベント処理 ---------- */
function handleEvents(){
  const evs=sim.events.splice(0);
  for(const e of evs){ try{
    switch(e.t){
      case 'cast': Snd.whoosh(e.power); rod.kick=.35; break;
      case 'splash': ripple(e.x,e.z,2+e.big*3,1.8); ripple(e.x,e.z,1+e.big*2,1.2); Snd.splash(e.big); break;
      case 'land': Snd.tone(180,.1,'sine',.2); break;
      case 'tap': rod.tap=1; Snd.tap(); if(!msgT||clockT-msgT>1.5){ msg('コツ…','warn'); msgT=clockT; } break;
      case 'hit': rod.hitK=1; Snd.ping(); msg('アタリ!!','hit','hit'); break;
      case 'spook': case 'miss': Snd.bad(); break;
      case 'swing': rod.swing=.35; break;
      case 'twitch': rod.swing=.15; if(sim.rig){ const en=lsim&&lsim.entry; ripple(en?en.x:sim.rig.x,en?en.z:sim.rig.z,1,.9); } break;
      case 'msg': msg(e.m,e.lv); if(e.lv==='bad') Snd.bad(); if(e.lv==='good') Snd.good(); break;
      case 'hooked': makeFish(e.sp,e.L); show('g-fight',true); $('f-name').textContent='ヒット!'; msg('ヒット!','good'); Snd.good(); rod.swing=.5; break;
      case 'jump': fishState.jump=.85; break;
      case 'break': case 'bare': case 'spool': removeFish(); show('g-fight',false); Snd.bad(); break;
      case 'landing': startLandAnim(e.method); break;
      case 'caught': onCaught(e.rec); break;
      case 'retrieved': break;
      case 'backlash': Snd.bad(); break;
    }
  }catch(err){ console.warn('event',e.t,err); } }
}

/* ---------- 魚の表示 ---------- */
function makeFish(sp,L){
  removeFish(); fishObj=new THREE.Group(); const f=createFish(sp,L); fishObj.add(f); fishObj.userData.fish=f; scene.add(fishObj);
  const fs=sim.fish; fishState.x=fs?fs.x||sim.rig.x:sim.rig.x; fishState.z=fs?fs.z||sim.rig.z:sim.rig.z; fishState.hd=0; fishState.jump=0; fishState.y=-.5;
}
function removeFish(){ if(fishObj){ scene.remove(fishObj); const f=fishObj.userData.fish; f&&f.userData.dispose&&f.userData.dispose(); fishObj=null; } landAnim=null; if(netObj) netObj.visible=false; }
function updateFish(dt){
  if(!fishObj||!sim.fish) return; const f=sim.fish;
  if(!isFinite(fishState.x)||!isFinite(fishState.z)){ fishState.x=sim.rig?sim.rig.x:P.x; fishState.z=sim.rig?sim.rig.z:P.z-5; }
  if(!isFinite(f.x)||!isFinite(f.z)){ f.x=fishState.x; f.z=fishState.z; }
  if(sim.state==='fight'){
    const tx=f.x, tz=f.z; const dx=tx-fishState.x, dz=tz-fishState.z; fishState.x+=dx*Math.min(1,dt*8); fishState.z+=dz*Math.min(1,dt*8);
    const awayX=fishState.x-P.x, awayZ=fishState.z-P.z; const sp=Math.hypot(dx,dz)/Math.max(dt,.001);
    let hd=Math.atan2(awayZ+dz*3,-(awayX+dx*3)); // 頭を進行方向(沖側)へ
    let dh=hd-fishState.hd; while(dh>Math.PI) dh-=Math.PI*2; while(dh<-Math.PI) dh+=Math.PI*2; fishState.hd+=dh*Math.min(1,dt*5);
    const depth=world.depth(fishState.x,fishState.z); const targetY=-(.35+Math.min(1.1,depth*.25))*(f.phase==='run'?.6:1)*(1-Math.exp(-sim.fish.dist/6)*.6);
    fishState.y+=(targetY-fishState.y)*Math.min(1,dt*3);
    let y=fishState.y; if(fishState.jump>0){ fishState.jump-=dt; const u=1-fishState.jump/.85; y=Math.max(y,Math.sin(Math.PI*u)*1.1); if(fishState.jump<=0){ ripple(fishState.x,fishState.z,3.2,1.6); Snd.splash(.6); } }
    fishObj.position.set(fishState.x,y+world.waveH(fishState.x,fishState.z,clockT)*.5,fishState.z); fishObj.rotation.set(0,fishState.hd,0);
    fishObj.userData.fish.rotation.z=fishState.jump>0?Math.sin(Math.PI*(1-fishState.jump/.85))*.6:0;
    fishObj.userData.fish.userData.update(clockT,f.phase==='run'||f.phase==='jump'?1.4:.5);
    if((f.phase==='run')&&Math.random()<dt*2.2) ripple(fishState.x,fishState.z,1.3,.9);
    const vis=f.dist<14; fishObj.visible=true;
  } else if(sim.state==='landing'&&landAnim) updateLandAnim(dt);
}
function startLandAnim(method){
  const f=sim.fish; landAnim={method,t:0,dur:sim.landing.dur,x0:fishState.x,z0:fishState.z,y0:fishState.y,hd:fishState.hd}; if(method==='net'){ netObj.visible=true; Snd.tone(300,.15,'sine',.15); }
}
const ease=u=>u<0?0:u>1?1:u*u*(3-2*u);
function updateLandAnim(dt){
  const a=landAnim; a.t+=dt; const u=Math.min(1,a.t/a.dur); const fwd=V3().set(-Math.sin(P.yaw),0,-Math.cos(P.yaw));
  const camPos=V3().set(P.x,P.y,P.z); const front=camPos.clone().addScaledVector(fwd,1.15); front.y=P.y-.42;
  const dirX=a.x0-P.x, dirZ=a.z0-P.z, dl=Math.hypot(dirX,dirZ)||1; const sh=world.standHeight(P.x,P.z);
  const wall=V3().set(P.x+dirX/dl*Math.min(dl,2.0),-.15,P.z+dirZ/dl*Math.min(dl,2.0));
  const fishPos=V3(), fish=fishObj.userData.fish; fishObj.rotation.set(0,a.hd,0);
  if(a.method==='net'){
    const hand=camPos.clone().addScaledVector(fwd,.7).add(V3().set(Math.cos(P.yaw)*.45,-.55,-Math.sin(P.yaw)*.45));
    const F0=V3().set(a.x0,a.y0,a.z0); let H=V3();
    if(u<.3){ fishPos.lerpVectors(F0,wall,ease(u/.3)); H.lerpVectors(hand,fishPos.clone().add(V3().set(0,-.2,0)),ease(u/.3)); }
    else if(u<.5){ fishPos.copy(wall); H.copy(wall).add(V3().set(0,-.25,0)); fishPos.lerp(H,ease((u-.3)/.2)); }
    else if(u<.8){ const up=V3().set(wall.x,sh-.2,wall.z); H.lerpVectors(wall.clone().add(V3().set(0,-.25,0)),up,ease((u-.5)/.3)); fishPos.copy(H).add(V3().set(0,.05,0)); }
    else { const up=V3().set(wall.x,sh-.2,wall.z); H.lerpVectors(up,front,ease((u-.8)/.2)); fishPos.copy(H).add(V3().set(0,.05,0)); }
    netObj.position.copy(H); netObj.lookAt(camPos.clone().add(V3().set(0,-.6,0))); fishObj.position.copy(fishPos);
    if(u>.3) fish.rotation.z=Math.sin(a.t*8)*.15*(1-u);
    fish.userData.update(clockT,u>.5?.6:.9);
    if(u>.28&&u<.32) ripple(wall.x,wall.z,2.2,1.2);
  } else {
    const F0=V3().set(a.x0,a.y0,a.z0);
    if(a.method==='surf'){ const end=V3().set(P.x+dirX/dl*1.2,world.standHeight(P.x+dirX/dl*1.2,P.z+dirZ/dl*1.2)+.07,P.z+dirZ/dl*1.2); fishPos.lerpVectors(F0,end,ease(u)); fish.rotation.x=-Math.PI/2*ease(u); }
    else { const tipW=V3(); rod.tip.getWorldPosition(tipW); const end=a.method==='hand'?front:tipW.clone().add(V3().set(0,-.5,0)); fishPos.lerpVectors(F0,end,ease(u)); fishPos.y+=Math.sin(Math.PI*ease(u))*.8; fish.rotation.z=-Math.PI/2*ease(u)*.8; }
    fishObj.position.copy(fishPos); fish.userData.update(clockT,u<.9?1.3:.3);
  }
}
function onCaught(rec){
  const z=zukanData[rec.sp.id]||{n:0,max:0,maxW:0}; const isNew=!zukanData[rec.sp.id]; const rec2=rec.L>z.max;
  z.n+=rec.qty; z.max=Math.max(z.max,rec.L); z.maxW=Math.max(z.maxW,rec.W); zukanData[rec.sp.id]=z;
  lastCatch={rec,pref:curPref().n,spot:curSpot().n,month:cfg.month,tod:cfg.tod,t:Date.now()};
  SAVE.log.push({id:rec.sp.id,L:+rec.L.toFixed(1),W:+rec.W.toFixed(3),q:rec.qty,pref:lastCatch.pref,spot:lastCatch.spot,m:cfg.month,tod:cfg.tod,t:lastCatch.t}); if(SAVE.log.length>300) SAVE.log=SAVE.log.slice(-300); persist();
  $('h-count').textContent=String(sim.stats.caught); $('h-last').textContent=`${rec.name} ${rec.L.toFixed(1)}cm`;
  removeFish(); show('g-fight',false); clearMsg(); show('hud',false);
  mode='catch'; if(document.pointerLockElement) document.exitPointerLock();
  show('catch',true); $('c-name').textContent=rec.name; $('c-sci').textContent=rec.sp.sci+(rec.name!==rec.sp.n?`　(${rec.sp.n})`:'');
  $('c-size').innerHTML=`${rec.L.toFixed(1)}<small>cm</small>`; $('c-weight').innerHTML=rec.W<1?`${Math.round(rec.W*1000)}<small>g</small>`:`${rec.W.toFixed(2)}<small>kg</small>`;
  show('c-qty-w',rec.qty>1); $('c-qty').innerHTML=`${rec.qty}<small>匹</small>`;
  show('c-new',isNew||rec2); $('c-new').textContent=isNew?'新種':'自己記録';
  const M={net:'タモ入れ',lift:'抜き上げ',surf:'ずり上げ',hand:'手繰り寄せ'}; $('c-meta').textContent=`${M[rec.method]||''} ・ ${cfg.month}月 ${TODS[cfg.tod].n} ・ ${curSpot().n}`; $('c-txt').textContent=rec.sp.txt;
  showPhotoFish(rec.sp,rec.L,{shiftX:0,shiftZ:.2}); Snd.good();
}
function makeShareCanvas(){
  const c=document.createElement('canvas'); c.width=1200; c.height=630; const x=c.getContext('2d'); const lc=lastCatch; if(!lc) return null;
  renderer.render(photoScene,photoCam); const src=renderer.domElement; const sw=src.width, sh=src.height;
  const k=Math.max(1200/sw,630/sh), dw=sw*k, dh=sh*k; x.drawImage(src,(1200-dw)/2,(630-dh)/2,dw,dh);
  const gr=x.createLinearGradient(0,380,0,630); gr.addColorStop(0,'rgba(8,16,28,0)'); gr.addColorStop(1,'rgba(8,16,28,.88)'); x.fillStyle=gr; x.fillRect(0,380,1200,250);
  const gt=x.createLinearGradient(0,0,0,110); gt.addColorStop(0,'rgba(8,16,28,.7)'); gt.addColorStop(1,'rgba(8,16,28,0)'); x.fillStyle=gt; x.fillRect(0,0,1200,110);
  const r=lc.rec, wt=r.W<1?Math.round(r.W*1000)+'g':r.W.toFixed(2)+'kg';
  x.fillStyle='#f4efe3'; x.textBaseline='alphabetic'; x.font='700 64px "Shippori Mincho","Hiragino Mincho ProN",serif'; x.fillText(r.name,48,545);
  const nw=x.measureText(r.name).width; x.font='600 40px "Zen Kaku Gothic New","Hiragino Sans",sans-serif'; x.fillStyle='#ffd27a'; x.fillText(r.L.toFixed(1)+' cm  /  '+wt+(r.qty>1?'  ×'+r.qty:''),48+nw+28,545);
  x.fillStyle='#cfd8e6'; x.font='500 28px "Zen Kaku Gothic New","Hiragino Sans",sans-serif'; x.fillText(lc.pref+' '+lc.spot+' ・ '+lc.month+'月 '+TODS[lc.tod].n,48,596);
  x.fillStyle='#f4efe3'; x.font='700 34px "Shippori Mincho",serif'; x.textAlign='right'; x.fillText('全国釣行',1152,66); x.textAlign='left';
  return c;
}
function shareText(){ const lc=lastCatch, r=lc.rec; return `${lc.pref}・${lc.spot}で${r.name} ${r.L.toFixed(1)}cm を釣った! (${lc.month}月 ${TODS[lc.tod].n}) #全国釣行`; }
function canvasBlob(c){ return new Promise(res=>c.toBlob(b=>res(b),'image/png')); }
async function doShare(){
  if(!lastCatch) return; const c=makeShareCanvas(); const text=shareText(); const url=location.href.split('#')[0];
  let blob=null; try{ blob=c&&await canvasBlob(c); }catch(e){}
  try{ if(blob&&navigator.canShare){ const f=new File([blob],'zenkoku-choko.png',{type:'image/png'}); if(navigator.canShare({files:[f]})){ await navigator.share({files:[f],text,url}); return; } }
    if(navigator.share){ await navigator.share({text,url}); return; } }catch(e){ if(e&&e.name==='AbortError') return; }
  doShareX();
}
function doShareX(){ if(!lastCatch) return; window.open('https://twitter.com/intent/tweet?text='+encodeURIComponent(shareText())+'&url='+encodeURIComponent(location.href.split('#')[0]),'_blank','noopener'); }
async function doSaveImage(){ const c=makeShareCanvas(); if(!c) return; const blob=await canvasBlob(c); if(!blob) return; const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='zenkoku-choko-'+lastCatch.rec.sp.id+'.png'; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1000); }
function closeCatch(){ if(mode!=='catch') return; clearMsg(); show('g-fight',false); show('g-bite',false); show('catch',false); show('hud',true); mode='game'; sim.finish(); prevState='ready'; canvasFocus(); }

/* ---------- ゲーム更新 ---------- */
function tryMove(dx,dz){
  const nx=P.x+dx,nz=P.z+dz, g0=world.ground(P.x,P.z);
  if(world.walkable(nx,nz)&&Math.abs(world.ground(nx,nz)-g0)<.7){ P.x=nx; P.z=nz; return; }
  if(world.walkable(nx,P.z)&&Math.abs(world.ground(nx,P.z)-g0)<.7) P.x=nx; else if(world.walkable(P.x,nz)&&Math.abs(world.ground(P.x,nz)-g0)<.7) P.z=nz;
}
function placeRod(){
  if(!rod||!rod.root) return; const c=Math.cos(aim.yaw), s=Math.sin(aim.yaw);
  // 竿は体に固定され、視点(カメラ)とは独立して向きを持つ
  const fwdX=-s, fwdZ=-c, rightX=c, rightZ=-s;
  rod.root.position.set(P.x+rightX*.22+fwdX*.42, P.y-.5, P.z+rightZ*.22+fwdZ*.42);
  rod.root.rotation.set(aim.pitch+(rod.pitch-.45), aim.yaw, Math.sin(clockT*1.3)*.004);
  rod.root.updateMatrixWorld(true);
}
function wrapA(a){ while(a>Math.PI) a-=Math.PI*2; while(a<-Math.PI) a+=Math.PI*2; return a; }
function stepLine(dt,tip,end,st){
  if(![tip.x,tip.y,tip.z,end.x,end.y,end.z].every(isFinite)) return lsim||stepLine(dt,{x:P.x,y:P.y-.5,z:P.z},{x:P.x,y:P.y-1,z:P.z},'ready');
  if(lsim&&!(isFinite(lsim.len)&&isFinite(lsim.sag))) lsim=null;
  if(!lsim) lsim={x:new Float32Array(LN),y:new Float32Array(LN),z:new Float32Array(LN),len:Math.max(.55,Math.hypot(end.x-tip.x,end.y-tip.y,end.z-tip.z)*1.1),sag:.1,ts:{x:tip.x,y:tip.y,z:tip.z},ph:Math.random()*6};
  const S=lsim;
  // 竿先は少しなめらかに追従(細かい震えを糸に伝えない)
  if(st==='ready') S.ts={x:tip.x,y:tip.y,z:tip.z}; else { const k=Math.min(1,dt*30); S.ts.x+=(tip.x-S.ts.x)*k; S.ts.y+=(tip.y-S.ts.y)*k; S.ts.z+=(tip.z-S.ts.z)*k; }
  tip=S.ts;
  const dx=end.x-tip.x, dy=end.y-tip.y, dz=end.z-tip.z, dist=Math.hypot(dx,dy,dz);
  // 繰り出している糸の長さ(=たるみ)
  const tens=sim.tensionPct||0; let slack;
  if(st==='fight'||st==='landing') slack=.003+.05*clamp(1-tens/30,0,1);
  else if(st==='water'||st==='backlash') slack=sim.retSpeed>.8?.008:.02+Math.min(.1,dist*.0009);
  else if(st==='flying') slack=.01; else slack=.1;
  const tgt=dist*(1+slack)+(st==='ready'||st==='charging'?.08:0);
  if(st==='ready') S.len=tgt; else if(tgt>S.len||st==='flying') S.len=Math.max(S.len,tgt); else S.len+=(tgt-S.len)*Math.min(1,dt*(sim.retSpeed>.3?6:1.2));
  S.len=Math.max(S.len,dist*1.0004);
  const wE=world.waveH(end.x,end.z,clockT), endUnder=end.y<wE-.05;
  // 水中に入る場合: 空中部分(竿先〜入水点)だけたるむ。水中は入水点からルアーへ直線
  let u0=1;
  if(endUnder){ const wTip=world.waveH(tip.x,tip.z,clockT); u0=clamp((tip.y-(wTip+.03))/Math.max(1e-4,tip.y-end.y),.02,.995); }
  const airLen=dist*u0;
  // 余った糸の長さ→放物線のたるみ量(L ≒ D + 8s²/(3D))。水中は直線なので、余りは空中側にだけ割り当てる
  const extra=Math.max(0,S.len-dist), D=Math.max(airLen,.4); const sagT=Math.sqrt(3*D*extra/8);
  S.sag+=(sagT-S.sag)*Math.min(1,dt*(sagT>S.sag?3:7));
  const hz=Math.hypot(dx,dz)||1, nx=-dz/hz, nz=dx/hz, meander=Math.min(1.6,.07*extra);
  for(let i=0;i<LN;i++){
    const u=i/(LN-1); let x=tip.x+dx*u, z=tip.z+dz*u, yl=tip.y+dy*u, y=yl;
    if(u<u0){ const s=u/u0; y=yl-4*S.sag*s*(1-s); }
    if(i>0&&i<LN-1&&u<u0){
      const fl=Math.max(world.ground(x,z),world.waveH(x,z,clockT))+.025;
      if(y<fl){ const w=clamp((fl-y)/.6,0,1), m=meander*w*Math.sin(Math.PI*u/u0)*Math.sin(u*6.5+clockT*.18+S.ph); x+=nx*m; z+=nz*m; y=Math.max(fl,Math.max(world.ground(x,z),world.waveH(x,z,clockT))+.025); }
    }
    S.x[i]=x; S.y[i]=y; S.z[i]=z;
  }
  // 入水点付近の折れ角を少し丸める(水中側は直線を保つ)
  const iE=Math.floor(u0*(LN-1));
  S.entry=endUnder?{x:S.x[Math.min(LN-1,iE)],z:S.z[Math.min(LN-1,iE)]}:null;
  for(let pass=0;pass<3;pass++) for(let i=1;i<LN-1;i++){ if(endUnder&&i>iE-1) continue; S.y[i]=.25*S.y[i-1]+.5*S.y[i]+.25*S.y[i+1]; S.x[i]=.25*S.x[i-1]+.5*S.x[i]+.25*S.x[i+1]; S.z[i]=.25*S.z[i-1]+.5*S.z[i]+.25*S.z[i+1]; }
  for(let i=1;i<LN-1;i++){ if(endUnder&&i>=iE) continue; const fl=Math.max(world.ground(S.x[i],S.z[i]),world.waveH(S.x[i],S.z[i],clockT))+.025; if(S.y[i]<fl) S.y[i]=fl; }
  return S;
}
function updateGame(dt){
  if(!started||paused){ renderWorldOnly(dt); return; }
  clockT+=dt;
  // 視点
  if(keys.KeyQ) P.yaw+=1.7*dt; if(keys.KeyE) P.yaw-=1.7*dt; if(keys.KeyT) P.pitch=Math.min(1.35,P.pitch+1.2*dt); if(keys.KeyG) P.pitch=Math.max(-1.2,P.pitch-1.2*dt);
  // 移動
  let mx=0,mz=0; if(keys.KeyW) mz-=1; if(keys.KeyS) mz+=1; if(keys.KeyA) mx-=1; if(keys.KeyD) mx+=1;
  if(mx||mz){ const l=Math.hypot(mx,mz); mx/=l; mz/=l; let sp=(keys.ShiftLeft||keys.ShiftRight?5.4:3.1); if(sim.state==='fight') sp*=.35; if(sim.state==='charging'||sim.state==='landing') sp*=.4;
    const c=Math.cos(P.yaw),s=Math.sin(P.yaw); tryMove((mx*c+mz*s)*sp*dt,(-mx*s+mz*c)*sp*dt); }
  const tgtY=world.standHeight(P.x,P.z)+1.55; P.y+=(tgtY-P.y)*Math.min(1,dt*10);
  // 竿の向き(視点とは独立)
  if(keys.KeyJ) { aim.yaw+=1.3*dt; aimT=clockT; } if(keys.KeyL) { aim.yaw-=1.3*dt; aimT=clockT; }
  if(keys.KeyI) { aim.pitch=Math.min(1.35,aim.pitch+1.0*dt); aimT=clockT; } if(keys.KeyK) { aim.pitch=Math.max(.05,aim.pitch-1.0*dt); aimT=clockT; }
  if((sim.state==='fight'||sim.state==='landing')&&fishObj&&clockT-aimT>.6){ const dx=fishState.x-P.x, dz=fishState.z-P.z; if(Math.hypot(dx,dz)>1){ aim.yaw+=wrapA(Math.atan2(-dx,-dz)-aim.yaw)*Math.min(1,dt*2.5); } }
  camera.position.set(P.x,P.y,P.z); camera.rotation.set(P.pitch,P.yaw,0);
  camera.updateMatrixWorld(true); placeRod();
  const tipW=V3(); rod.tip.getWorldPosition(tipW);
  // シム
  const inp={px:P.x,pz:P.z,tipY:tipW.y,yaw:aim.yaw,pitch:aim.pitch-.33,up:!!keys.ArrowUp,down:!!keys.ArrowDown,presses,spaceDown:edge.space,spaceUp:edge.spaceUp,upDown:edge.up,dragDelta,tanaDelta,retrieve:edge.r};
  presses=0; dragDelta=0; tanaDelta=0; edge={space:false,spaceUp:false,up:false,r:false};
  sim.tick(dt,inp); handleEvents();
  if(mode!=='game') return;
  updateVisuals(dt,tipW);
  updateHUD(dt);
  world.update(clockT,camera.position);
  renderGame();
}
function renderWorldOnly(dt){ if(!world||!scene) return; camera.position.set(P.x,P.y,P.z); camera.rotation.set(P.pitch,P.yaw,0); placeRod(); world.update(clockT+=dt*.2,camera.position); }
function updateVisuals(dt,tipW){
  // ロッド
  let target=.45; const st=sim.state;
  if(st==='charging') target=1.1; else if(rod.kick>0){ target=-.12; rod.kick-=dt; } else if(rod.swing>0){ target=.95; rod.swing-=dt; } else if(st==='fight') target=.5+.45*sim.lift; else if(st==='water') target=cfg.rig==='float'||RIGS[cfg.rig].kind==='bait'?.4:.25;
  rod.pitch+=(target-rod.pitch)*(1-Math.exp(-dt*(rod.kick>0?26:9)));
  rod.tap=Math.max(0,rod.tap-dt*5); rod.hitK=Math.max(0,rod.hitK-dt*2.2);
  let bend=(st==='fight'?sim.tensionPct*.0085:.05)+rod.tap*.1*Math.sin(clockT*60)+rod.hitK*.3;
  if(st==='flying'||rod.kick>0) bend=-.1; rod.bend+=(bend-rod.bend)*Math.min(1,dt*18);
  rod.segs.forEach((s,i)=>{ s.rotation.x=-rod.bend*(.55+.2*i)/3; });
  rod.crank.rotation.x+=sim.reelRate*sim.reel.perPress*dt*14;
  // 仕掛け位置
  const rg=sim.rig; let end=V3(), onSurface=false;
  if(st==='ready'||st==='charging'){ end.copy(tipW).add(V3().set(0,-.5,0)); rigMesh.position.copy(end); rigMesh.rotation.set(0,aim.yaw,0); rigMesh.userData.d=0; if(rigMesh.userData.setDepth) rigMesh.userData.setDepth(.25); }
  else if(rg){
    const wy=world.waveH(rg.x,rg.z,clockT); let y;
    if(st==='flying'){ y=rg.y; } else if(rg.onLand){ y=world.ground(rg.x,rg.z)+.05; } else { onSurface=true; y=wy; }
    // 沈下・タナ
    const rid=cfg.rig, hanging=['float','sabiki','live','nage','bottom'].includes(rid), dep=Math.max(.3,world.depth(rg.x,rg.z)); let dT=0;
    if(!rg.onLand&&st!=='flying'){ dT=Math.min(dep*.95,rg.d||0); }
    rigMesh.userData.d=(rigMesh.userData.d||0)+(dT-(rigMesh.userData.d||0))*Math.min(1,dt*6);
    if(rigMesh.userData.setDepth) rigMesh.userData.setDepth(hanging?rigMesh.userData.d:0);
    let off=(!hanging&&rid!=='popper'&&!rg.onLand&&st!=='flying')?-rigMesh.userData.d:0;
    if(rg.onLand) { off=0; }
    let bob=0; if(cfg.rig==='float'){ bob=-rod.tap*.06; if(sim.bite&&sim.bite.stage==='hit') bob=-.28; }
    end.set(rg.x,y+off+bob*1,rg.z); rigMesh.position.set(rg.x,y+(cfg.rig==='float'?bob:off),rg.z);
    if(sim.bite&&sim.bite.stage==='hit'&&cfg.rig!=='float') rigMesh.position.y+=Math.sin(clockT*40)*.04;
  }
  rigMesh.visible=st!=='fight'&&st!=='landing'&&st!=='done';
  // ライン
  if(st==='fight'||st==='landing'){ if(fishObj){ end.copy(fishObj.position); } }
  const LS=stepLine(dt,tipW,end,st); const a=lineAttr.array; const N=lineAttr.count;
  for(let i=0;i<N;i++){ const j=Math.min(LN-1,Math.round(i*(LN-1)/(N-1))); a[i*3]=LS.x[j]; a[i*3+1]=LS.y[j]; a[i*3+2]=LS.z[j]; }
  lineObj.material.opacity=.55+.4*clamp((sim.tensionPct||0)/60,0,1);
  lineAttr.needsUpdate=true; lineObj.visible=st!=='done';
  // 着水予測マーカー
  if(st==='charging'){ const lp=sim.predictLanding(sim.power,aim.pitch-.33,aim.yaw,P.x,P.z,tipW.y); const d=lp.d, mx=lp.x, mz=lp.z; const dep=world.depth(mx,mz); marker.visible=true; marker.position.set(mx,world.waveH(mx,mz,clockT)+.08,mz); const sc=.7+d*.03; marker.scale.set(sc,sc,sc); marker.material.color.setHex(dep>.15?0xffffff:0xff8e78);
    $('g-cast-d').textContent=Math.round(d)+' m'; $('g-cast-i').style.width=(sim.power*100)+'%'; }
  else marker.visible=false;
  // 波紋
  for(const r of ripples){ if(r.life>0){ r.life-=dt; const u=1-r.life/r.max; const sc=.3+u*r.size*1.6; r.m.scale.set(sc,sc,sc); r.m.material.opacity=Math.max(0,(1-u))*.6; r.m.position.y=world.waveH(r.x,r.z,clockT)+.05; if(r.life<=0) r.m.visible=false; } }
  // 魚
  updateFish(dt);
  // 水の近くの泡
  Snd.setDrag(st==='fight'?Math.min(1,sim.slipV*.6):0);
}
function updateHUD(dt){
  const st=sim.state; show('g-cast',st==='charging'); show('g-fight',st==='fight'||st==='landing');
  const pr=$('h-prompt'); let t='';
  if(st==='ready') t=isTouch?'「投げる」を長押し→離してキャスト(上を向くほど遠投)':'<kbd>Space</kbd> 長押し→離してキャスト(上を向くほど遠投)';
  else if(st==='charging') t='いい強さで離す!';
  else if(st==='flying') t=cfg.reel==='bait'?(isTouch?'「↓抑え」を長押しでサミング(着水直前まで)':'<kbd>↓</kbd> 長押しでサミング(着水直前まで)'):'';
  else if(st==='backlash') t=(isTouch?'「投げる」':'<kbd>Space</kbd> ')+'を連打してラインを解く ('+sim.fix+'/8)';
  else if(st==='water'){ const b=sim.bite; if(b&&b.stage==='hit') t=isTouch?'「アワセ」!!':'<kbd>↑</kbd> アワセ!!'; else if(RIGS[cfg.rig].kind==='lure') t=isTouch?'「巻く」を連打 ／ 「投げる」でシャクリ ／ 「回収」':'<kbd>←</kbd><kbd>→</kbd> 交互に押して巻く ／ <kbd>Space</kbd> でシャクリ ／ <kbd>R</kbd> 回収'; else t=isTouch?'アタリを待つ… ／ 「巻く」で少し寄せる ／ 「回収」':'アタリを待つ… ／ <kbd>←</kbd><kbd>→</kbd> で少し寄せる ／ <kbd>R</kbd> 回収'; }
  else if(st==='fight') t=isTouch?'「巻く」連打　「アワセ」竿を立てる　「↓抑え」寝かせる　ドラグ±':'<kbd>←</kbd><kbd>→</kbd> 巻く　<kbd>↑</kbd> 竿を立てる　<kbd>↓</kbd> 寝かせる';
  else if(st==='landing') t=sim.landing.method==='net'?'タモ入れ中…':'取り込み中…';
  pr.innerHTML=t; pr.classList.toggle('hidden',!t);
  if(isTouch){ const tc=$('t-cast'); let lb='投げる',sm='押す→離す',dim=false;
    if(st==='backlash'){ lb='ほどく'; sm='連打!'; } else if(st==='water'){ lb='しゃくる'; sm='タップ'; } else if(st==='fight'||st==='landing'){ lb='—'; sm=''; dim=true; }
    const key=lb+'|'+sm; if(tc.dataset.k!==key){ tc.dataset.k=key; tc.innerHTML=lb+(sm?'<small>'+sm+'</small>':''); tc.style.opacity=dim?.35:''; } }
  $('h-hint').textContent=(st==='fight'||st==='water')?sim.hint:'';
  const bt=$('g-bite'); const bb=sim.bite; if(st==='water'&&bb&&bb.stage==='hit'){ bt.classList.remove('hidden'); $('g-bite-i').style.width=Math.max(0,(1-bb.t/bb.win))*100+'%'; } else bt.classList.add('hidden');
  if(st==='fight'||st==='landing'){ const f=sim.fish; const tp=Math.min(100,sim.tensionPct);
    $('g-tension').firstElementChild.style.width=tp+'%'; $('f-t').textContent=Math.round(tp)+'%'; $('g-stam').firstElementChild.style.width=(f.stam*100)+'%'; $('f-s').textContent=Math.round(f.stam*100)+'%'; $('f-d').textContent=f.dist.toFixed(1)+' m';
    $('f-drag').style.left=(sim.dragPct*sim.lineEff/(sim.lineEff)*100)+'%'; $('f-dr').textContent=Math.round(sim.dragPct*100)+'%';
    $('f-name').textContent=f.dist<10?(f.sp.n+'?'):'ヒット!'; if(f.dist<10) $('f-name').textContent=fishName(f.sp,f.L,sim.spot.z)+'  '+Math.round(f.L)+'cm'; }
  hudT-=dt; if(hudT<=0){ hudT=.5; const T=waterTemp(sim.pref,sim.spot,cfg.month); $('h-sub').innerHTML=`${cfg.month}月 ${TODS[cfg.tod].n} ／ 水温 ${T}℃<br>${sim.tide.label} ／ 風 ${sim.wind.spd.toFixed(1)}m/s ／ ${REELS[cfg.reel].n.replace('リール','')}・${RIGS[cfg.rig].n}<br>${cfg.reel&&RIGS[cfg.rig].kind==='lure'?LURE_COLORS[cfg.color].n.split('(')[0]+' ':(BAITS[cfg.bait]||{n:''}).n+' '}針${HOOKS[cfg.hook].n.split(' ')[1]} ハリス${LEADERS[cfg.leader].n.split(' ')[0]}${TANA_RIGS.includes(cfg.rig)?'<br>タナ '+sim.tana.toFixed(1)+'m ／ 水深 '+Math.max(0,world.depth(sim.rig?sim.rig.x:P.x,sim.rig?sim.rig.z:P.z)).toFixed(1)+'m'+(sim.sinking?'(沈下中…)':''):''}`; }
}
function renderGame(){ renderer.render(scene,camera); }

/* ---------- メインループ ---------- */
function loop(ts){
  requestAnimationFrame(loop);
  const dt=Math.min(.05,(ts-lastTs)/1000||.016); lastTs=ts;
  try{
  if(mode==='game'){ updateGame(dt); if(!started||paused){ renderGame(); } }
  else if(mode==='title'||mode==='catch'||mode==='zukan'){ updatePhoto(dt); renderer.render(photoScene,photoCam); }
  }catch(err){ if(!loop.warned){ loop.warned=1; console.warn('frame',err); } }
}

/* ---------- 起動 ---------- */
function boot(){
  if(typeof THREE==='undefined'){ $('loading').innerHTML='3Dライブラリを読み込めませんでした。ネットワークを確認して再読み込みしてください。'; return; }
  try{ initThree(); }catch(err){ $('loading').textContent='WebGLを初期化できませんでした: '+err.message; return; }
  $('st-spot').textContent=PREFS.reduce((a,p)=>a+p.spots.length,0); $('st-sp').textContent=SPECIES.length;
  $('btn-play').onclick=()=>{ Snd.init(); toSetup(); };
  try{ const L=window.CHANGELOG||[], c=L[0]; if(c){ $('news-v').textContent=c.v; $('news-t').textContent=c.title; $('news-l').innerHTML=(c.hl||c.items.slice(0,3)).map(s=>'<li>'+s+'</li>').join('');
    $('news-more').onclick=()=>{ $('chlog-body').innerHTML=L.map(e=>'<div class="ce"><h3><small>'+e.v+'</small>'+e.title+'</h3><ul>'+e.items.map(s=>'<li>'+s+'</li>').join('')+'</ul></div>').join(''); $('chlog').classList.remove('hidden'); };
    $('chlog-close').onclick=()=>$('chlog').classList.add('hidden'); } else $('news').classList.add('hidden'); }catch(e){}
  $('btn-zukan').onclick=()=>toZukan(); $('z-close').onclick=()=>toTitle();
  $('btn-back-title').onclick=()=>toTitle(); $('btn-start').onclick=()=>{ if(curSpot()) startGame(); };
  $('c-share').onclick=doShare; $('c-x').onclick=doShareX; $('c-save').onclick=doSaveImage; $('z-export').onclick=exportSave; $('z-import').onchange=e=>{ const f=e.target.files[0]; if(f) importSave(f); e.target.value=''; };
  $('c-next').onclick=closeCatch; $('c-change').onclick=()=>{ closeCatch(); toSetup(); };
  $('p-resume').onclick=()=>{ togglePause(); tryLock(); }; $('p-change').onclick=()=>{ savePos(); paused=false; started=false; show('pause',false); toSetup(); };
  $('p-sound').onclick=()=>{ Snd.setOn(!Snd.on); $('p-sound').textContent='音: '+(Snd.on?'オン':'オフ'); };
  // 初期選択
  cfg.prefIdx=PREFS.findIndex(p=>p.n==='神奈川'); cfg.spotIdx=0;
  $('loading').classList.add('hidden'); toTitle(); requestAnimationFrame(loop);
}
window.__game={cfg,start:()=>startGame(),get sim(){return sim;},get world(){return world;},P,keys};
boot();
})();
