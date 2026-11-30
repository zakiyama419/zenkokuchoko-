'use strict';
/* ====== 釣りシミュレーション(描画に依存しない) ====== */
if(typeof module!=='undefined') Object.assign(globalThis,require('./data.js'));
(function(root){

const G0=9.8;
function layerOfD(rig,d,dep){ if(rig==='nage'||rig==='bottom') return 'b'; if(rig==='popper') return 's'; const f=dep>0?d/dep:.5; return f<.3?'s':f<.72?'m':'b'; }
function hashU(str){ let x=2166136261; for(let i=0;i<str.length;i++){ x^=str.charCodeAt(i); x=Math.imul(x,16777619); } return (x>>>0)/4294967296; }

class FishingSim{
  constructor(cfg,env){
    this.cfg=cfg; this.env=env; this.pref=cfg.pref; this.spot=cfg.spot;
    this.reel=REELS[cfg.reel]; this.rigDef=RIGS[cfg.rig]; this.line=LINES[cfg.line]; this.wt=cfg.wt;
    this.bait=cfg.bait||DEFAULT_BAIT[cfg.rig]; this.color=cfg.color||'natural'; this.hookIdx=cfg.hook===undefined?1:cfg.hook; this.leader=cfg.leader===undefined?(RIGS[cfg.rig].kind==='lure'?(cfg.rig==='popper'?3:2):1):cfg.leader;
    this.tana=TANA_DEFAULT[cfg.rig]||0; this.tanaEff=this.tana; this.sinking=false;
    this.dragPct=0.3; this.clock=0; this.events=[]; this.stats={caught:0,lost:0};
    this.tide=tideInfo(0);
    // 風: 釣り場・月・時間帯ごとに決まる(川や港は弱く、堤防・磯・浜は強い)
    const hs=hashU(this.spot.n+':'+cfg.month+':'+cfg.tod), baseW={j:4,h:2.5,b:4.5,i:5,e:2.5,r:.8}[this.spot.t]||3;
    const spd=cfg.wind!==undefined?cfg.wind:baseW*(0.25+1.5*hs), wd=hashU(this.spot.n+'#w')*Math.PI*2;
    this.wind={spd,x:Math.cos(wd)*spd,z:Math.sin(wd)*spd};
    this.curSign=hashU(this.spot.n+'#c')<.5?1:-1;
    // 空気抵抗係数(軽いルアーほど風や空気抵抗の影響を受ける)
    this.dragK=.0042*Math.pow(20/Math.max(4,this.wt),.5)*(this.rigDef.kind==='lure'?1:1.25);
    this.reset();
  }
  /* 流れ(川・河口の流れ+海の潮流)[m/s] */
  current(){ const f=(this.env&&this.env.flow)||[0,0]; let x=f[0]*.55, z=f[1]*.55;
    if(this.spot.w!=='f'){ const c=.22*this.tide.flow*this.tide.act*(this.tide.rising?1:-1)*this.curSign; x+=c; }
    return {x,z}; }
  /* 空気抵抗・風を含む弾道を積分。着水点までの経路を返す */
  flightPath(x0,z0,y0,dirx,dirz,el,v0,wind){
    const dt=.02, k=this.dragK, w=wind?this.wind:{x:0,z:0}; const ce=Math.cos(el), se=Math.sin(el);
    let x=x0,y=y0,z=z0, vx=v0*ce*dirx, vy=v0*se, vz=v0*ce*dirz; const path=[[x,y,z]]; let t=0;
    while(t<12){ const rx=vx-w.x, rz=vz-w.z, rv=Math.hypot(rx,vy,rz); const ax=-k*rv*rx, ay=-G0-k*rv*vy, az=-k*rv*rz;
      vx+=ax*dt; vy+=ay*dt; vz+=az*dt; const nx=x+vx*dt, ny=y+vy*dt, nz=z+vz*dt; t+=dt;
      if(ny<=0){ const u=y/(y-ny||1e-9); path.push([x+(nx-x)*u,0,z+(nz-z)*u]); break; }
      x=nx;y=ny;z=nz; path.push([x,y,z]); }
    return {path,T:t};
  }
  /* 目標飛距離(無風)に合う初速を求める */
  solveV0(target,el,y0){
    let lo=4,hi=95; for(let i=0;i<22;i++){ const mid=(lo+hi)/2; const r=this.flightPath(0,0,y0,1,0,el,mid,false).path; const e=r[r.length-1]; if(e[0]<target) lo=mid; else hi=mid; }
    return (lo+hi)/2;
  }
  /* 着水予測(風込み・ブレなし) */
  predictLanding(p,pitch,yaw,px,pz,tipY){
    const el=clamp(pitch,-.09,1.3), dist=this.predict(p,pitch), y0=Math.max(.6,tipY||2.5), dx=-Math.sin(yaw), dz=-Math.cos(yaw);
    const v0=this.solveV0(dist,el,y0), r=this.flightPath(px,pz,y0,dx,dz,el,v0,true).path, e=r[r.length-1];
    return {x:e[0],z:e[2],d:Math.hypot(e[0]-px,e[2]-pz)};
  }
  emit(t,o){ this.events.push(Object.assign({t},o||{})); }
  reset(){
    this.state='ready'; this.power=0; this.pdir=1; this.rig=null; this.cast=null; this.bite=null; this.fish=null;
    this.reelRate=0; this.retSpeed=0; this.twitchAt=-99; this.cooldown=0; this.lift=0; this.tk=0; this.tensionPct=0;
    this.damage=0; this.slackT=0; this.fix=0; this.hint=''; this.slipV=0; this.waterT=0; this.lastTotal=1; this.landing=null; this.record=null;
  }
  toReady(){ const keep=this.dragPct; const st=this.stats; this.reset(); this.dragPct=keep; this.stats=st; }
  get lineEff(){ return Math.min(this.line.kg,LEADERS[this.leader].kg)*(1-this.damage*0.7); }

  tick(dt,inp){
    dt=Math.min(dt,0.05);
    this._px=inp.px; this._pz=inp.pz;
    this.clock+=dt; this.tide=tideInfo(this.clock);
    if(inp.tanaDelta&&TANA_RIGS.includes(this.cfg.rig)){ this.tana=clamp(this.tana+inp.tanaDelta,0.3,15); this.tanaEff=this.tana; this.emit('tana'); }
    if(inp.dragDelta) this.dragPct=clamp(this.dragPct+inp.dragDelta,0.1,this.reel.dragMax);
    const inst=(inp.presses||0)/dt;
    this.reelRate+=(inst-this.reelRate)*(1-Math.exp(-dt*5));
    this.lift+=((inp.up?1:0)-this.lift)*(1-Math.exp(-dt*10));
    if(this.cooldown>0) this.cooldown-=dt;
    switch(this.state){
      case 'ready': if(inp.spaceDown){ this.state='charging'; this.power=0; this.pdir=1; this.emit('charge'); } break;
      case 'charging':
        this.power+=this.pdir*dt/0.85;
        if(this.power>=1){this.power=1;this.pdir=-1;} else if(this.power<=0){this.power=0;this.pdir=1;}
        if(inp.spaceUp) this.doCast(inp);
        break;
      case 'flying': this.tickFlight(dt,inp); break;
      case 'backlash':
        if(inp.spaceDown||inp.upDown||(inp.presses>0)){ this.fix++; this.emit('fix'); }
        if(this.fix>=8){ this.emit('unbacklash'); this.toReady(); }
        break;
      case 'water': this.tickWater(dt,inp); break;
      case 'fight': this.tickFight(dt,inp); break;
      case 'landing': this.tickLanding(dt); break;
    }
  }
  cancel(){ if(this.state==='water'||this.state==='backlash'||this.state==='flying'){ this.emit('retrieved'); this.toReady(); } }
  finish(){ this.toReady(); }

  /* ---- キャスト ---- */
  predict(p,pitch){
    const pitchDeg=clamp(pitch*180/Math.PI,-5,75);
    const pf=0.45+0.55*clamp(1-Math.abs(pitchDeg-35)/45,0,1);
    return (8+72*Math.pow(p,1.15))*castFactor(this.cfg.reel,this.wt)*this.line.cast*pf;
  }
  doCast(inp){
    const p=this.power; this.tipH=Math.max(.6,inp.tipY||2.5);
    const dist=this.predict(p,inp.pitch);
    const sig=this.reel.acc*(p>0.92?2:1)*Math.PI/180*0.5;
    let rn=0; for(let i=0;i<4;i++)rn+=Math.random(); rn=(rn-2)/0.58;
    const dir=inp.yaw+rn*sig, dx=-Math.sin(dir), dz=-Math.cos(dir);
    const el=clamp(inp.pitch,-.09,1.3), v0=this.solveV0(dist,el,this.tipH);
    const fp=this.flightPath(inp.px,inp.pz,this.tipH,dx,dz,el,v0,true);
    this.cast={x0:inp.px,z0:inp.pz,y0:this.tipH,dir,dist,path:fp.path,T:Math.max(.6,fp.T),t:0,p,thumbT:0,early:0,pen:0,penS:1,dx,dz,backlash:false,checked:false};
    this.state='flying'; this.emit('cast',{power:p,dist});
    this.hint='';
  }
  tickFlight(dt,inp){
    const c=this.cast; c.t+=dt; const s=Math.min(1,c.t/c.T);
    if(this.cfg.reel==='bait'){
      if(inp.down){ if(s<0.45) c.early+=dt; else if(s>=0.55&&s<=0.97) c.thumbT+=dt; }
      if(!c.checked&&s>=0.5){ c.checked=true; if(c.early>0.25){ c.pen=0.45; c.penS=0.5; this.emit('msg',{m:'ブレーキが早い!',lv:'warn'}); } }
      if(!c.backlashChecked&&s>=0.9){ c.backlashChecked=true;
        if(needThumb('bait',this.wt,c.p)&&c.thumbT<0.22){ c.backlash=true; c.pen=0.6; c.penS=0.9; } }
    }
    const u=c.pen>0&&s>c.penS ? c.penS+(s-c.penS)*(1-c.pen) : s;
    const P=c.path, fi=u*(P.length-1), i0=Math.min(P.length-1,Math.floor(fi)), i1=Math.min(P.length-1,i0+1), f=fi-i0;
    const x=P[i0][0]+(P[i1][0]-P[i0][0])*f, y=P[i0][1]+(P[i1][1]-P[i0][1])*f, z=P[i0][2]+(P[i1][2]-P[i0][2])*f;
    this.rig={x,z,y,age:0,onLand:false};
    if(s>=1){
      const dep=this.env.depth(x,z);
      this.rig.y=0; this.rig.age=0;
      if(dep<0.15){ this.rig.onLand=true; this.emit('land',{x,z}); this.emit('msg',{m:'陸に落ちた! 巻き取ってやり直し',lv:'warn'}); }
      else { this.emit('splash',{x,z,big:c.p}); }
      this.rig.depth=dep; this.rig.d=0; this.rig.dep=dep; this.rig.onBottom=false;
      this.rig.lineOut=Math.hypot(Math.hypot(x-inp.px,z-inp.pz),this.tipH)*1.025; // 繰り出した糸の長さ
      if(c.backlash){ this.state='backlash'; this.fix=0; this.emit('backlash'); this.emit('msg',{m:'バックラッシュ! Spaceを連打して解く',lv:'bad'}); }
      else this.state='water';
      this.waterT=0; this.cast=null;
    }
  }

  /* ---- 水中・アタリ ---- */
  tickWater(dt,inp){
    const rp=this.rig; if(!rp) return;
    const px=inp.px,pz=inp.pz, rig=this.cfg.rig, tipH=Math.max(.6,inp.tipY||this.tipH||2.5); this.tipH=tipH;
    const reelV=this.reelRate*this.reel.perPress;
    this.retSpeed+=(reelV-this.retSpeed)*(1-Math.exp(-dt*4));
    if(inp.spaceDown){ this.twitchAt=this.clock; this.emit('twitch'); }
    if(inp.retrieve){ this.cancel(); return; }
    if(rp.onLand){ // 陸に落ちた: 巻き取って回収
      let dx=px-rp.x,dz=pz-rp.z; const dd=Math.hypot(dx,dz); if(reelV>0.02&&dd>0.01){ const mv=Math.min(reelV*dt,dd); rp.x+=dx/dd*mv; rp.z+=dz/dd*mv; }
      rp.dist=Math.hypot(px-rp.x,pz-rp.z); if(rp.dist<2.2&&reelV>0.02){ this.emit('retrieved'); this.toReady(); } return; }
    rp.age+=dt; this.waterT+=dt;
    const wt=this.wt, refWt=(RIGS[rig].wt[1]||wt), sinkV=SINK_RATE[rig]*Math.sqrt(Math.max(.3,wt/refWt));
    let dep=Math.max(.15,this.env.depth(rp.x,rp.z)); rp.dep=dep;
    // --- 巻き取り: 糸を回収し、たるみ・水深に応じて引き寄せる ---
    if(reelV>0.02) rp.lineOut=Math.max(1,rp.lineOut-reelV*dt);
    // --- 潮流・風によるドリフト ---
    const cur=this.current(), cs=Math.hypot(cur.x,cur.z);
    let hold;
    if(rig==='nage'||rig==='bottom') hold=rp.onBottom?clamp(wt/(15+90*cs),0,.95):.3;
    else if(rig==='float') hold=0; else if(rig==='sabiki') hold=.2; else if(rig==='live') hold=.1; else hold=rp.onBottom?.6:.35;
    const dk=(1-hold)*(rig==='float'?.85:.55);
    let ddx=cur.x*dk*dt, ddz=cur.z*dk*dt;
    if(rp.d<.6&&rig!=='bottom'&&rig!=='nage'){ ddx+=this.wind.x*.02*dt; ddz+=this.wind.z*.02*dt; } // 水面付近は風にも流される
    rp.x+=ddx; rp.z+=ddz;
    // --- 糸の長さによる拘束(振り子): 沈むほど/巻くほど手前に引かれる ---
    let dx=px-rp.x, dz=pz-rp.z, dist=Math.hypot(dx,dz);
    const eff=rp.lineOut*.985, hh=tipH+rp.d;
    if(eff<hh){ rp.d=Math.max(0,eff-tipH); }
    const maxH=Math.sqrt(Math.max(0,eff*eff-(tipH+rp.d)*(tipH+rp.d)));
    if(dist>maxH&&dist>0.01){
      const pull=dist-maxH;
      if((rig==='float'||rig==='live')&&!(reelV>0.02)) rp.lineOut+=pull*.9; // ウキ釣りは糸を送り出して流す
      else { rp.x+=dx/dist*pull; rp.z+=dz/dist*pull; dist=maxH; }
    }
    dx=px-rp.x; dz=pz-rp.z; dist=Math.hypot(dx,dz);
    rp.dist=dist;
    if(dist<2.2&&reelV>0.02){ this.emit('retrieved'); this.toReady(); return; }
    dep=Math.max(.15,this.env.depth(rp.x,rp.z)); rp.dep=dep;
    // --- 上下方向(沈下・タナ・底) ---
    this.tanaEff=Math.min(this.tana,Math.max(0.3,dep-0.3));
    if(TANA_RIGS.includes(rig)){
      const tg=this.tanaEff; if(rp.d<tg) rp.d=Math.min(tg,rp.d+sinkV*dt); else rp.d=Math.max(tg,rp.d-1.2*dt);
      this.sinking=rp.d<tg-.05; rp.onBottom=false;
    } else if(rig==='nage'||rig==='bottom'){
      const tg=dep*.92; if(rp.d<tg) rp.d=Math.min(tg,rp.d+sinkV*dt); else rp.d=tg;
      rp.onBottom=rp.d>=tg-.03; this.sinking=!rp.onBottom;
    } else {
      const speed=this.retSpeed, Dh=Math.max(.5,dist), H=tipH+rp.d, sinA=H/Math.hypot(Dh,H);
      if(rig==='popper'){ rp.d=0; }
      else if(rig==='minnow'){ const tg=Math.min(.9*clamp(speed/1.3,0,1),dep-.2); rp.d+=(tg-rp.d)*(1-Math.exp(-dt*(tg>rp.d?1.4:.8))); }
      else { const v=sinkV-(reelV>0.02?speed*sinA:0); rp.d=clamp(rp.d+v*dt,0,dep-.1); }
      if(inp.spaceDown&&rig!=='popper'&&rig!=='minnow') rp.d=Math.max(0,rp.d-(rig==='jig'?1.1:.7)); // シャクリで持ち上げる
      rp.onBottom=rig!=='popper'&&rig!=='minnow'&&rp.d>=dep-.13; this.sinking=rp.age<1.2;
    }
    if(this.bite){ this.tickBite(dt,inp,dist); return; }
    if(inp.upDown) this.emit('swing');
    if(this.cooldown>0||rp.age<1.2||this.sinking) return;
    const ws=calcWeights({pref:this.pref,spot:this.spot,month:this.cfg.month,tod:this.cfg.tod,rig:this.cfg.rig,line:this.cfg.line,dist,speed:this.retSpeed,twitchAge:this.clock-this.twitchAt,tide:this.tide.act,bait:this.bait,color:this.color,hook:this.hookIdx,leader:this.leader,layer:layerOfD(this.cfg.rig,rp.d,dep)});
    let sum=0; for(const w of ws) sum+=w.h; this.lastTotal=sum;
    const rate=Math.min(0.5,0.06*Math.pow(sum,0.85));
    if(Math.random()<1-Math.exp(-rate*dt)) this.startBite(ws,sum,dist);
    this.hint=(this.waterT>25&&sum<0.35)?'魚の気配が薄い…場所・仕掛け・月を変えてみよう':'';
  }
  startBite(ws,sum,dist){
    let r=Math.random()*sum, pick=ws[0];
    for(const w of ws){ r-=w.h; if(r<=0){pick=w;break;} }
    const sp=pick.sp; const {L,W}=sampleSize(sp,this.cfg.rig);
    let qty=1; if(this.cfg.rig==='sabiki'&&sp.L[1]<30){ const q=Math.random(); qty=1+(q<0.35?1:0)+(q<0.12?1:0); }
    const isBait=this.rigDef.kind==='bait';
    this.bite={sp,L,W,qty,stage:isBait?'nibble':'hit',t:0,tapT:0.3,dur:1.0+Math.random()*1.8,win:isBait?1.2:(0.55+Math.random()*0.35)};
    if(this.cfg.rig==='float') this.bite.win=1.4;
    if(!isBait) this.emit('hit',{sp});
  }
  tickBite(dt,inp,dist){
    const b=this.bite; b.t+=dt;
    if(b.stage==='nibble'){
      b.tapT-=dt; if(b.tapT<=0){ this.emit('tap'); b.tapT=0.3+Math.random()*0.4; }
      if(inp.upDown){
        if(Math.random()<0.3) this.hookAttempt(b,0.55,dist);
        else { this.emit('spook'); this.emit('msg',{m:'早アワセ! 魚が逃げた',lv:'warn'}); this.bite=null; this.cooldown=2.5; }
        return;
      }
      if(b.t>=b.dur){ b.stage='hit'; b.t=0; this.emit('hit',{sp:b.sp}); }
      return;
    }
    // hit
    if(inp.upDown){ this.hookAttempt(b,1-0.45*(b.t/b.win),dist); return; }
    if(this.cfg.rig==='sabiki'&&this.clock-this.twitchAt<0.4&&b.t>0.15){ this.hookAttempt(b,0.7,dist); return; }
    if(b.t>=b.win){
      if(this.rigDef.kind==='lure'&&this.retSpeed>0.6&&Math.random()<0.5) this.hookAttempt(b,0.5,dist);
      else { this.emit('miss'); this.emit('msg',{m:'乗らなかった…',lv:'warn'}); this.bite=null; this.cooldown=3; }
    }
  }
  hookAttempt(b,q,dist){
    const hfit=hookFit(b.sp,this.hookIdx);
    const p=0.95*(0.7+0.3*q)*(1-b.sp.hk*0.25)*(0.55+0.45*hfit);
    this.bite=null;
    if(Math.random()<p) this.startFight(b,q,dist);
    else { this.emit('miss'); this.emit('msg',{m:'すっぽ抜け…',lv:'warn'}); this.cooldown=3; }
  }

  /* ---- ファイト ---- */
  landMethod(L,W){
    const t=this.spot.t, big=(W>1.6||L>45);
    if(t==='b') return 'surf';
    if(t==='r') return L>35?'net':'hand';
    return big?'net':'lift';
  }
  startFight(b,q,dist){
    const sp=b.sp, Wq=b.W*(b.qty>1?1+0.3*(b.qty-1):1);
    const rp=this.rig;
    const f={sp,L:b.L,W:b.W,qty:b.qty,q,dist:Math.max(dist,3),stam:1,phase:'rest',phaseT:0.7,phaseMul:0.4,lat:0,jumpT:0,diveT:0,
      pull0:sp.f.pw*0.85*Math.pow(Wq,0.55)+0.1,
      stMul:clamp(sp.f.st*(0.7+0.3*Math.pow(Math.max(b.W,0.05),0.4)),0.35,2.2),
      method:this.landMethod(b.L,b.W),hf:hookFit(sp,this.hookIdx)};
    f.ang=Math.atan2(rp.z-this._pz,rp.x-this._px); f.x=rp.x; f.z=rp.z;
    this.fish=f; this.state='fight'; this.tk=0; this.damage=0; this.slackT=0; this.fix=0;
    this.emit('hooked',{sp,L:b.L,W:b.W,qty:b.qty});
  }
  nextPhase(){
    const f=this.fish,sp=f.sp,k=sp.f.k;
    const netNear=(f.method==='net'&&f.dist<12&&f.stam>0.42)||(f.method!=='net'&&f.dist<3&&f.stam>0.7);
    const probRun=netNear?1:(k==='dead'?0.22:0.35+0.4*f.stam);
    let ph,dur,mul;
    if(Math.random()<probRun&&f.stam>0.08){
      ph='run'; dur=(1.2+Math.random()*1.8)*(0.5+f.stam*0.8); mul=(1.3+Math.random()*0.7)*(k==='run'?1.15:1);
      if(k==='jump'&&Math.random()<0.38){ ph='jump'; dur=0.9; mul=1.1; this.emit('msg',{m:'エラ洗い! ↓で竿を寝かせろ!',lv:'warn'}); this.emit('jump'); }
      else if(k==='dive'&&Math.random()<0.55){ ph='dive'; dur=1.7; mul=1.4; this.emit('msg',{m:'根に潜られる! ↑で竿を立てろ!',lv:'warn'}); }
      else if(k==='dead'){ mul*=0.78; }
    } else { ph='rest'; dur=1.0+Math.random()*1.8; mul=0.3+Math.random()*0.2; }
    f.phase=ph; f.phaseT=dur; f.phaseMul=mul; f.lat=(Math.random()-0.5)*2;
  }
  tickFight(dt,inp){
    const f=this.fish,sp=f.sp;
    this._px=inp.px; this._pz=inp.pz;
    const loosen=inp.down?1:0;
    const reelV=this.reelRate*this.reel.perPress*this.reel.power*0.9;
    f.phaseT-=dt; if(f.phaseT<=0) this.nextPhase();
    const pm=f.phaseMul;
    let load=f.pull0*pm*(0.35+0.65*f.stam)*(1+0.55*this.lift);
    load+=clamp(reelV/2.4,0,1.2)*(0.2*f.pull0*pm+0.08);
    if(sp.f.k==='head') load*=1+0.25*Math.sin(this.clock*14);
    if(loosen) load*=0.35;
    this.tk+=(load-this.tk)*(1-Math.exp(-dt*9));
    const dragKg=this.dragPct*this.lineEff;
    let raw=this.tk, shown=raw, slipV=0;
    if(raw>dragKg){ slipV=(raw-dragKg)*1.6; shown=dragKg+(raw-dragKg)*0.45; }
    this.slipV=slipV;
    const eff=this.lineEff;
    this.tensionPct=shown/eff*100;
    if(this.tensionPct>=100){ this.emit('break'); this.emit('msg',{m:(LEADERS[this.leader].kg<this.line.kg?'ハリス切れ! 大物にやられた…':'ラインブレイク! 大物にやられた…'),lv:'bad'}); this.stats.lost++; this.toReady(); return; }
    // 距離
    let reelEff=clamp(1-0.9*Math.max(0,(this.tensionPct/100-0.55)/0.45),0.12,1);
    const trig=f.method==='net'?7:f.method==='surf'?2:1.6, thr=f.method==='net'?0.42:f.method==='surf'?0.6:0.7;
    const resist=f.dist<trig+1.5&&f.stam>thr;
    if(resist) reelEff*=0.25;
    f.dist+=(slipV-reelV*reelEff)*dt;
    if(f.dist>=150){ this.emit('spool'); this.emit('msg',{m:'ラインを出し切られた…',lv:'bad'}); this.stats.lost++; this.toReady(); return; }
    // スタミナ
    const press=clamp(shown/(f.pull0*1.6+0.05),0,1.5);
    let drain=(0.012+0.05*press)*(1+0.9*this.lift)/f.stMul;
    f.stam=clamp(f.stam-drain*dt,0,1);
    // イベント: ジャンプ・潜り・スラック
    let bare=0;
    if(f.phase==='jump'&&this.lift>0.5) bare+=0.9*dt;
    if(f.phase==='dive'&&this.lift<0.4){ this.damage=Math.min(0.9,this.damage+0.28*dt); }
    const idle=this.reelRate<0.8&&f.phase==='rest';
    if(idle) this.slackT+=dt; else this.slackT=Math.max(0,this.slackT-dt*1.5);
    if(this.slackT>2.2){ bare+=0.35*dt; this.hint='糸が緩んでいる! 巻け!'; }
    bare+=(1-f.q)*0.02*dt+sp.hk*0.004*dt+(1-f.hf)*0.025*dt*(1+0.5*this.lift);
    if(f.L>HOOKS[this.hookIdx].ref*2.2) bare+=0.02*dt;
    if(Math.random()<bare){ this.emit('bare'); this.emit('msg',{m:'バラした…!',lv:'bad'}); this.stats.lost++; this.toReady(); return; }
    // 位置
    const vT=2.5*pm*(0.3+0.7*f.stam);
    const prev=f.ang; f.ang+=f.lat*vT*dt/Math.max(3,f.dist);
    let fx=inp.px+Math.cos(f.ang)*f.dist, fz=inp.pz+Math.sin(f.ang)*f.dist;
    if(this.env.depth(fx,fz)<0.25){ f.ang=prev; f.lat=-f.lat; fx=inp.px+Math.cos(f.ang)*f.dist; fz=inp.pz+Math.sin(f.ang)*f.dist; }
    f.x=fx; f.z=fz;
    this.rig={x:fx,z:fz,y:0,age:9,onLand:false};
    // 取り込み
    if(f.dist<=trig&&f.stam<=thr){ this.startLanding(); }
    // ヒント
    this.hint=f.phase==='run'?'走られてる! 巻くのを止めて耐える':f.phase==='jump'?'エラ洗い! ↓で竿を寝かせる':f.phase==='dive'?'潜られる! ↑で竿を立てる':(f.stam>thr?'今がチャンス! 巻け!':'もう少し!');
  }
  startLanding(){
    const f=this.fish; const dur=f.method==='net'?3.2:1.8;
    this.state='landing'; this.landing={t:0,dur,method:f.method};
    this.emit('landing',{method:f.method});
    if(f.method==='net') this.emit('msg',{m:'タモ入れ!',lv:'good'});
  }
  tickLanding(dt){
    const l=this.landing; l.t+=dt;
    if(l.t>=l.dur){
      const f=this.fish;
      const name=fishName(f.sp,f.L,this.spot.z);
      this.stats.caught++;
      this.record={sp:f.sp,name,L:f.L,W:f.W,qty:f.qty,method:l.method};
      this.state='done'; this.emit('caught',{rec:this.record});
    }
  }
}
root.FishingSim=FishingSim;
if(typeof module!=='undefined') module.exports=FishingSim;
})(typeof window!=='undefined'?window:globalThis);
