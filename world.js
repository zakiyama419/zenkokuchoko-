'use strict';
/* ====== 3Dワールド生成 ====== */
(function(root){
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function hash(ix,iz){ let h=Math.imul(ix,374761393)+Math.imul(iz,668265263); h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967296; }
function vnoise(x,z){ const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz; const a=hash(ix,iz),b=hash(ix+1,iz),c=hash(ix,iz+1),d=hash(ix+1,iz+1); const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz); return lerp(lerp(a,b,u),lerp(c,d,u),v); }
function fbm(x,z){ return vnoise(x,z)*0.55+vnoise(x*2.1+7,z*2.1+3)*0.3+vnoise(x*4.3+1,z*4.3+9)*0.15; }
function rnd(seed){ let s=seed>>>0||1; return ()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; }

const TOD_PAL=[
 {top:0x4a5f9a,hor:0xf6c79a,glow:0xff9a60,fog:0xe9b896,hemiS:0xb8a8c8,hemiG:0x40384a,hemiI:.65,sun:0xffc08a,sunI:.9,az:80,el:9,stars:.15,cloud:0xffd9c0,lamps:false,water:0x2c6f8f},
 {top:0x2f7fd8,hor:0xcfe6f4,glow:0xffffff,fog:0xcfe2ee,hemiS:0xcfe3ff,hemiG:0x6a6a5a,hemiI:.9,sun:0xfff4e0,sunI:1.05,az:200,el:55,stars:0,cloud:0xffffff,lamps:false,water:0x2a7f9a},
 {top:0x2b3470,hor:0xf08a52,glow:0xff7a40,fog:0xe8a070,hemiS:0xb09ac0,hemiG:0x40303a,hemiI:.6,sun:0xff8a50,sunI:.85,az:285,el:7,stars:.25,cloud:0xf0a080,lamps:false,water:0x24607f},
 {top:0x050a1e,hor:0x16254a,glow:0x2a3a70,fog:0x10192e,hemiS:0x24305a,hemiG:0x10131c,hemiI:.55,sun:0x6c88c8,sunI:.4,az:150,el:42,stars:1,cloud:0x2a3550,lamps:true,water:0x123a52}
];
function dirFromAzEl(az,el){ const a=az*Math.PI/180,e=el*Math.PI/180; return new THREE.Vector3(Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)); }

