'use strict';
/* ====== 魚の3Dモデルを手続き的に生成 ====== */
(function(root){
const ARCH={
  fusi:{h:.22,wr:.55,pk:.38,hs:.7,ts:1.3,pd:.07,dz:1.08},
  torp:{h:.25,wr:.62,pk:.4,hs:.7,ts:1.5,pd:.05,dz:1.0},
  slim:{h:.14,wr:.7,pk:.42,hs:.7,ts:1.0,pd:.08,dz:1.05},
  deep:{h:.40,wr:.32,pk:.36,hs:.85,ts:1.5,pd:.09,dz:1.15},
  pike:{h:.085,wr:.85,pk:.55,hs:.6,ts:.9,pd:.05,dz:1},
  ribbon:{h:.05,wr:.55,pk:.12,hs:.5,ts:.35,pd:.0,dz:1},
  eel:{h:.028,wr:1,pk:.25,hs:.5,ts:.2,pd:.5,dz:1},
  flat:{h:.045,wr:8.8,pk:.45,hs:.45,ts:.8,pd:.35,dz:1},
  stock:{h:.28,wr:.7,pk:.3,hs:.55,ts:1.6,pd:.1,dz:1.1},
  goby:{h:.15,wr:1.0,pk:.28,hs:.5,ts:1.1,pd:.1,dz:1},
  round:{h:.5,wr:.3,pk:.45,hs:.7,ts:1.8,pd:.08,dz:1},
  shiira:{h:.3,wr:.35,pk:.25,hs:.4,ts:1.0,pd:.05,dz:1.0},
  cat:{h:.12,wr:1.6,pk:.18,hs:.45,ts:.9,pd:.15,dz:1},
  snake:{h:.1,wr:1.0,pk:.4,hs:.5,ts:.4,pd:.5,dz:1}
};
function archOf(sp){ const lk=sp.lk; const a=Object.assign({},ARCH[lk.b]||ARCH.fusi); for(const k of ['h','wr','pk','hs','ts','pd','dz']) if(lk[k]!==undefined) a[k]=lk[k]; if(lk.snout) a.hs*=lk.snout; a.flat=!!lk.flat; return a; }
function prof(t,A){
  if(t<=0) return 0;
  if(t<A.pk){ const u=t/A.pk; return Math.pow(Math.sin(u*Math.PI/2),A.hs); }
  const u=(t-A.pk)/(1-A.pk); return A.pd+(1-A.pd)*Math.pow(Math.cos(u*Math.PI/2),A.ts);
}
function hexMix(a,b,t){
  const pa=parseInt(a.slice(1),16), pb=parseInt(b.slice(1),16);
  const r=Math.round(((pa>>16)&255)*(1-t)+((pb>>16)&255)*t), g=Math.round(((pa>>8)&255)*(1-t)+((pb>>8)&255)*t), bl=Math.round((pa&255)*(1-t)+(pb&255)*t);
  return '#'+((1<<24)|(r<<16)|(g<<8)|bl).toString(16).slice(1);
}
function seeded(seed){ let s=seed>>>0||1; return ()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; }
function hashStr(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }

const texCache={};
function skinTexture(sp){
  if(texCache[sp.id]) return texCache[sp.id];
  const W=512,H=256; const c=document.createElement('canvas'); c.width=W; c.height=H; const g=c.getContext('2d');
  const lk=sp.lk, A=archOf(sp); const [d,m,b]=lk.col; const rnd=seeded(hashStr(sp.id));
  const grd=g.createLinearGradient(0,0,0,H);
  if(A.flat){ grd.addColorStop(0,d); grd.addColorStop(.42,m); grd.addColorStop(.5,b); grd.addColorStop(1,b); }
  else { grd.addColorStop(0,d); grd.addColorStop(.22,hexMix(d,m,.6)); grd.addColorStop(.42,m); grd.addColorStop(.58,hexMix(m,b,.55)); grd.addColorStop(.78,b); grd.addColorStop(1,b); }
  g.fillStyle=grd; g.fillRect(0,0,W,H);
  const hh=A.h/2, hw=A.flat?A.h*A.wr/2:hh*A.wr; const vlen=Math.PI*Math.sqrt((hh*hh+hw*hw)/2);
  const ry=Math.max(0.8,0.5/vlen); // 縦方向の縮尺補正
  // うろこ
  g.globalAlpha=.07; g.strokeStyle='#000'; g.lineWidth=1;
  if(!lk.noscale){ for(let y=4;y<H;y+=7){ for(let x=((y/7)%2)*4;x<W;x+=8){ g.beginPath(); g.arc(x,y,4,0,Math.PI,false); g.stroke(); } } }
  g.globalAlpha=1;
  for(const p of lk.pat||[]){
    const kind=p[0], col=p[1];
    if(kind==='bars'){
      const [,,n,al,y0,y1,u0,u1,w]=p; g.fillStyle=col; g.globalAlpha=al;
      for(let k=0;k<n;k++){
        const cx=(u0+(u1-u0)*(k+.5)/n)*W, bw=(u1-u0)*W/n*w*2, jit=(rnd()-.5)*4;
        const gg=g.createLinearGradient(cx-bw/2,0,cx+bw/2,0); gg.addColorStop(0,'rgba(0,0,0,0)'); gg.addColorStop(.5,col); gg.addColorStop(1,'rgba(0,0,0,0)');
        g.fillStyle=gg; g.fillRect(cx-bw/2+jit,y0*H,bw,(y1-y0)*H);
      }
      g.globalAlpha=1;
    } else if(kind==='spots'){
      const [,,n,rmin,rmax,y0,y1,u0,u1,al]=p; g.fillStyle=col; g.globalAlpha=al===undefined?1:al;
      for(let k=0;k<n;k++){
        const rr=(rmin+(rmax-rmin)*rnd())*W, x=(u0+(u1-u0)*(n>1?(k+rnd()*.8)/n*0+rnd():0.5))*W, y=(y0+(y1-y0)*rnd())*H;
        g.beginPath(); g.ellipse(x,y,rr,rr*ry,0,0,Math.PI*2); g.fill();
      }
      g.globalAlpha=1;
    } else if(kind==='speck'){
      g.fillStyle=col; g.globalAlpha=.55;
      for(let k=0;k<p[2]*8;k++){ const x=rnd()*W*.95+W*.04, y=rnd()*H*.55, rr=1+rnd()*2; g.beginPath(); g.ellipse(x,y,rr,rr*ry,0,0,6.3); g.fill(); }
      g.globalAlpha=1;
    } else if(kind==='stripe'){
      const [,,y,h,u0,u1,al]=p; g.globalAlpha=al; g.fillStyle=col;
      const gg=g.createLinearGradient(0,(y-h)*H,0,(y+h)*H); gg.addColorStop(0,'rgba(0,0,0,0)'); gg.addColorStop(.5,col); gg.addColorStop(1,'rgba(0,0,0,0)');
      g.fillStyle=gg; g.fillRect(u0*W,(y-h)*H,(u1-u0)*W,2*h*H); g.globalAlpha=1;
    } else if(kind==='lat'){
      g.strokeStyle=col; g.globalAlpha=.8; g.lineWidth=2; g.beginPath(); g.moveTo(.2*W,.34*H);
      g.bezierCurveTo(.4*W,.32*H,.6*W,.4*H,.98*W,.46*H); g.stroke(); g.globalAlpha=1;
    } else if(kind==='scute'){
      g.fillStyle=col; g.globalAlpha=.85;
      for(let k=0;k<16;k++){ const u=.46+k*.032, y=(.34+.12*((u-.2)/.78)-.02*Math.sin(((u-.2)/.78)*Math.PI))*H; g.beginPath(); g.moveTo(u*W-2,y-.045*H); g.lineTo(u*W+2.2,y); g.lineTo(u*W-2,y+.045*H); g.closePath(); g.fill(); }
      g.globalAlpha=1;
    } else if(kind==='gill'){
      g.fillStyle=col; g.globalAlpha=.85; g.beginPath(); g.ellipse(.205*W,.4*H,.012*W,.012*W*ry,0,0,6.3); g.fill();
      g.globalAlpha=.3; g.fillRect(.19*W,.02*H,2,.9*H); g.globalAlpha=1;
    }
  }
  if(!A.flat&&lk.b!=='ribbon'){ // 口の切れ込み
    const mk=lk.mouth||1; g.strokeStyle='rgba(28,14,14,.6)'; g.lineWidth=1.8; g.beginPath(); g.moveTo(.003*W,.57*H); g.quadraticCurveTo(.03*W*mk,.63*H,(.04+.032*mk)*W,.6*H); g.stroke();
    if(!(lk.pat||[]).some(p=>p[0]==='gill')&&lk.b!=='eel'){ g.strokeStyle='rgba(20,20,20,.28)'; g.lineWidth=2; g.beginPath(); g.moveTo(.19*W,.06*H); g.quadraticCurveTo(.222*W,.42*H,.19*W,.82*H); g.stroke(); }
  }
  // 頭部の陰影
  const hg=g.createLinearGradient(0,0,.26*W,0); hg.addColorStop(0,'rgba(0,0,0,.28)'); hg.addColorStop(1,'rgba(0,0,0,0)'); g.fillStyle=hg; g.fillRect(0,0,.26*W,H*.7);
  // 光沢
  const sh=g.createLinearGradient(0,.3*H,0,.62*H); sh.addColorStop(0,'rgba(255,255,255,0)'); sh.addColorStop(.5,'rgba(255,255,255,.2)'); sh.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=sh; g.fillRect(0,.3*H,W,.32*H);
  const t=new THREE.CanvasTexture(c); t.flipY=false; t.anisotropy=4; texCache[sp.id]=t; return t;
}
let finTex=null;
function finTexture(){
  if(finTex) return finTex;
  const c=document.createElement('canvas'); c.width=128; c.height=64; const g=c.getContext('2d');
  g.fillStyle='#fff'; g.fillRect(0,0,128,64); g.fillStyle='rgba(0,0,0,.28)';
  for(let x=0;x<128;x+=6){ g.fillRect(x,0,1.6,64); }
  const f=g.createLinearGradient(0,0,0,64); f.addColorStop(0,'rgba(255,255,255,0)'); f.addColorStop(1,'rgba(255,255,255,.35)'); g.fillStyle=f; g.fillRect(0,0,128,64);
  finTex=new THREE.CanvasTexture(c); return finTex;
}
function setUVFromBBox(geo){
  geo.computeBoundingBox(); const bb=geo.boundingBox, pos=geo.attributes.position, uv=geo.attributes.uv;
  const w=(bb.max.x-bb.min.x)||1, h=(bb.max.y-bb.min.y)||1;
  for(let i=0;i<pos.count;i++) uv.setXY(i,(pos.getX(i)-bb.min.x)/w,(pos.getY(i)-bb.min.y)/h);
}
function polyGeo(pts){
  const s=new THREE.Shape(); s.moveTo(pts[0][0],pts[0][1]); for(let i=1;i<pts.length;i++) s.lineTo(pts[i][0],pts[i][1]); s.closePath();
  const g=new THREE.ShapeGeometry(s); setUVFromBBox(g); return g;
}

function createFish(sp,Lcm,opts){
  opts=opts||{}; const sil=!!opts.silhouette;
  const L=Lcm/100, lk=sp.lk, A=archOf(sp);
  const grp=new THREE.Group(); const wig=[];
  const halfH=t=>A.h/2*L*prof(t,A);
  const halfW=t=>A.flat?A.h*A.wr/2*L*prof(t,A):halfH(t)*A.wr;
  const X=t=>(t-0.5)*L;
  const FF=A.flat&&!lk.cot;
  // 体
  const NU=56,NV=28; const pos=[],uv=[],idx=[];
  for(let i=0;i<=NU;i++){
    const t=i/NU, hh=halfH(t), hw=halfW(t);
    for(let j=0;j<=NV;j++){
      const th=j/NV*Math.PI*2, c=Math.cos(th), s=Math.sin(th);
      const y=c*hh*(c>0?A.dz:(2-A.dz)), z=s*hw;
      pos.push(X(t),y,z); uv.push(t, j<=NV/2? j/(NV/2):(NV-j)/(NV/2));
    }
  }
  for(let i=0;i<NU;i++) for(let j=0;j<NV;j++){ const a=i*(NV+1)+j, b=a+NV+1; idx.push(a,a+1,b, b,a+1,b+1); }
  const bg=new THREE.BufferGeometry();
  bg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  bg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  bg.setIndex(idx); bg.computeVertexNormals();
  const bodyMat=sil?new THREE.MeshBasicMaterial({color:0x0b1620}):new THREE.MeshPhysicalMaterial({map:skinTexture(sp),roughness:.42,metalness:.15,clearcoat:.55,clearcoatRoughness:.35});
  const body=new THREE.Mesh(bg,bodyMat); grp.add(body); wig.push({geo:bg,base:Float32Array.from(pos)});
  // ひれ
  const [dC,mC]=lk.col; const finBase=hexMix(dC,mC,.45);
  const finMat=(col)=>sil?new THREE.MeshBasicMaterial({color:0x0b1620,side:THREE.DoubleSide}):new THREE.MeshStandardMaterial({color:col||finBase,map:finTexture(),side:THREE.DoubleSide,transparent:true,opacity:.9,roughness:.6,metalness:0});
  const addFin=(geo,mat,w)=>{ const m=new THREE.Mesh(geo,mat); grp.add(m); if(w) wig.push({geo,base:Float32Array.from(geo.attributes.position.array)}); return m; };
  const fshape=u=>{ return 0.55+0.45*(u/0.3); };
  function finSegs(list,top){
    for(const seg of list||[]){
      const [t0,t1,fh,pk]=seg; const N=14, base=[], outer=[];
      for(let k=0;k<=N;k++){
        const u=k/N, t=t0+(t1-t0)*u;
        const sh=u<pk?0.55+0.45*(u/pk):Math.max(0.06,1-Math.pow((u-pk)/(1-pk),1.1)*0.94);
        if(FF){
          const hw=halfW(t); const sgn=top?-1:1; // 平面ヒレ
          base.push([X(t),sgn*hw*0.97]); outer.push([X(t),sgn*(hw+fh*L*sh*0.9)]);
        } else {
          const hy=halfH(t)*(top?A.dz:(2-A.dz)), sgn=top?1:-1;
          base.push([X(t),sgn*hy*0.96]); outer.push([X(t),sgn*(hy+fh*L*sh)]);
        }
      }
      const pts=base.concat(outer.reverse()); const g=polyGeo(pts);
      if(FF) g.rotateX(-Math.PI/2);
      addFin(g,finMat(),true);
    }
  }
  finSegs(lk.dorsal,true); finSegs(lk.anal,false);
  if(lk.finlets&&!FF){ const [t0,t1,n,fh]=lk.finlets; for(const top of [true,false]){ for(let k=0;k<n;k++){ const a=t0+(t1-t0)*k/n, b=t0+(t1-t0)*(k+.8)/n, sg=top?1:-1; const hy=(t)=>halfH(t)*(top?A.dz:(2-A.dz));
      addFin(polyGeo([[X(a),sg*hy(a)*.97],[X(a+(b-a)*.3),sg*(hy(a)+fh*L)],[X(b),sg*hy(b)*.97]]),finMat(),true); } } }
  if(lk.spine&&!FF){ const [t,h]=lk.spine, hy=halfH(t)*A.dz; addFin(polyGeo([[X(t),hy*.97],[X(t+.006),hy+h*L],[X(t+.026),hy*.98]]),finMat(),true); }
  if(lk.adip){ const t=0.78,hy=halfH(t)*A.dz; addFin(polyGeo([[X(t),hy*.95],[X(t+.04),hy+.02*L],[X(t+.055),hy*.9]]),finMat(),true); }
  // 尾びれ
  { const [type,sz,tcol]=lk.tail||['fork',.2]; const th=sz*L/2, tl=th*1.1, ph=Math.max(halfH(1)*A.dz,0.004*L), x0=X(1)-0.01*L;
    let pts;
    if(type==='fork') pts=[[0,ph],[tl*.85,th],[tl*.5,0],[tl*.85,-th],[0,-ph]];
    else if(type==='lunate') pts=[[0,ph],[tl*1.1,th],[tl*.85,th*.5],[tl*.55,0],[tl*.85,-th*.5],[tl*1.1,-th],[0,-ph]];
    else if(type==='round') pts=[[0,ph],[tl*.4,th*.8],[tl*.9,th*.38],[tl,0],[tl*.9,-th*.38],[tl*.4,-th*.8],[0,-ph]];
    else if(type==='point') pts=[[0,ph],[tl*1.6,0],[0,-ph]];
    else pts=[[0,ph],[tl*.9,th],[tl,th*.6],[tl,-th*.6],[tl*.9,-th],[0,-ph]];
    pts=pts.map(p=>[p[0]+x0,p[1]]);
    const g=polyGeo(pts); if(FF) g.rotateX(-Math.PI/2);
    addFin(g,finMat(tcol),true);
  }
  // 胸びれ・腹びれ
  const leaf=(s)=>[[0,.12*s],[.45*s,.38*s],[.95*s,.18*s],[1*s,-.05*s],[.55*s,-.22*s],[0,-.12*s]];
  if(lk.pect&&lk.cot){ const [t,sz]=lk.pect, s=sz*L; for(const sd of [1,-1]){ const m=addFin(polyGeo(leaf(s)),finMat(),false); m.position.set(X(t),-halfH(t)*.25,sd*halfW(t)*.86); m.rotation.x=-Math.PI/2; m.rotation.z=sd*.35; } }
  else if(lk.pect&&!A.flat){ const [t,sz]=lk.pect, s=sz*L; for(const sd of [1,-1]){ const m=addFin(polyGeo(leaf(s)),finMat(),false); m.position.set(X(t),-halfH(t)*.2,sd*halfW(t)*.93); m.rotation.y=-sd*.38; } }
  if(lk.pect&&FF){ const [t,sz]=lk.pect, s=sz*L*.8; for(const sd of [1,-1]){ const m=addFin(polyGeo(leaf(s)),finMat(),false); m.position.set(X(t),halfH(t)*.8,sd*halfW(t)*.35); m.rotation.x=-Math.PI/2; } }
  if(lk.pelv&&!A.flat){ const [t,sz]=lk.pelv, s=sz*L; for(const sd of [1,-1]){ const m=addFin(polyGeo(leaf(s)),finMat(),false); m.position.set(X(t),-halfH(t)*.85,sd*halfW(t)*.35); m.rotation.y=-sd*.2; m.rotation.z=-.5; } }
  // 目
  const fol=[]; const reg=(m,t)=>{ m.userData.b=m.position.clone(); fol.push({m,t}); };
  const er=(lk.eye||.025)*L;
  const eyeMat=sil?new THREE.MeshBasicMaterial({color:0x0b1620}):new THREE.MeshStandardMaterial({color:lk.eyeCol||'#e6dfc2',roughness:.2,metalness:.3});
  const pupMat=sil?new THREE.MeshBasicMaterial({color:0x0b1620}):new THREE.MeshStandardMaterial({color:0x050505,roughness:.1});
  const eyeT=lk.cot?.2:A.flat?.14:(lk.b==='ribbon'?.06:.11);
  for(const sd of [1,-1]){
    const e=new THREE.Mesh(new THREE.SphereGeometry(er,16,12),eyeMat), p=new THREE.Mesh(new THREE.SphereGeometry(er*.62,12,10),pupMat);
    let ex=X(eyeT),ey,ez;
    if(FF){ ey=halfH(eyeT)*.9+er*.2; ez=sd*halfW(eyeT)*(.5); if(lk.b==='flat'&&sp.id==='hirame') ez=Math.abs(ez)*(sd>0?1:0.45)*(sd>0?1:1); }
    else { ey=halfH(eyeT)*.28; ez=sd*(halfW(eyeT)*.9); }
    e.position.set(ex,ey,ez); p.position.set(ex,ey,ez+sd*er*.55); p.scale.set(1,1,.6);
    if(lk.cot){ ey=halfH(eyeT)*.95+er*.1; ez=sd*halfW(eyeT)*.3; e.position.set(ex,ey,ez); p.position.set(ex,ey+er*.55,ez); p.scale.set(1,.6,1); }
    else if(FF){ if(sd<0) { e.visible=false; p.visible=false; } else { e.position.set(ex,ey+er*.4,halfW(eyeT)*.52); p.position.set(ex,ey+er*.4+er*.6,halfW(eyeT)*.52); p.scale.set(1,.6,1); } }
    grp.add(e); grp.add(p); reg(e,eyeT); reg(p,eyeT);
    if(!sil&&(!FF||sd>0)){ const hl=new THREE.Mesh(new THREE.SphereGeometry(er*.2,8,6),new THREE.MeshBasicMaterial({color:0xffffff})); if(A.flat) hl.position.set(p.position.x+er*.18,p.position.y+er*.2,p.position.z+(lk.cot?sd*er*.05:er*.1)); else hl.position.set(p.position.x+er*.18,p.position.y+er*.3,p.position.z+sd*er*.2); grp.add(hl); reg(hl,eyeT); }
  }
  if(FF){ // ヒラメ・カレイは両目が体の片側に寄る
    const t2=eyeT+.028, x2=X(t2), y2=halfH(t2)*.9+er*.5, z2=halfW(t2)*.6; // 2つ目の目は1つ目のすぐ後ろ・やや内側
    const e2=new THREE.Mesh(new THREE.SphereGeometry(er,16,12),eyeMat), p2=new THREE.Mesh(new THREE.SphereGeometry(er*.62,12,10),pupMat);
    e2.position.set(x2,y2,z2); p2.position.set(x2,y2+er*.6,z2); p2.scale.set(1,.6,1); grp.add(e2); grp.add(p2); reg(e2,t2); reg(p2,t2);
  }
  // 口(下あごを少し)
  const mm=sil?new THREE.MeshBasicMaterial({color:0x0b1620}):new THREE.MeshStandardMaterial({color:hexMix(lk.col[2],lk.col[1],.35),roughness:.45,metalness:.1});
  if(!A.flat&&lk.b!=='ribbon'){ const jaw=new THREE.Mesh(new THREE.SphereGeometry(er*.9,10,8),mm); jaw.scale.set(1.25*(lk.mouth||1),.4,.8); jaw.position.set(X(0)+er*.55,-halfH(.04)*.4,0); grp.add(jaw); reg(jaw,.02); }
  if(lk.cot){ const jw=new THREE.Mesh(new THREE.SphereGeometry(er*1.3,12,8),mm); jw.scale.set(1.2*(lk.mouth||1),.32,2.6); jw.position.set(X(.03),-halfH(.03)*.35-er*.1,0); grp.add(jw); reg(jw,.02); }
  if(FF){ const jm=(lk.mouth||1); const jw=new THREE.Mesh(new THREE.SphereGeometry(er*1.1,12,8),mm); jw.scale.set(1.5*jm,.35,.8*jm); jw.position.set(X(.012)+er*.3*jm,-halfH(.02)*.1,-halfW(.06)*.05); grp.add(jw); reg(jw,.02);
    const ml=new THREE.Mesh(new THREE.BoxGeometry(er*2.4*jm,er*.12,er*.12),sil?mm:new THREE.MeshStandardMaterial({color:0x2a2018,roughness:.8})); ml.position.set(X(.03),halfH(.03)*.55,0); ml.rotation.y=.35; grp.add(ml); reg(ml,.03); }
  // ひげ
  if(lk.barbel){ const bm=sil?new THREE.MeshBasicMaterial({color:0x0b1620}):new THREE.MeshStandardMaterial({color:lk.col[1],roughness:.7});
    const nb=sp.id==='namazu'?2:2; for(let k=0;k<nb;k++) for(const sd of [1,-1]){
      const len=(sp.id==='namazu'?.12:.045)*L*(k?0.5:1); const cyl=new THREE.Mesh(new THREE.CylinderGeometry(.0025*L,.0012*L,len,6),bm);
      cyl.rotation.z=Math.PI/2; cyl.position.set(X(0)-len*.45,-halfH(.05)*.5-k*.01*L,sd*(.02*L+k*.012*L)); cyl.rotation.x=sd*.4; grp.add(cyl); reg(cyl,.01); } }
  // 泳ぎアニメ
  const ax=FF?1:2;
  grp.userData.length=L; grp.userData.arch=A;
  grp.userData.update=function(time,speed){
    const amp=(0.35+0.65*Math.min(1.5,speed||0.5))*L*0.11, w=7+6*Math.min(1.5,speed||0.5);
    for(const o of wig){
      const arr=o.geo.attributes.position.array, base=o.base;
      for(let i=0;i<arr.length;i+=3){
        const t=base[i]/L+0.5, k=Math.max(0,t-0.2)/0.8;
        arr[i+ax]=base[i+ax]+Math.sin(time*w-6*t)*amp*(.1+.9*k*k);
      }
      o.geo.attributes.position.needsUpdate=true;
    }
    const an=FF?'y':'z';
    for(const f of fol){ const k=Math.max(0,f.t-0.2)/0.8; f.m.position[an]=f.m.userData.b[an]+Math.sin(time*w-6*f.t)*amp*(.1+.9*k*k); }
  };
  grp.userData.dispose=function(){ grp.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); };
  grp.userData.update(0,0.3);
  return grp;
}
root.createFish=createFish;
root.fishArch=archOf;
})(window);
