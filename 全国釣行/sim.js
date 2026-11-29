'use strict';
/* ====== 釣りシミュレーション(描画に依存しない) ====== */
if(typeof module!=='undefined') Object.assign(globalThis,require('./data.js'));
(function(root){

class FishingSim{
  constructor(cfg,env){
    this.cfg=cfg; this.env=env; this.pref=cfg.pref; this.spot=cfg.spot;
    this.reel=REELS[cfg.reel]; this.rigDef=RIGS[cfg.rig]; this.line=LINES[cfg.line]; this.wt=cfg.wt;
    this.bait=cfg.bait||DEFAULT_BAIT[cfg.rig]; this.color=cfg.color||'natural'; this.hookIdx=cfg.hook===undefined?1:cfg.hook; this.leader=cfg.leader===undefined?(RIGS[cfg.rig].kind==='lure'?(cfg.rig==='popper'?3:2):1):cfg.leader;
    this.tana=TANA_DEFAULT[cfg.rig]||0; this.tanaEff=this.tana; this.sinking=false;
    this.dragPct=0.3; this.clock=0; this.events=[]; this.stats={caught:0,lost:0};
    this.tide=tideInfo(0); this.reset();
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
    const p=this.power;
    const dist=this.predict(p,inp.pitch);
    const sig=this.reel.acc*(p>0.92?2:1)*Math.PI/180*0.5;
    let rn=0; for(let i=0;i<4;i++)rn+=Math.random(); rn=(rn-2)/0.58;
    const dir=inp.yaw+rn*sig;
    this.cast={x0:inp.px,z0:inp.pz,y0:inp.tipY,dir,dist,T:0.7+dist*0.017,t:0,p,thumbT:0,early:0,pen:0,penS:1,dx:-Math.sin(dir),dz:-Math.cos(dir),backlash:false,checked:false};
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
    const x=c.x0+c.dx*c.dist*u, z=c.z0+c.dz*c.dist*u;
    const H=2.2+c.dist*0.16;
    const y=c.y0*(1-s)+H*4*s*(1-s)*0.5+0.0*s;
    this.rig={x,z,y,age:0,onLand:false};
    if(s>=1){
      const dep=this.env.depth(x,z);
      this.rig.y=0; this.rig.age=0;
      if(dep<0.15){ this.rig.onLand=true; this.emit('land',{x,z}); this.emit('msg',{m:'陸に落ちた! 巻き取ってやり直し',lv:'warn'}); }
      else { this.emit('splash',{x,z,big:c.p}); }
      this.rig.depth=dep;
      { const rg=this.cfg.rig; const tgt=TANA_RIGS.includes(rg)?Math.min(this.tana,Math.max(0.2,dep-0.3)):(rg==='popper'?0:(rg==='minnow'?0.3:dep*0.9)); this.rig.sinkT=tgt/SINK_RATE[rg]; }
      if(c.backlash){ this.state='backlash'; this.fix=0; this.emit('backlash'); this.emit('msg',{m:'バックラッシュ! Spaceを連打して解く',lv:'bad'}); }
      else this.state='water';
      this.waterT=0; this.cast=null;
    }
  }

  /* ---- 水中・アタリ ---- */
  tickWater(dt,inp){
    const rp=this.rig; if(!rp) return;
    const px=inp.px,pz=inp.pz;
    let dx=px-rp.x,dz=pz-rp.z; let dist=Math.hypot(dx,dz);
    const reelV=this.reelRate*this.reel.perPress;
    this.retSpeed+=(reelV-this.retSpeed)*(1-Math.exp(-dt*4));
    if(reelV>0.02&&dist>0.01){ const mv=Math.min(reelV*dt,dist); rp.x+=dx/dist*mv; rp.z+=dz/dist*mv; dist-=mv; }
    rp.dist=dist;
    if(inp.spaceDown){ this.twitchAt=this.clock; this.emit('twitch'); }
    if(dist<2.2&&reelV>0.02){ this.emit('retrieved'); this.toReady(); return; }
    if(inp.retrieve){ this.cancel(); return; }
    if(rp.onLand) return;
    rp.age+=dt; this.waterT+=dt;
    const dep=Math.max(0.1,this.env.depth(rp.x,rp.z)); this.tanaEff=Math.min(this.tana,Math.max(0.3,dep-0.3));
    this.sinking=rp.age<(rp.sinkT||0);
    if(this.bite){ this.tickBite(dt,inp,dist); return; }
    if(inp.upDown) this.emit('swing');
    if(this.cooldown>0||rp.age<1.2||this.sinking) return;
    const ws=calcWeights({pref:this.pref,spot:this.spot,month:this.cfg.month,tod:this.cfg.tod,rig:this.cfg.rig,line:this.cfg.line,dist,speed:this.retSpeed,twitchAge:this.clock-this.twitchAt,tide:this.tide.act,bait:this.bait,color:this.color,hook:this.hookIdx,leader:this.leader,layer:rigLayer(this.cfg.rig,this.tanaEff,dep,this.retSpeed)});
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