function mergeGeos(list){
  let pos=[],nor=[],uv=[],idx=[],off=0;
  for(const g0 of list){ const g=g0.index?g0:g0; const p=g.attributes.position, n=g.attributes.normal, u=g.attributes.uv;
    for(let i=0;i<p.count;i++){ pos.push(p.getX(i),p.getY(i),p.getZ(i)); nor.push(n.getX(i),n.getY(i),n.getZ(i)); uv.push(u.getX(i),u.getY(i)); }
    if(g.index){ for(let i=0;i<g.index.count;i++) idx.push(g.index.getX(i)+off); } else { for(let i=0;i<p.count;i++) idx.push(i+off); }
    off+=p.count; }
  const m=new THREE.BufferGeometry();
  m.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); m.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3)); m.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); m.setIndex(idx); return m;
}
function tetraGeo(){
  const list=[]; const dirs=[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]];
  for(const d of dirs){ const c=new THREE.CylinderGeometry(.22,.3,1.0,7); const v=new THREE.Vector3(d[0],d[1],d[2]).normalize();
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v); const m=new THREE.Matrix4().compose(v.clone().multiplyScalar(.5),q,new THREE.Vector3(1,1,1)); c.applyMatrix4(m); list.push(c); }
  return mergeGeos(list);
}
function concreteTex(){
  const c=document.createElement('canvas'); c.width=c.height=256; const g=c.getContext('2d');
  g.fillStyle='#9d9c97'; g.fillRect(0,0,256,256); const r=rnd(7);
  for(let i=0;i<2600;i++){ g.fillStyle=`rgba(${r()>.5?255:40},${r()>.5?255:40},${r()>.5?255:40},.05)`; g.fillRect(r()*256,r()*256,2,2); }
  g.strokeStyle='rgba(40,40,40,.45)'; g.lineWidth=3; g.strokeRect(0,0,256,256);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
function woodTex(){
  const c=document.createElement('canvas'); c.width=c.height=256; const g=c.getContext('2d'); const r=rnd(11);
  for(let i=0;i<8;i++){ g.fillStyle=`hsl(30,${22+r()*10}%,${32+r()*10}%)`; g.fillRect(0,i*32,256,30); g.fillStyle='rgba(0,0,0,.35)'; g.fillRect(0,i*32+30,256,2); }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
function cloudTex(){
  const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d'); const r=rnd(5);
  for(let i=0;i<9;i++){ const x=30+r()*68,y=50+r()*30,rad=22+r()*20; const gr=g.createRadialGradient(x,y,0,x,y,rad); gr.addColorStop(0,'rgba(255,255,255,.55)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,128,128); }
  return new THREE.CanvasTexture(c);
}

/* ---- スポット別設定 ---- */
function spotConfig(t,fresh,G){
  G=G||{};
  const C={rects:[],solids:[],castBlock:[],minWalk:-0.3,flow:[0,0],amp:.12,spawn:{x:0,z:0,yaw:Math.PI},standH:0};
  if(t==='j'){
    const sh=x=>4+3*Math.sin(x*.05)+.02*x;
    C.terrain=(x,z)=>{ const s=sh(x); if(z<s-4) return 2.4+fbm(x*.08,z*.08)*.15; if(z<s+2) return lerp(2.4,-1.2,(z-(s-4))/6); return clamp(-1.2-(z-s-2)*.12,-14,0); };
    const J=G.j||{}, L=J.len||140, hw=(J.wid||7)/2, wood=!!J.wood; C.len=L; C.hw=hw; C.wood=wood;
    C.rects.push({x0:-hw,x1:hw,z0:-1,z1:L,top:wood?1.6:2.4,tex:wood?'w':'c'});
    if(!wood) C.solids.push({x0:hw-.6,x1:hw+.1,z0:-1,z1:L}); // 防波壁
    if(!fresh&&!wood){ C.castBlock.push({x0:hw,x1:hw+9.5,z0:6,z1:L+1}); C.tetra=true; }
    C.spawn={x:0,z:2,yaw:Math.PI}; C.amp=fresh?.04:.12; C.type='jetty'; if(wood){ C.terrain=(x,z)=>{ const s=sh(x); if(z<s-4) return 1.6; return clamp(-1.0-(z-s)*.1,-10,1.6); }; }
  } else if(t==='h'){
    C.terrain=(x,z)=>{ if(z<0&&Math.abs(x)<75) return 1.8+fbm(x*.1,z*.1)*.1; if(z<0) return lerp(1.8,-1,clamp((Math.abs(x)-75)/6,0,1)); return -(3+Math.min(z,60)*.04+fbm(x*.05,z*.05)*.8); };
    C.rects.push({x0:-75,x1:75,z0:-120,z1:0.5,top:1.8,tex:'c'},{x0:-5,x1:5,z0:0,z1:70,top:1.8,tex:'c'},{x0:5,x1:55,z0:62,z1:70,top:1.8,tex:'c'},{x0:-45,x1:-5,z0:34,z1:40,top:1.8,tex:'c'});
    C.solids.push({x0:-62,x1:-40,z0:-30,z1:-12},{x0:26,x1:34,z0:-40,z1:-28});
    C.spawn={x:0,z:-8,yaw:Math.PI}; C.amp=fresh?.04:.05; C.type='harbor'; C.boats=true;
  } else if(t==='b'){
    const BK=G.b&&G.b.curve!==undefined?G.b.curve/.25:1, sh=x=>40+BK*(3*Math.sin(x*.03)+2*Math.sin(x*.11));
    C.terrain=(x,z)=>{ const s=sh(x); if(z<s) return clamp((s-z)*.045,0,3.2)+fbm(x*.1,z*.1)*.25*clamp((s-z)/20,0,1); const d=z-s; return clamp(-d*.04+.75*Math.exp(-Math.pow((d-30)/9,2)),-9,1); };
    if(G.b&&G.b.ends){ for(const ex of G.b.ends){ C.rects.push({x0:ex-3,x1:ex+3,z0:sh(ex)-6,z1:sh(ex)+38,top:1.7,tex:'c'}); C.solids.push({x0:ex-3,x1:ex-2.4,z0:sh(ex)-6,z1:sh(ex)+38}); } }
    C.shore=sh; C.spawn={x:0,z:sh(0)-14,yaw:Math.PI}; C.amp=fresh?.05:.3; C.type='beach'; C.foam=!fresh;
  } else if(t==='i'){
    const zc=x=>30+8*Math.sin(x*.07)+5*Math.sin(x*.19+1);
    C.terrain=(x,z)=>{ const c=zc(x); if(z<c-2) return 3.2+fbm(x*.15,z*.15)*1.0-0.4; if(z<c+3) return lerp(3.0,-6,(z-(c-2))/5); return clamp(-6-(z-c-3)*.2,-14,0); };
    C.minWalk=1.6; C.spawn={x:0,z:10,yaw:Math.PI}; C.amp=.3; C.type='rock'; C.edge=zc; C.foam=true;
  } else if(t==='e'){
    C.terrain=(x,z)=>{ const bankL=-16+4*Math.sin(z*.05); if(x<bankL||z<-2) return 1.4+fbm(x*.1,z*.1)*.2; if(x>95) return 1.4; const d=x-bankL; return -(.7+clamp(d*.03,0,1.6)+clamp(z*.01,0,1.5)+fbm(x*.08,z*.08)*.6); };
    C.rects.push({x0:-4,x1:4,z0:-3,z1:26,top:1.4,tex:'w'});
    C.spawn={x:0,z:0,yaw:Math.PI}; C.amp=.05; C.flow=[.6,.8]; C.type='estuary';
  } else { // r 渓流
    C.terrain=(x,z)=>{ if(z<6) return .5+clamp((6-z)*.01,0,.4)+fbm(x*.2,z*.2)*.25-clamp(z-3,0,3)*.08; if(z>22) return .6+fbm(x*.2,z*.2)*.4+clamp((z-22)*.02,0,2); const u=(z-6)/16; const pool=.35+1.1*Math.pow(Math.sin(Math.PI*u),.8)*(.6+.8*fbm(x*.07,3)); return -pool+fbm(x*.4,z*.4)*.15; };
    C.minWalk=-.32; C.spawn={x:0,z:0,yaw:Math.PI}; C.amp=.03; C.flow=[1.4,0]; C.type='river';
  }
  return C;
}

function buildWorld(scene,spot,month,tod){
  const fresh=spot.w==='f', G=(typeof GEO!=='undefined'&&GEO[spot.n])||{}, T=spotConfig(spot.t,fresh,G);
  // 実際の方位に合わせて太陽(月)の位置を決める
  const FACE=G.f!==undefined?G.f:((!fresh&&typeof GEO_PREF_FACE!=='undefined'&&GEO_PREF_FACE[spot.pref])||180);
  const doy=((month||6)-.5)*30.4, dl=23.4*Math.sin(2*Math.PI*(doy-80)/365)*1.2;
  const compass=[90-dl,180,270+dl,160][tod];
  const pal=Object.assign({},TOD_PAL[tod],{az:compass-FACE+180});
  const grp=new THREE.Group(); scene.add(grp);
  const W={face:FACE,group:grp,type:T.type,fresh,tod,pal,spawn:T.spawn,flow:T.flow,amp:T.amp};
  const r=rnd(hashS(spot.n));
  function hashS(s){ let h=7; for(let i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))>>>0; return h; }
  // ---- 地形関数 ----
  const inRect=(R,x,z)=>x>=R.x0&&x<=R.x1&&z>=R.z0&&z<=R.z1;
  W.ground=(x,z)=>{ let h=T.terrain(x,z); for(const R of T.rects) if(inRect(R,x,z)&&R.top>h) h=R.top; return h; };
  W.depth=(x,z)=>{ for(const R of T.rects) if(inRect(R,x,z)) return -R.top; for(const R of T.castBlock) if(inRect(R,x,z)) return -1; return -T.terrain(x,z); };
  W.walkable=(x,z)=>{ if(W.ground(x,z)<T.minWalk) return false; for(const S of T.solids) if(inRect(S,x,z)) return false; if(Math.abs(x)>300||z<-110||z>200) return false; return true; };
  W.standHeight=(x,z)=>Math.max(W.ground(x,z),0);
  // ---- ライティング・霧 ----
  scene.fog=new THREE.Fog(pal.fog,160,1500); scene.background=new THREE.Color(pal.fog);
  const hemi=new THREE.HemisphereLight(pal.hemiS,pal.hemiG,pal.hemiI); grp.add(hemi);
  const sunDir=dirFromAzEl(pal.az,pal.el);
  const sun=new THREE.DirectionalLight(pal.sun,pal.sunI); sun.position.copy(sunDir.clone().multiplyScalar(300)); grp.add(sun);
  W.sunDir=sunDir;
  // ---- 空 ----
  { const g=new THREE.SphereGeometry(2400,40,20); const p=g.attributes.position, cols=[]; const top=new THREE.Color(pal.top),hor=new THREE.Color(pal.hor),glow=new THREE.Color(pal.glow),c=new THREE.Color();
    for(let i=0;i<p.count;i++){ const v=new THREE.Vector3(p.getX(i),p.getY(i),p.getZ(i)).normalize(); const h=clamp(v.y,0,1); c.copy(hor).lerp(top,Math.pow(h,.5)); const dd=Math.max(0,v.dot(sunDir)), gl=Math.pow(dd,60)*.5+Math.pow(dd,8)*.22; c.r+=glow.r*gl; c.g+=glow.g*gl; c.b+=glow.b*gl; if(v.y<0) c.copy(hor).multiplyScalar(.8); cols.push(c.r,c.g,c.b); }
    g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));
    W.sky=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false,depthWrite:false})); W.sky.renderOrder=-10; scene.add(W.sky);
    const sd=new THREE.Mesh(new THREE.CircleGeometry(tod===3?30:24,32),new THREE.MeshBasicMaterial({color:tod===3?0xf0f4ff:0xfff2c8,fog:false}));
    sd.position.copy(sunDir.clone().multiplyScalar(2200)); sd.lookAt(0,0,0); W.sunDisc=sd; scene.add(sd);
    if(pal.stars>0){ const sp=[]; for(let i=0;i<600;i++){ const a=r()*Math.PI*2,e=Math.acos(1-r()*0.95); sp.push(Math.sin(e)*Math.cos(a)*2300,Math.cos(e)*2300,Math.sin(e)*Math.sin(a)*2300); }
      const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));
      W.stars=new THREE.Points(sg,new THREE.PointsMaterial({color:0xffffff,size:5,sizeAttenuation:false,transparent:true,opacity:pal.stars,fog:false,depthWrite:false})); scene.add(W.stars); }
    const ct=cloudTex(); W.clouds=[]; const cc=new THREE.Color(pal.cloud);
    for(let i=0;i<16;i++){ const s=new THREE.Sprite(new THREE.SpriteMaterial({map:ct,color:cc,transparent:true,opacity:.75,fog:false,depthWrite:false})); const a=r()*Math.PI*2,d=500+r()*900; s.position.set(Math.cos(a)*d,180+r()*250,Math.sin(a)*d); s.scale.set(400+r()*400,160+r()*120,1); scene.add(s); W.clouds.push(s); }
  }
  // ---- 遠景の山 ----
  { const layers=fresh||T.type==='river'?[[1500,260,0x5d7088,.9],[1100,130,0x51684f,.7]]:[[1600,110,0x66808f,.8],[1300,40,0x4c6a62,.7]];
    for(const [rad,hmax,col] of layers){
      const g=new THREE.CylinderGeometry(rad,rad,1,160,1,true); const p=g.attributes.position; const ph=r()*10;
      for(let i=0;i<p.count;i++){ const a=Math.atan2(p.getZ(i),p.getX(i)); const top=p.getY(i)>0; const seaSide=(!fresh&&T.type!=='river'&&Math.sin(a)>0.2);
        let h=hmax*(.35+.65*Math.abs(Math.sin(a*3+ph)*.5+Math.sin(a*7+ph*2)*.3+Math.sin(a*17+ph)*.2)); if(seaSide) h*=.08;
        p.setY(i,top?h:-60); }
      g.computeVertexNormals();
      const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:new THREE.Color(col).multiplyScalar(tod===3?.3:tod===1?1:.7),side:THREE.BackSide})); m.position.y=0; grp.add(m);
    }
  }
  // ---- 地形メッシュ ----
  { const size=420, seg=210, cz=60; const g=new THREE.PlaneGeometry(size,size,seg,seg); g.rotateX(-Math.PI/2); const p=g.attributes.position; const cols=[];
    const c=new THREE.Color();
    const landCol={jetty:[0x6e7a5a,0x8a8a80],harbor:[0x8a8a84,0x6a6a66],beach:[0xd6c394,0xc4ae78],rock:[0x6e6f66,0x586056],estuary:[0x6c7a4c,0x7b7152],river:[0x7d8070,0x5f7a4f]}[T.type];
    for(let i=0;i<p.count;i++){ const x=p.getX(i), z=p.getZ(i)+cz; const h=T.terrain(x,z); p.setZ(i,p.getZ(i)); p.setY(i,h);
      const n=fbm(x*.2,z*.2);
      if(h<0){ c.setHex(T.type==='estuary'?0x6a6048:T.type==='river'?0x8a8470:0xb8a77a).lerp(new THREE.Color(0x1f3a48),clamp(-h/10,0,.85)); }
      else if(T.type==='beach'){ c.setHex(landCol[0]).lerp(new THREE.Color(0x7d8a4a),clamp((h-1.8)/1.4,0,1)*(0.4+n*.6)); if(h<0.25) c.multiplyScalar(.85); }
      else { c.setHex(landCol[n>.5?0:1]); if(T.type==='rock'||T.type==='jetty') c.multiplyScalar(.85+n*.3); if(T.type==='river'||T.type==='estuary') c.lerp(new THREE.Color(0x4f8a3a),clamp((h-.7)*.8,0,.7)); }
      cols.push(c.r,c.g,c.b); }
    g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3)); g.computeVertexNormals();
    const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true})); m.position.set(0,0,cz); grp.add(m); W.terrain=m;
    // 海底の外側
    const fl=new THREE.Mesh(new THREE.PlaneGeometry(6000,6000),new THREE.MeshBasicMaterial({color:new THREE.Color(pal.water).multiplyScalar(.5)})); fl.rotation.x=-Math.PI/2; fl.position.y=-30; fl.frustumCulled=false; scene.add(fl); W.deepFloor=fl;
  }
  // ---- 構造物(堤防・桟橋) ----
  const ctex=concreteTex(), wtex=woodTex();
  const concreteMat=new THREE.MeshLambertMaterial({map:ctex}), woodMat=new THREE.MeshLambertMaterial({map:wtex});
  for(const R of T.rects){
    const w=R.x1-R.x0, d=R.z1-R.z0, hgt=R.top+6;
    const geo=new THREE.BoxGeometry(w,hgt,d); const mat=(R.tex==='w'?woodMat:concreteMat).clone(); mat.map=(R.tex==='w'?wtex:ctex).clone(); mat.map.needsUpdate=true; mat.map.repeat.set(Math.max(1,w/4),Math.max(1,d/4));
    const m=new THREE.Mesh(geo,mat); m.position.set((R.x0+R.x1)/2,(R.top-6)/2,(R.z0+R.z1)/2); grp.add(m);
  }
  const lamps=[];
  function addLamp(x,y,z){
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,4.2,6),new THREE.MeshLambertMaterial({color:0x555b60})); pole.position.set(x,y+2.1,z); grp.add(pole);
    const head=new THREE.Mesh(new THREE.BoxGeometry(.7,.14,.35),new THREE.MeshBasicMaterial({color:pal.lamps?0xfff1c0:0x9aa0a4})); head.position.set(x,y+4.25,z); grp.add(head);
    if(pal.lamps){ const hs=new THREE.Sprite(new THREE.SpriteMaterial({map:cloudTex(),color:0xffe9a8,transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending})); hs.scale.set(7,7,1); hs.position.set(x,y+4.1,z); grp.add(hs); }
    lamps.push(new THREE.Vector3(x,y+4.1,z));
  }
  // 堤防の装飾
  if(T.type==='jetty'){
    // 防波壁
    const L=T.len,hw=T.hw; const wall=!T.wood&&new THREE.Mesh(new THREE.BoxGeometry(.7,1.0,L+1),concreteMat.clone()); if(wall){ wall.material.map=ctex.clone(); wall.material.map.repeat.set(1,L/4); wall.material.map.needsUpdate=true; wall.position.set(hw-.25,2.9,(L-1)/2); grp.add(wall); }
    const kerb=new THREE.Mesh(new THREE.BoxGeometry(.3,.25,L+1),new THREE.MeshLambertMaterial({color:0xb5b3ac})); kerb.position.set(-(hw-.15),T.wood?1.72:2.52,(L-1)/2); grp.add(kerb);
    const line=new THREE.Mesh(new THREE.PlaneGeometry(.12,L+1),new THREE.MeshBasicMaterial({color:0xe8e4c8})); line.rotation.x=-Math.PI/2; line.position.set(0,T.wood?1.61:2.41,(L-1)/2); grp.add(line);
    for(let z=14;z<L;z+=28) addLamp(-(hw-.5),T.wood?1.6:2.4,z);
    for(let z=8;z<L;z+=12){ const b=new THREE.Mesh(new THREE.CylinderGeometry(.18,.22,.4,8),new THREE.MeshLambertMaterial({color:0x44484c})); b.position.set(-(hw-.5),T.wood?1.8:2.6,z); grp.add(b); }
    // 先端の灯台
    const lh=new THREE.Group(); const tw=new THREE.Mesh(new THREE.CylinderGeometry(.9,1.3,6,12),new THREE.MeshLambertMaterial({color:fresh?0xe8e8e8:0xc83a30})); tw.position.y=3; lh.add(tw);
    const tp=new THREE.Mesh(new THREE.CylinderGeometry(1.0,1.0,1.1,12),new THREE.MeshBasicMaterial({color:pal.lamps?0xffe9a0:0xdfe8f0})); tp.position.y=6.6; lh.add(tp);
    const cp=new THREE.Mesh(new THREE.ConeGeometry(1.25,1.0,12),new THREE.MeshLambertMaterial({color:0x333})); cp.position.y=7.65; lh.add(cp);
    lh.position.set(0,T.wood?1.6:2.4,L-2.5); grp.add(lh); T.solids.push({x0:-1.5,x1:1.5,z0:L-4,z1:L-1});
    if(T.tetra){ const tg=tetraGeo(); const N=Math.round(3*L); const im=new THREE.InstancedMesh(tg,new THREE.MeshLambertMaterial({color:0xa6a39a}),N); const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),s=new THREE.Vector3(),pp=new THREE.Vector3();
      for(let i=0;i<N;i++){ const row=Math.floor(r()*3); pp.set(hw+.9+row*2.6+r()*1.2,-1.5+row*1.1+r()*.8+ (row===0?0.8:0),6+r()*(L-6)); e.set(r()*6,r()*6,r()*6); q.setFromEuler(e); const sc=1.5+r()*.6; s.set(sc,sc,sc); m4.compose(pp,q,s); im.setMatrixAt(i,m4); }
      grp.add(im); }
    // 駐車場の車と木
    treesAt([[-20,-40],[25,-30],[-35,-20],[30,-60],[-10,-70],[15,-75]],3);
    addLamp(-8,2.4,-12); addLamp(10,2.4,-12);
  }
  if(T.type==='harbor'){
    for(let z=10;z<70;z+=20) addLamp(-4.4,1.8,z); addLamp(-62,1.8,-10); addLamp(30,1.8,-14);
    for(let z=6;z<70;z+=10){ const b=new THREE.Mesh(new THREE.CylinderGeometry(.2,.25,.45,8),new THREE.MeshLambertMaterial({color:0x2e3236})); b.position.set(4.4,2.0,z); grp.add(b); }
    // 市場の建物
    const bld=(x0,x1,z0,z1,hh,col)=>{ const b=new THREE.Mesh(new THREE.BoxGeometry(x1-x0,hh,z1-z0),new THREE.MeshLambertMaterial({color:col})); b.position.set((x0+x1)/2,1.8+hh/2,(z0+z1)/2); grp.add(b); const rf=new THREE.Mesh(new THREE.BoxGeometry(x1-x0+1,.4,z1-z0+1),new THREE.MeshLambertMaterial({color:0x4a5560})); rf.position.set((x0+x1)/2,1.8+hh+.2,(z0+z1)/2); grp.add(rf); };
    bld(-62,-40,-30,-12,6,0xd8d4c8); bld(26,34,-40,-28,4.5,0xc8b898);
    // 木箱・ブイ
    for(let i=0;i<24;i++){ const b=new THREE.Mesh(new THREE.BoxGeometry(.9,.5,.6),new THREE.MeshLambertMaterial({color:i%3?0x3a7aa8:0xd8d8d0})); b.position.set(-30+r()*50,2.05,-6-r()*8); b.rotation.y=r()*3; grp.add(b); }
    // 船
    const boat=(x,z,rot,col)=>{ const g=new THREE.Group(); const hull=new THREE.Mesh(new THREE.BoxGeometry(2.2,1.1,7),new THREE.MeshLambertMaterial({color:col})); hull.position.y=.05; g.add(hull);
      const bow=new THREE.Mesh(new THREE.ConeGeometry(1.1,2.4,4),new THREE.MeshLambertMaterial({color:col})); bow.rotation.x=Math.PI/2; bow.rotation.z=Math.PI/4; bow.position.set(0,.05,4.5); bow.scale.set(1,1,.5); g.add(bow);
      const cab=new THREE.Mesh(new THREE.BoxGeometry(1.5,1.2,2),new THREE.MeshLambertMaterial({color:0xeeeeea})); cab.position.set(0,1.1,-.8); g.add(cab);
      const mast=new THREE.Mesh(new THREE.CylinderGeometry(.04,.05,3,5),new THREE.MeshLambertMaterial({color:0x888})); mast.position.set(0,2.6,-.8); g.add(mast);
      g.position.set(x,.15,z); g.rotation.y=rot; grp.add(g); };
    const cols=[0xd23c3c,0x2d5c9a,0xe8e8e0,0x2a8a5c,0xe0a030]; let k=0;
    for(let z=8;z<62;z+=11) boat(-8.5,z,0,cols[k++%5]);
    for(let z=8;z<62;z+=11) if(z>20) boat(12,z+0,0,cols[k++%5]);
    for(let x=10;x<50;x+=12) boat(x,57,Math.PI/2,cols[k++%5]);
    T.castBlock.push({x0:-10,x1:-5,z0:5,z1:68},{x0:10,x1:14,z0:5,z1:62});
    treesAt([[-70,-60],[60,-70],[0,-90],[-40,-85]],3);
  }
  if(T.type==='beach'){
    treesAt(Array.from({length:50},()=>[(r()-.5)*260,-10-r()*70]),T.fresh?2:3,true);
    // 流木・テトラの代わりに海岸の草むら
    const tuft=new THREE.CylinderGeometry(.02,.25,1.1,5); const im=new THREE.InstancedMesh(tuft,new THREE.MeshLambertMaterial({color:0x8a9a4a}),260); const m4=new THREE.Matrix4(),pp=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3(1,1,1);
    for(let i=0;i<260;i++){ const x=(r()-.5)*300, z=T.shore(x)-18-r()*60; const hh=W.ground(x,z); pp.set(x,hh+.4,z); s.set(1,.6+r()*1.1,1); m4.compose(pp,q,s); im.setMatrixAt(i,m4); } grp.add(im);
    for(let i=0;i<14;i++){ const lg=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,2.5+r()*3,6),new THREE.MeshLambertMaterial({color:0x8a7a62})); const x=(r()-.5)*100,z=T.shore(x)-r()*10; lg.position.set(x,W.ground(x,z)+.15,z); lg.rotation.set(Math.PI/2,0,r()*3); grp.add(lg); }
    addLamp(-30,W.ground(-30,T.shore(-30)-30),T.shore(-30)-30); addLamp(35,W.ground(35,T.shore(35)-30),T.shore(35)-30);
  }
  if(T.type==='rock'){
    const N=90; const geo=new THREE.DodecahedronGeometry(1,0); const im=new THREE.InstancedMesh(geo,new THREE.MeshLambertMaterial({color:0x6a6c64}),N); const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),s=new THREE.Vector3(),pp=new THREE.Vector3();
    for(let i=0;i<N;i++){ const x=(r()-.5)*180; const c=T.edge(x); const zz=r()<.55?c-3+r()*8:c-30-r()*50; const sc=.9+r()*2.4; const hh=W.ground(x,zz); pp.set(x,Math.max(hh,-1)+sc*.3,zz); e.set(r()*3,r()*3,r()*3); q.setFromEuler(e); s.set(sc*(1+r()*.6),sc*(.6+r()*.5),sc*(1+r()*.6)); m4.compose(pp,q,s); im.setMatrixAt(i,m4);
      if(zz<c-6&&Math.abs(x)<60&&zz>-5&&sc>1.4) T.solids.push({x0:x-sc,x1:x+sc,z0:zz-sc,z1:zz+sc}); }
    grp.add(im); treesAt(Array.from({length:40},()=>[(r()-.5)*220,-20-r()*60]),3);
  }
  if(T.type==='estuary'){
    const reed=new THREE.CylinderGeometry(.015,.03,2.2,4); const N=700; const im=new THREE.InstancedMesh(reed,new THREE.MeshLambertMaterial({color:0x9a9a52}),N); const m4=new THREE.Matrix4(),pp=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();
    for(let i=0;i<N;i++){ const z=-10+r()*180; const bank=-16+4*Math.sin(z*.05); const x=bank+(r()-.2)*7; const hh=W.ground(x,z); pp.set(x,Math.max(hh,-.5)+1.0,z); s.set(1,.7+r()*.8,1); m4.compose(pp,q,s); im.setMatrixAt(i,m4); } grp.add(im);
    // 橋
    const br=new THREE.Mesh(new THREE.BoxGeometry(200,2,8),new THREE.MeshLambertMaterial({color:0x8d8d88})); br.position.set(40,9,150); grp.add(br);
    for(let x=-50;x<=130;x+=36){ const pr=new THREE.Mesh(new THREE.BoxGeometry(3,10,5),new THREE.MeshLambertMaterial({color:0x7d7d78})); pr.position.set(x,2,150); grp.add(pr); }
    // 桟橋の手すり
    for(const sd of [-1,1]){ const rl=new THREE.Mesh(new THREE.BoxGeometry(.08,.9,29),new THREE.MeshLambertMaterial({color:0x5a4a38})); rl.position.set(sd*3.9,1.9,11.5); grp.add(rl); }
    T.solids.push({x0:3.6,x1:4.2,z0:-3,z1:26},{x0:-4.2,x1:-3.6,z0:2,z1:26});
    addLamp(-3.6,1.4,6); treesAt(Array.from({length:30},()=>[-30-r()*90,-10+r()*100]),3);
  }
  if(T.type==='river'){
    // 岩
    const N=60; const geo=new THREE.DodecahedronGeometry(1,0); const im=new THREE.InstancedMesh(geo,new THREE.MeshLambertMaterial({color:0x7a7a72}),N); const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),s=new THREE.Vector3(),pp=new THREE.Vector3();
    for(let i=0;i<N;i++){ const x=(r()-.3)*160, z=3+r()*22, sc=.4+r()*1.1; pp.set(x,Math.max(W.ground(x,z),-.2)+sc*.15,z); e.set(r()*3,r()*3,r()*3); q.setFromEuler(e); s.set(sc*1.3,sc*.7,sc); m4.compose(pp,q,s); im.setMatrixAt(i,m4); if(sc>.9) T.castBlock.push({x0:x-sc*.8,x1:x+sc*.8,z0:z-sc*.8,z1:z+sc*.8}); }
    grp.add(im);
    treesAt(Array.from({length:70},()=>[(r()-.5)*260,r()<.5?-8-r()*60:26+r()*70]),3,false,true);
  }
  // ---- 木 ----
  function treesAt(pts,kind,dense,conifer){
    const n=pts.length; const cone=new THREE.ConeGeometry(1.4,4.5,7), trunk=new THREE.CylinderGeometry(.15,.22,1.6,5);
    const cm=new THREE.MeshLambertMaterial({color:fresh||conifer?0x2f5a38:0x3d6a3a}), tm=new THREE.MeshLambertMaterial({color:0x5a4030});
    const ic=new THREE.InstancedMesh(cone,cm,n*2), it=new THREE.InstancedMesh(trunk,tm,n); const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),pp=new THREE.Vector3(); let k=0;
    for(let i=0;i<n;i++){ const [x,z]=pts[i]; const hh=Math.max(0,T.terrain(x,z)); const sc=.8+r()*1.1;
      pp.set(x,hh+.8*sc,z); s.set(sc,sc,sc); m4.compose(pp,q,s); it.setMatrixAt(i,m4);
      pp.set(x,hh+3.0*sc,z); m4.compose(pp,q,s); ic.setMatrixAt(k++,m4);
      pp.set(x,hh+4.6*sc,z); s.set(sc*.7,sc*.7,sc*.7); m4.compose(pp,q,s); ic.setMatrixAt(k++,m4); }
    grp.add(ic); grp.add(it);
  }
  // ---- 水面 ----
  const mat=new THREE.MeshPhongMaterial({color:fresh?(T.type==='river'?0x5f9a90:T.type==='estuary'?0x6a7a52:0x3f7f78):(T.type==='estuary'?0x6a7a52:pal.water),specular:0xffffff,shininess:90,transparent:true,opacity:T.type==='river'?.55:T.type==='estuary'?.9:.86,emissive:tod===3?0x061a28:0x000000});
  if(tod!==3&&!fresh&&T.type!=='estuary') mat.color.setHex(pal.water);
  const P=240,SEG=96; const pg=new THREE.PlaneGeometry(P,P,SEG,SEG); pg.rotateX(-Math.PI/2); const base=Float32Array.from(pg.attributes.position.array);
  const patch=new THREE.Mesh(pg,mat); patch.frustumCulled=false; patch.renderOrder=1;
  const wgrp=new THREE.Group(); wgrp.add(patch);
  const ring=(x,z,w,d)=>{ const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat); m.rotation.x=-Math.PI/2; m.position.set(x,0,z); m.frustumCulled=false; m.renderOrder=1; wgrp.add(m); };
  ring(0,-P/2-2000,4500,4000); ring(0,P/2+2000,4500,4000); ring(-P/2-2250,0,4500,P); ring(P/2+2250,0,4500,P);
  scene.add(wgrp); W.water=wgrp;
  const A=T.amp, fl=T.flow;
  function wave(x,z,t){
    const ax=x-fl[0]*t, az=z-fl[1]*t;
    return A*(Math.sin(.21*ax+.17*az+t*1.1)*.5+Math.sin(-.13*ax+.29*az+t*1.4)*.3+Math.sin(.4*ax-.1*az+t*1.9)*.2);
  }
  W.waveH=(x,z,t)=>wave(x,z,t);
  let frame=0;
  W.updateWater=function(cx,cz,t){
    const gx=Math.round(cx/2.5)*2.5, gz=Math.round(cz/2.5)*2.5; wgrp.position.set(gx,0,gz);
    patch.position.set(0,0,0);
    if((frame++&1)) return;
    const pa=pg.attributes.position.array, na=pg.attributes.normal.array;
    for(let i=0;i<pa.length;i+=3){
      const lx=base[i], lz=base[i+2], x=lx+gx, z=lz+gz;
      const fade=1-clamp((Math.max(Math.abs(lx),Math.abs(lz))-85)/35,0,1);
      let y=0,dx=0,dz=0;
      if(A>0){ const ax=x-fl[0]*t, az=z-fl[1]*t;
        const s1=Math.sin(.21*ax+.17*az+t*1.1),c1=Math.cos(.21*ax+.17*az+t*1.1),s2=Math.sin(-.13*ax+.29*az+t*1.4),c2=Math.cos(-.13*ax+.29*az+t*1.4),s3=Math.sin(.4*ax-.1*az+t*1.9),c3=Math.cos(.4*ax-.1*az+t*1.9);
        y=A*(s1*.5+s2*.3+s3*.2)*fade; dx=A*(c1*.5*.21-c2*.3*.13+c3*.2*.4)*fade; dz=A*(c1*.5*.17+c2*.3*.29-c3*.2*.1)*fade; }
      pa[i+1]=y; const nx=-dx,nz=-dz,nl=Math.sqrt(nx*nx+1+nz*nz); na[i]=nx/nl; na[i+1]=1/nl; na[i+2]=nz/nl;
    }
    pg.attributes.position.needsUpdate=true; pg.attributes.normal.needsUpdate=true;
  };
  // ---- 波打ち際の泡 ----
  W.foams=[];
  if(T.foam){ for(let k=0;k<4;k++){ const f=new THREE.Mesh(new THREE.PlaneGeometry(260,T.type==='rock'?1.6:3.2),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.4,depthWrite:false})); f.rotation.x=-Math.PI/2; f.position.y=.06; f.renderOrder=2; grp.add(f); W.foams.push(f); } }
  W.updateFoam=function(t){
    W.foams.forEach((f,k)=>{ const ph=((t/6.5+k/4)%1);
      if(T.type==='beach'){ const sx=0; const sz=T.shore(0)+16-ph*16; f.position.z=sz; f.position.x=0; f.material.opacity=.5*Math.sin(Math.PI*ph); }
      else { f.position.z=T.edge(0)+3-0*ph; f.position.z=T.edge(0)+3+ph*0; f.material.opacity=.3+.2*Math.sin(t*1.2+k); f.position.x=(k-1.5)*10; f.scale.x=.2; f.position.z=T.edge((k-1.5)*10)+3.2+Math.sin(t*1.1+k)*.5; }
    });
  };
  // ---- 街灯の点光源(最寄り3つ) ----

  // ---- ランドマーク(実際の方位・距離に配置) ----
  W.landmarks=[];
  if(G.lm){
    const night=tod===3, hz=new THREE.Color(pal.hor), hr=rnd(hashS(spot.n)+7);
    const tint=(hex,h)=>{ const c=new THREE.Color(hex); if(night) c.multiplyScalar(.3); return c.lerp(hz,h); };
    const place=(bear,dKm)=>{ const dR=dKm*1000, dS=Math.min(dR,1900), sc=dS/dR, az=(bear-FACE+180)*Math.PI/180; return {x:Math.sin(az)*dS,z:-Math.cos(az)*dS,sc,az,hz:clamp(.2+dKm/50,.2,.82)}; };
    const basic=(c,o)=>new THREE.MeshBasicMaterial(Object.assign({color:c,fog:false},o||{}));
    const glow=(pts,col,sz)=>{ if(!night||!pts.length) return; const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3)); const p=new THREE.Points(g,new THREE.PointsMaterial({color:col,size:sz||2,sizeAttenuation:false,fog:false,transparent:true,opacity:.9})); return p; };
    const axisRot=(g,axBear)=>{ const a=(axBear-FACE+180)*Math.PI/180; g.rotation.y=Math.PI/2-a; };
    for(const L of G.lm){ const k=L[0]; const o=new THREE.Group(); let near=false;
      if(k==='mtn'){ const [,b,d,h,rk,snow]=L; const P=place(b,d); const pts=[]; const N=16; const R=rk*1000;
        for(let i=0;i<=N;i++){ const t=i/N; pts.push(new THREE.Vector2(Math.max(.5,R*Math.pow(1-t,1.28)),h*t)); }
        const g=new THREE.LatheGeometry(pts,40); const pa=g.attributes.position, cols=[]; const cs=tint(0xf2f4f8,P.hz*.7), cr=tint(0x4d6a5c,P.hz), cr2=tint(0x6a7a86,P.hz);
        for(let i=0;i<pa.count;i++){ const y=pa.getY(i)/h, a=Math.atan2(pa.getZ(i),pa.getX(i)); const jag=.06*Math.sin(a*7)+.04*Math.sin(a*13+1); const c=(snow&&y>.74+jag)?cs:(y>.5?cr2:cr); cols.push(c.r,c.g,c.b); }
        g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3)); const m=new THREE.Mesh(g,basic(0xffffff,{vertexColors:true})); m.scale.set(P.sc,P.sc,P.sc*.8); m.position.set(P.x,-h*P.sc*.03,P.z); o.add(m); }
      else if(k==='isl'){ const [,b,d,wk,h]=L; const P=place(b,d); const hs=Math.max(h*P.sc,P.x*0+Math.min(d*1000,1900)*.006); const m=new THREE.Mesh(new THREE.SphereGeometry(1,24,10,0,Math.PI*2,0,Math.PI/2),basic(tint(0x3f5c4a,P.hz))); m.scale.set(wk*500*P.sc,hs,wk*300*P.sc); m.rotation.y=P.az; m.position.set(P.x,-.5,P.z); o.add(m); }
      else if(k==='bri'||k==='stay'||k==='arch'){ const [,b,d,lk,th,ax]=L; const P=place(b,d); const len=lk*1000, dk=th*.24, cm=tint(0x9aa4ae,P.hz*.8), cc=tint(0xc8ccd2,P.hz*.8);
        const g=new THREE.Group(); const deck=new THREE.Mesh(new THREE.BoxGeometry(len,Math.max(7,th*.05),Math.max(22,th*.12)),basic(cm)); deck.position.y=dk; g.add(deck);
        const line=(pts)=>{ const geo=new THREE.BufferGeometry().setFromPoints(pts); return new THREE.Line(geo,new THREE.LineBasicMaterial({color:cc,fog:false})); };
        const tw=(x)=>{ const t=new THREE.Mesh(new THREE.BoxGeometry(Math.max(8,th*.045),th,Math.max(14,th*.1)),basic(cm)); t.position.set(x,th/2,0); g.add(t); };
        if(k==='bri'){ const tx=len*.26; tw(-tx); tw(tx); const cab=[]; for(let i=0;i<=24;i++){ const u=i/24, x=-tx+2*tx*u; cab.push(new THREE.Vector3(x,dk*1.6+(th-dk*1.6)*Math.pow(2*u-1,2),0)); } g.add(line(cab));
          const s1=[],s2=[]; for(let i=0;i<=8;i++){ const u=i/8; s1.push(new THREE.Vector3(-len/2+(len/2-tx)*u,dk+4+(th-dk-4)*Math.pow(u,1.6),0)); s2.push(new THREE.Vector3(len/2-(len/2-tx)*u,dk+4+(th-dk-4)*Math.pow(u,1.6),0)); } g.add(line(s1)); g.add(line(s2)); }
        else if(k==='stay'){ const tx=len*.27; tw(-tx); tw(tx); for(const sx of [-1,1]) for(let i=1;i<=7;i++){ const dx=i*len*.032; g.add(line([new THREE.Vector3(sx*tx,th*.93,0),new THREE.Vector3(sx*(tx+dx),dk,0)])); g.add(line([new THREE.Vector3(sx*tx,th*.93,0),new THREE.Vector3(sx*(tx-dx),dk,0)])); } }
        else { const pts=[]; for(let i=0;i<=30;i++){ const u=i/30, x=-len*.5+len*u; const t=Math.abs(2*u-1); const hh=t<.7?th*(1-Math.pow(t/.7,2.2)*.75):th*.25*(1-(t-.7)/.3); pts.push(new THREE.Vector3(x,dk+hh,0)); } g.add(line(pts)); for(let i=0;i<=30;i+=2){ g.add(line([pts[i],new THREE.Vector3(pts[i].x,dk,0)])); } }
        g.scale.set(P.sc,P.sc,P.sc); axisRot(g,ax); g.position.set(P.x,0,P.z); o.add(g);
        if(night){ const lp=[]; for(let i=0;i<=20;i++) lp.push(-len/2+len*i/20,dk+3,0); const gl=glow(lp,0xffd890,2); if(gl){ const gg=new THREE.Group(); gg.add(gl); gg.scale.set(P.sc,P.sc,P.sc); axisRot(gg,ax); gg.position.set(P.x,0,P.z); o.add(gg); } } }
      else if(k==='plant'){ const [,b,d,wk]=L; const P=place(b,d); const g=new THREE.Group(); const lp=[]; const col=tint(0x9a9ea2,P.hz*.6);
        for(let i=0;i<46;i++){ const x=(hr()-.5)*wk*1000, z=(hr()-.5)*260, bw=25+hr()*90, bd=20+hr()*60, bh=8+hr()*34; const m=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,bd),basic(col.clone().multiplyScalar(.85+hr()*.3))); m.position.set(x,bh/2,z); g.add(m); if(hr()<.4) lp.push(x,bh*.7,z+bd/2); }
        for(let i=0;i<6;i++){ const x=(hr()-.5)*wk*900, z=(hr()-.5)*200, ch=70+hr()*70; const m=new THREE.Mesh(new THREE.CylinderGeometry(3,5,ch,8),basic(tint(0xdadada,P.hz*.5))); m.position.set(x,ch/2,z); g.add(m); const top=new THREE.Mesh(new THREE.CylinderGeometry(3.1,3.1,8,8),basic(tint(0xc83a30,P.hz*.5))); top.position.set(x,ch-4,z); g.add(top); lp.push(x,ch+3,z); }
        g.scale.set(P.sc,P.sc,P.sc); g.rotation.y=P.az-Math.PI; g.position.set(P.x,0,P.z); o.add(g); const gl=glow(lp,0xffb060,2.2); if(gl){ const gg=new THREE.Group(); gg.add(gl); gg.scale.set(P.sc,P.sc,P.sc); gg.rotation.y=P.az-Math.PI; gg.position.set(P.x,0,P.z); o.add(gg); } }
      else if(k==='city'){ const [,b,d,wk,hmax]=L; const P=place(b,d); const g=new THREE.Group(); const lp=[]; const n=Math.round(wk*55);
        for(let i=0;i<n;i++){ const x=(hr()-.5)*wk*1000, z=(hr()-.5)*300, bw=18+hr()*45, bh=12+Math.pow(hr(),2.4)*hmax; const m=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,bw*(.7+hr()*.5)),basic(tint(0xa8b0b8,P.hz*.75).multiplyScalar(.8+hr()*.35))); m.position.set(x,bh/2,z); g.add(m); if(bh>40) for(let k2=0;k2<3;k2++) lp.push(x+(hr()-.5)*bw*.8,hr()*bh,z+bw*.4); }
        g.scale.set(P.sc,P.sc,P.sc); g.rotation.y=P.az-Math.PI; g.position.set(P.x,0,P.z); o.add(g); const gl=glow(lp,0xffe0a0,1.8); if(gl){ const gg=new THREE.Group(); gg.add(gl); gg.scale.set(P.sc,P.sc,P.sc); gg.rotation.y=P.az-Math.PI; gg.position.set(P.x,0,P.z); o.add(gg); } }
      else if(k==='tower'){ const [,b,d,h]=L; const P=place(b,d); const g=new THREE.Group(); const col=tint(0xd0d4d8,P.hz*.7);
        const m=new THREE.Mesh(new THREE.CylinderGeometry(h*.012,h*.05,h,8),basic(col)); m.position.y=h/2; g.add(m); const dk=new THREE.Mesh(new THREE.CylinderGeometry(h*.06,h*.06,h*.05,10),basic(col)); dk.position.y=h*.66; g.add(dk); const an=new THREE.Mesh(new THREE.CylinderGeometry(.5,h*.006,h*.18,5),basic(tint(0xc83a30,P.hz*.6))); an.position.y=h*.96; g.add(an);
        g.scale.set(P.sc,P.sc,P.sc); g.position.set(P.x,0,P.z); o.add(g); const gl=glow([P.x,h*P.sc*1.02,P.z],0xff5040,3); if(gl) o.add(gl); }
      else if(k==='rock'){ const [,b,dm,h,wd,tori]=L; const az=(b-FACE+180)*Math.PI/180, x=Math.sin(az)*dm, z=-Math.cos(az)*dm; near=true;
        const m=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshLambertMaterial({color:0x56544c})); m.scale.set(wd/2,h*.7,wd/2*.8); m.position.set(x,h*.25-1,z); m.rotation.y=b; o.add(m);
        const cap=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshLambertMaterial({color:0x4a6a3a})); cap.scale.set(wd/2*.72,h*.28,wd/2*.6); cap.position.set(x,h*.7-.5,z); cap.rotation.y=b; o.add(cap);
        if(tori){ const red=new THREE.MeshLambertMaterial({color:0xc83a30}); const th=Math.max(3,h*.4), tw2=Math.max(2.4,wd*.1); for(const s of [-1,1]){ const p=new THREE.Mesh(new THREE.CylinderGeometry(.18,.2,th,6),red); p.position.set(x+s*tw2/2,h*.8+th/2-.5,z); o.add(p); } const bm=new THREE.Mesh(new THREE.BoxGeometry(tw2+.8,.28,.3),red); bm.position.set(x,h*.8+th-.4,z); o.add(bm); const bm2=new THREE.Mesh(new THREE.BoxGeometry(tw2+.3,.2,.25),red); bm2.position.set(x,h*.8+th*.8,z); o.add(bm2); } }
      else if(k==='lh'){ const [,lx,lz,h,stripe]=L; near=true; const gy=Math.max(T.terrain(lx,lz),W.ground(lx,lz)); const g=new THREE.Group();
        const rb=h*.15, rt=h*.1; const nb=stripe?4:1; for(let i=0;i<nb;i++){ const hh=h/nb; const seg=new THREE.Mesh(new THREE.CylinderGeometry(rb+(rt-rb)*(i+1)/nb,rb+(rt-rb)*i/nb,hh,14),new THREE.MeshLambertMaterial({color:(stripe&&i%2===0)?0x222222:0xf2f0ea})); seg.position.y=hh*i+hh/2; g.add(seg); }
        const gal=new THREE.Mesh(new THREE.CylinderGeometry(rt*1.35,rt*1.35,.35,14),new THREE.MeshLambertMaterial({color:0x333})); gal.position.y=h; g.add(gal);
        const lan=new THREE.Mesh(new THREE.CylinderGeometry(rt*.8,rt*.8,h*.11,12),new THREE.MeshBasicMaterial({color:night?0xfff0b0:0xdfe8f0,fog:false})); lan.position.y=h+h*.07; g.add(lan);
        const dome=new THREE.Mesh(new THREE.ConeGeometry(rt*.95,h*.1,12),new THREE.MeshLambertMaterial({color:0xc83a30})); dome.position.y=h+h*.18; g.add(dome);
        g.position.set(lx,gy,lz); o.add(g); T.solids.push({x0:lx-rb-1,x1:lx+rb+1,z0:lz-rb-1,z1:lz+rb+1}); if(night){ const pl=new THREE.PointLight(0xffe8a0,1.3,60,1.5); pl.position.set(lx,gy+h+2,lz); o.add(pl); } }
      grp.add(o); W.landmarks.push(o);
    }
  }
  W.lampLights=[]; if(pal.lamps){ for(let i=0;i<3;i++){ const l=new THREE.PointLight(0xffe0a0,1.1,34,1.6); grp.add(l); W.lampLights.push(l); } }
  W.lamps=lamps;
  W.updateLamps=function(p){ if(!W.lampLights.length) return; const s=lamps.slice().sort((a,b)=>a.distanceToSquared(p)-b.distanceToSquared(p)); for(let i=0;i<3;i++){ if(s[i]) W.lampLights[i].position.copy(s[i]); } };
  W.update=function(t,cam){
    W.updateWater(cam.x,cam.z,t); W.updateFoam(t);
    W.sky.position.copy(cam); W.sunDisc.position.copy(cam).addScaledVector(W.sunDir,2200); W.sunDisc.lookAt(cam);
    if(W.stars) W.stars.position.copy(cam);
    W.clouds.forEach((c,i)=>{ c.position.x+=0.4*(1+i%3)*.016; if(c.position.x>1500) c.position.x=-1500; });
    W.updateLamps(cam);
  };
  W.dispose=function(){ scene.remove(grp); scene.remove(wgrp); scene.remove(W.sky); scene.remove(W.sunDisc); if(W.stars) scene.remove(W.stars); W.clouds.forEach(c=>scene.remove(c)); scene.remove(W.deepFloor);
    grp.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); };
  return W;
}
root.buildWorld=buildWorld;
root.TOD_PAL=TOD_PAL;
})(window);
