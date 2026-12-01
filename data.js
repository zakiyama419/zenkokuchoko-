'use strict';
/* ====== データ: 都道府県・釣り場・魚種・仕掛け・リール ====== */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;

const ZONES={hok:'北海道',toh:'東北太平洋',jn:'日本海北部',jc:'日本海中部',jw:'日本海西部',kan:'関東',tok:'東海',kuro:'黒潮',set:'瀬戸内',kyu:'九州',oki:'沖縄',inl:'内陸'};
const SPOT_TYPES={
  j:{n:'堤防',h:2.4,desc:'足場が高く、沖までまっすぐ歩ける。大物はタモ入れ。'},
  b:{n:'浜',h:0,desc:'遠投してカケアガリを狙う。取り込みはずり上げ。'},
  i:{n:'磯',h:3.2,desc:'荒々しい岩場。根魚も回遊魚も一級ポイント。'},
  h:{n:'漁港',h:1.8,desc:'波が穏やかで足場もよい。小物から大物まで。'},
  e:{n:'河口',h:1.2,desc:'汽水域の小さな桟橋。潮が動くと魚が差してくる。'},
  r:{n:'渓流',h:0.3,desc:'澄んだ浅い流れ。軽いルアーやエサで狙う。'}
};
const REGION_ORDER=['北海道','東北','関東','中部','近畿','中国','四国','九州・沖縄'];
// s: 名前:種別[:f=淡水 / ゾーン略号]
const PREFS=[
 {n:'北海道',g:'北海道',z:'hok',tm:10,ta:8,s:'小樽 手宮の堤防:j|石狩 浜益の砂浜:b|積丹 神威岬の磯:i|函館 漁港:h|苫小牧 勇払の河口:e|札幌 豊平川の渓流:r'},
 {n:'青森',g:'東北',z:'toh',tm:11.5,ta:8.5,s:'八戸 館鼻の堤防:j|三沢の砂浜:b|竜飛岬の磯:i:jn|夏泊の漁港:h|奥入瀬の渓流:r'},
 {n:'岩手',g:'東北',z:'toh',tm:12.5,ta:8,s:'宮古 閉伊川河口の堤防:j|陸前高田 高田松原の浜:b|釜石 湾の磯:i|大船渡 漁港:h|遠野 猿ヶ石川の渓流:r'},
 {n:'宮城',g:'東北',z:'toh',tm:14,ta:8.5,s:'塩釜港の堤防:j|仙台 荒浜の砂浜:b|気仙沼 大島の磯:i|石巻 漁港:h|名取川の河口:e'},
 {n:'秋田',g:'東北',z:'jn',tm:14.5,ta:8.5,s:'船川港の堤防:j|象潟の砂浜:b|男鹿 入道崎の磯:i|岩館漁港:h|雄物川の河口:e'},
 {n:'山形',g:'東北',z:'jn',tm:14.5,ta:8.5,s:'酒田港の堤防:j|由良海岸の砂浜:b|鼠ヶ関の磯:i|加茂漁港:h|最上川の渓流:r'},
 {n:'福島',g:'東北',z:'toh',tm:15,ta:8,s:'小名浜港の堤防:j|四倉海岸の砂浜:b|勿来の磯:i|松川浦の漁港:h|只見川の渓流:r'},
 {n:'茨城',g:'関東',z:'kan',tm:17.5,ta:7,s:'大洗港の堤防:j|波崎の砂浜:b|日立 河原子の磯:i|那珂湊の漁港:h|利根川の河口:e'},
 {n:'栃木',g:'関東',z:'inl',tm:11,ta:8,s:'中禅寺湖 湖岸の堤防:j|中禅寺湖 菖蒲ヶ浜:b|鬼怒川の渓流:r|那珂川の河原:b'},
 {n:'群馬',g:'関東',z:'inl',tm:12,ta:8.5,s:'榛名湖 湖畔の堤防:j|赤城 大沼の湖畔:b|利根川上流の渓流:r|吾妻川の渓流:r'},
 {n:'埼玉',g:'関東',z:'inl',tm:15,ta:9,s:'彩湖の堤防:j|荒川 河川敷の水辺:b|秩父 荒川上流の渓流:r|入間川の河原:b'},
 {n:'千葉',g:'関東',z:'kan',tm:19.5,ta:6.5,s:'富津岬の堤防:j|九十九里の砂浜:b|銚子 犬吠埼の磯:i|勝浦の漁港:h|江戸川の河口:e|養老渓谷の渓流:r'},
 {n:'東京',g:'関東',z:'kan',tm:20,ta:6.5,s:'若洲海浜公園の堤防:j|お台場の砂浜:b|江戸川の河口:e|葛西の漁港:h|奥多摩 多摩川の渓流:r'},
 {n:'神奈川',g:'関東',z:'kan',tm:20.5,ta:6,s:'大黒海づり施設の堤防:j|湘南 平塚の砂浜:b|三浦 城ヶ島の磯:i|横須賀 走水漁港:h|相模川の河口:e'},
 {n:'新潟',g:'中部',z:'jn',tm:15.5,ta:8.5,s:'寺泊港の堤防:j|柏崎 鯨波の砂浜:b|佐渡 外海府の磯:i|直江津の漁港:h|信濃川の河口:e|魚野川の渓流:r'},
 {n:'富山',g:'中部',z:'jc',tm:16.5,ta:8.5,s:'氷見の堤防:j|入善 黒部の砂浜:b|雨晴海岸の磯:i|岩瀬の漁港:h|宇奈月の渓流:r'},
 {n:'石川',g:'中部',z:'jc',tm:16.5,ta:8.5,s:'輪島港の堤防:j|千里浜の砂浜:b|能登 外浦の磯:i|七尾の漁港:h|手取川の渓流:r'},
 {n:'福井',g:'中部',z:'jc',tm:17,ta:8,s:'敦賀港の堤防:j|三国の砂浜:b|越前の磯:i|小浜の漁港:h|九頭竜川の渓流:r'},
 {n:'山梨',g:'中部',z:'inl',tm:11,ta:9,s:'河口湖 湖畔の堤防:j|山中湖 平野の湖畔:b|笛吹川の渓流:r|富士川上流の河原:b'},
 {n:'長野',g:'中部',z:'inl',tm:9,ta:9,s:'諏訪湖の堤防:j|木崎湖の湖畔:b|野尻湖の桟橋:j|千曲川の河原:b|上高地 梓川の渓流:r'},
 {n:'岐阜',g:'中部',z:'inl',tm:13,ta:9,s:'木曽川 犬山の堤防:j|長良川 岐阜の河原:b|郡上 吉田川の渓流:r|飛騨 宮川の渓流:r'},
 {n:'静岡',g:'中部',z:'tok',tm:20,ta:6,s:'御前崎の堤防:j|遠州 中田島の砂浜:b|西伊豆 堂ヶ島の磯:i:kuro|浜名湖 舞阪漁港:h|大井川の渓流:r'},
 {n:'愛知',g:'中部',z:'tok',tm:20,ta:6.5,s:'知多 師崎の堤防:j|渥美 伊良湖の砂浜:b|蒲郡の漁港:h|名古屋港の堤防:j|矢作川の河口:e'},
 {n:'三重',g:'近畿',z:'tok',tm:20.5,ta:6,s:'四日市港の堤防:j|伊勢 二見の砂浜:b|志摩 大王崎の磯:i:kuro|鳥羽の漁港:h|宮川の渓流:r'},
 {n:'滋賀',g:'近畿',z:'inl',tm:14,ta:8.5,s:'琵琶湖 長浜の堤防:j|琵琶湖 近江舞子の浜:b|琵琶湖 彦根の漁港:h|安曇川の渓流:r'},
 {n:'京都',g:'近畿',z:'jc',tm:17.5,ta:7.5,s:'舞鶴港の堤防:j|天橋立の砂浜:b|経ヶ岬の磯:i|伊根の漁港:h|鴨川上流の渓流:r'},
 {n:'大阪',g:'近畿',z:'set',tm:19,ta:7.5,s:'大阪南港の堤防:j|泉南 りんくうの砂浜:b|岸和田の地磯:i|深日の漁港:h|淀川の河口:e'},
 {n:'兵庫',g:'近畿',z:'set',tm:18.5,ta:7.5,s:'垂水の堤防:j|須磨海岸の砂浜:b|淡路 岩屋の磯:i|明石の漁港:h|竹野の砂浜:b:jc|円山川の渓流:r'},
 {n:'奈良',g:'近畿',z:'inl',tm:12,ta:9,s:'津風呂湖の堤防:j|大和川の河原:b|吉野川の渓流:r|天川 天ノ川の渓流:r'},
 {n:'和歌山',g:'近畿',z:'kuro',tm:21.5,ta:5.5,s:'加太港の堤防:j|白浜の砂浜:b|串本の磯:i|田辺の漁港:h|熊野川の渓流:r'},
 {n:'鳥取',g:'中国',z:'jw',tm:17,ta:7.5,s:'境港の堤防:j|浦富海岸の砂浜:b|賀露の漁港:h|網代の磯:i|千代川の渓流:r'},
 {n:'島根',g:'中国',z:'jw',tm:17.5,ta:7.5,s:'浜田港の堤防:j|稲佐の浜:b|隠岐 西ノ島の磯:i|恵曇の漁港:h|斐伊川の河口:e'},
 {n:'岡山',g:'中国',z:'set',tm:18.5,ta:8,s:'牛窓の堤防:j|玉野 渋川の砂浜:b|笠岡 神島の磯:i|下津井の漁港:h|旭川の河口:e'},
 {n:'広島',g:'中国',z:'set',tm:18.5,ta:7.5,s:'呉港の堤防:j|大野の砂浜:b|尾道 向島の磯:i|江田島の漁港:h|太田川の渓流:r'},
 {n:'山口',g:'中国',z:'jw',tm:18,ta:7.5,s:'下関 響灘の堤防:j|周南 光の砂浜:b:set|萩 見島の磯:i|仙崎の漁港:h|錦川の渓流:r'},
 {n:'徳島',g:'四国',z:'set',tm:20,ta:6.5,s:'鳴門の堤防:j|牟岐の砂浜:b:kuro|海陽の磯:i:kuro|小松島の漁港:h|吉野川の河口:e'},
 {n:'香川',g:'四国',z:'set',tm:18.5,ta:8,s:'高松港の堤防:j|津田の松原の砂浜:b|直島の磯:i|小豆島の漁港:h|土器川の渓流:r'},
 {n:'愛媛',g:'四国',z:'set',tm:19.5,ta:7,s:'今治の堤防:j|松山 梅津寺の砂浜:b|宇和島の磯:i:kuro|八幡浜の漁港:h:kuro|石鎚の渓流:r'},
 {n:'高知',g:'四国',z:'kuro',tm:22,ta:5.5,s:'室戸の堤防:j|桂浜の砂浜:b|足摺岬の磯:i|土佐の漁港:h|仁淀川の河口:e|四万十川の渓流:r'},
 {n:'福岡',g:'九州・沖縄',z:'kyu',tm:19,ta:8,s:'博多港の堤防:j|海の中道の砂浜:b|糸島の磯:i|若松の漁港:h|筑後川の河口:e'},
 {n:'佐賀',g:'九州・沖縄',z:'kyu',tm:19.5,ta:7.5,s:'唐津の堤防:j|虹の松原の砂浜:b|七ツ釜の磯:i|呼子の漁港:h|嘉瀬川の渓流:r'},
 {n:'長崎',g:'九州・沖縄',z:'kyu',tm:20,ta:7,s:'長崎港の堤防:j|五島 高浜の砂浜:b|壱岐の磯:i|佐世保の漁港:h|本明川の河口:e'},
 {n:'熊本',g:'九州・沖縄',z:'kyu',tm:20.5,ta:7,s:'天草 本渡の堤防:j|天草 下田の砂浜:b|牛深の磯:i|宇土の漁港:h|球磨川の渓流:r'},
 {n:'大分',g:'九州・沖縄',z:'kyu',tm:19.5,ta:7,s:'佐賀関の堤防:j|別府の砂浜:b|豊後水道の磯:i|国東の漁港:h|大野川の渓流:r'},
 {n:'宮崎',g:'九州・沖縄',z:'kuro',tm:22,ta:5.5,s:'日南の堤防:j|青島の砂浜:b|都井岬の磯:i|油津の漁港:h|大淀川の河口:e'},
 {n:'鹿児島',g:'九州・沖縄',z:'kyu',tm:22,ta:6,s:'桜島 鹿児島港の堤防:j|吹上浜の砂浜:b|屋久島の磯:i:kuro|枕崎の漁港:h:kuro|川内川の渓流:r'},
 {n:'沖縄',g:'九州・沖縄',z:'oki',tm:25.5,ta:3,s:'那覇港の堤防:j|瀬底の砂浜:b|宮古島の磯:i|糸満の漁港:h|石垣 名蔵の河口:e'}
];
PREFS.forEach(p=>{
  p.spots=p.s.split('|').map(s=>{
    const a=s.split(':'); const o={n:a[0],t:a[1],w:'s',z:p.z,pref:p.n};
    for(let k=2;k<a.length;k++){ if(a[k]==='f')o.w='f'; else o.z=a[k]; }
    if(o.t==='r'||p.z==='inl')o.w='f';
    if(o.w==='f'&&o.z!=='inl')o.z=p.z;
    return o;
  });
});

const TODS=[{n:'朝まずめ',ic:'🌅'},{n:'日中',ic:'☀️'},{n:'夕まずめ',ic:'🌇'},{n:'夜',ic:'🌙'}];

function waterTemp(pref,spot,month){
  const ph=2*Math.PI*(month-8.3)/12;
  let t=pref.tm+pref.ta*Math.cos(ph);
  if(spot.t==='r')t-=3.5; else if(spot.w==='f')t+=0.5;
  return Math.round(t*10)/10;
}

/* ---- リール ---- */
const REELS={
  spin:{n:'スピニングリール',sub:'投げやすく軽いリグも得意。バックラッシュなし。',perPress:0.33,power:1.0,acc:3.0,dragMax:0.6,ratio:'5.2:1'},
  bait:{n:'ベイトリール',sub:'巻取りが速く力強い。重いリグ向き。飛行中に↓でサミング必須。',perPress:0.42,power:1.25,acc:1.6,dragMax:0.8,ratio:'7.3:1'}
};
/* ---- 仕掛け ---- */
const RIGS={
  sabiki:{n:'サビキ',sub:'コマセで小型回遊魚を寄せる。シャクリ(Space)が効く。',kind:'bait',wt:[15,25,35],sz:0.85,ic:'🎣'},
  nage:{n:'ちょい投げ',sub:'天秤+イソメ。底をゆっくりズル引き。',kind:'bait',wt:[10,20,30],sz:0.95,ic:'⚓'},
  float:{n:'ウキフカセ',sub:'オキアミを漂わせる。置き竿でじっと待つ。',kind:'bait',wt:[2,4,8],sz:1.0,ic:'🔴'},
  bottom:{n:'胴付き・穴釣り',sub:'足元の根や消波ブロック際を狙う。',kind:'bait',wt:[5,10,20],sz:0.9,ic:'🪨'},
  live:{n:'泳がせ',sub:'生きたアジを泳がせて大型魚を待つ。',kind:'bait',wt:[8,15,25],sz:1.3,ic:'🐟'},
  minnow:{n:'ミノー',sub:'ただ巻きが基本。スズキ・青物・ヒラメ。',kind:'lure',wt:[8,14,22],sz:1.05,sp:1.0,ic:'🐠'},
  jig:{n:'メタルジグ',sub:'遠投して速く巻く。青物の定番。',kind:'lure',wt:[15,30,50],sz:1.15,sp:2.0,ic:'🥄'},
  worm:{n:'ワーム(ジグヘッド)',sub:'軽量でゆっくり。メバル・アジ・根魚。',kind:'lure',wt:[1.5,4,10],sz:0.95,sp:0.6,ic:'🪱'},
  popper:{n:'ポッパー',sub:'水面でパシャパシャ。Spaceで水を噛ませる。',kind:'lure',wt:[10,20,35],sz:1.15,sp:0.8,ic:'💦'},
  spoon:{n:'スプーン',sub:'軽量で釣れるルアー。渓流・湖の定番。',kind:'lure',wt:[2,5,10],sz:1.0,sp:1.0,ic:'🥄'}
};
const LINES=[
  {n:'ライト 6lb',kg:2.7,fine:1.25,cast:1.05},
  {n:'標準 12lb',kg:5.4,fine:1.0,cast:1.0},
  {n:'ヘビー 25lb',kg:11.3,fine:0.7,cast:0.96},
  {n:'極太 50lb',kg:22.7,fine:0.45,cast:0.9}
];
function castFactor(reel,wt){
  if(reel==='spin') return wt<2?0.45:wt<4?0.62:wt<7?0.78:wt<12?0.9:wt<=45?1:0.95;
  return wt<5?0.42:wt<8?0.62:wt<12?0.84:wt<=60?1.05:1.0;
}
function needThumb(reel,wt,power){ return reel==='bait' && (wt<10 || power>0.6); }

/* ---- 魚種 ---- */
const SPECIES=[];
const A='hok toh jn jc jw kan tok kuro set kyu', J='toh jn jc jw kan tok kuro set kyu', WM='jc jw kan tok kuro set kyu', C='kan tok kuro set kyu';
function S(o){
  const d={w:'s',z:'*',ty:'jhbie',t:[10,20,30],a:[.7,.7,.7,.7],d:[3,50],r:.5,rg:{},f:{pw:1,spd:1.5,st:1,k:'run'},hk:.2,mo:null,nm:null};
  const s=Object.assign(d,o);
  s.zs=s.z==='*'?null:s.z.split(' ');
  s.fine=clamp(1-s.L[1]/60,0,0.85);
  SPECIES.push(s); return s;
}
// ---- 回遊魚・小物 ----
S({id:'aji',n:'マアジ',sci:'Trachurus japonicus',z:J,ty:'jhbi',t:[12,21,28],L:[10,22,40],c:.0125,a:[.9,.5,1,.7],rg:{sabiki:1,worm:.7,float:.35,bottom:.2,minnow:.1},d:[3,40],r:1.0,f:{pw:.9,spd:1.8,st:.7,k:'head'},hk:.25,nm:[[13,'豆アジ'],[20,'小アジ'],[999,'アジ']],
 txt:'堤防釣りの主役。群れで回遊し、夕まずめと夜に活性が上がる。',lk:{b:'fusi',col:['#4b7482','#9fbcc4','#f3f3ee'],pat:[['lat','#d6b84a'],['scute','#c9a93e'],['gill','#1c2428']],dorsal:[[.31,.47,.1,.25],[.52,.68,.055,.3]],anal:[[.6,.8,.05,.3]],tail:['fork',.2],pect:[.25,.1],pelv:[.27,.06],eye:.026}});
S({id:'iwashi',n:'マイワシ',sci:'Sardinops melanostictus',z:A,ty:'jhb',t:[12,19,26],L:[8,14,24],c:.009,a:[1,.6,1,.3],rg:{sabiki:1,float:.2},d:[3,45],r:1.1,f:{pw:.5,spd:1.2,st:.5,k:'head'},hk:.35,nm:[[10,'カタクチイワシ'],[999,'マイワシ']],
 txt:'青物に追われる小魚。体側の黒点が目印。サビキで鈴なりに。',lk:{b:'fusi',h:.19,col:['#2e4a74','#b8cad8','#f5f8f9'],pat:[['spots','#1e2a3c',7,.007,.011,.36,.4,.3,.75,1]],dorsal:[[.4,.55,.08,.3]],anal:[[.65,.78,.04,.3]],tail:['fork',.2],pect:[.24,.07],pelv:[.45,.04],eye:.03}});
S({id:'saba',n:'マサバ',sci:'Scomber japonicus',z:A,ty:'jhbi',t:[14,21,27],L:[18,30,55],c:.0105,a:[1,.6,1,.5],rg:{sabiki:.9,jig:.8,minnow:.4,float:.1,worm:.2},d:[5,60],r:.8,f:{pw:1.1,spd:2.3,st:.8,k:'run'},hk:.25,
 txt:'背の波模様と青緑の輝き。引きが鋭く、足が早いので釣ったらすぐ〆る。',lk:{b:'torp',col:['#2a5f78','#b5c6c0','#f1efe4'],pat:[['bars','#14303c',16,.9,0,.45,.2,.97,.35]],dorsal:[[.3,.42,.09,.3],[.52,.6,.05,.3]],anal:[[.62,.74,.04,.3]],tail:['fork',.22],pect:[.24,.07],pelv:[.3,.05],eye:.024,finlets:[.66,.9,5,.03]}});
S({id:'kisu',n:'シロギス',sci:'Sillago japonica',z:J,ty:'bhe',t:[15,23,29],L:[12,20,30],c:.0088,a:[.8,1,.9,.3],rg:{nage:1,bottom:.5,sabiki:.15,worm:.15},d:[15,80],r:.9,f:{pw:.7,spd:1.4,st:.6,k:'head'},hk:.4,
 txt:'砂浜の女王。ブルブルッと震える引きが楽しい。夏の投げ釣りの定番。',lk:{b:'slim',col:['#cdb98c','#ecdfc0','#fffdf4'],pat:[['speck','#a08c5c',60],['stripe','#bfae80',.3,.04,.1,.95,.5]],dorsal:[[.3,.42,.06,.3],[.5,.72,.045,.4]],anal:[[.52,.74,.04,.4]],tail:['fork',.15],pect:[.23,.06],pelv:[.27,.04],eye:.024}});
S({id:'ishimochi',n:'シログチ(イシモチ)',sci:'Pennahia argentata',z:'kan tok set kyu jw',ty:'bhj',t:[13,21,27],L:[18,28,40],c:.0105,a:[.5,.4,.9,1],rg:{nage:.9,bottom:.5,worm:.1},d:[10,60],r:.5,f:{pw:.9,spd:1.1,st:.8,k:'dead'},hk:.3,
 txt:'ググッと鳴く魚。夕方から夜の投げ釣りで、浜や堤防の底から。',lk:{b:'fusi',h:.24,col:['#98a39d','#c9cfc9','#eef0ec'],pat:[['gill','#555']],dorsal:[[.3,.5,.1,.25],[.55,.72,.06,.4]],anal:[[.62,.76,.05,.3]],tail:['trunc',.14],pect:[.24,.07],pelv:[.3,.05],eye:.03}});
S({id:'ankou_sakana',n:'ウミタナゴ',sci:'Ditrema temminckii',z:A,ty:'jhi',t:[8,16,24],L:[10,17,25],c:.027,a:[.8,.6,.8,.3],rg:{float:1,sabiki:.6,worm:.3,bottom:.2},d:[2,25],r:.6,f:{pw:.7,spd:1,st:.6,k:'head'},hk:.25,
 txt:'卵ではなく仔魚を産む胎生魚。堤防の足元で小さなアタリが続く。',lk:{b:'deep',h:.3,col:['#586a6e','#a5b3b0','#e1e6e3'],pat:[['stripe','#8a9a98',.45,.03,.2,.9,.5]],dorsal:[[.25,.75,.1,.3]],anal:[[.5,.8,.07,.4]],tail:['fork',.18],pect:[.25,.09],pelv:[.32,.06],eye:.035}});
// ---- 根魚 ----
S({id:'kasago',n:'カサゴ',sci:'Sebastiscus marmoratus',z:J,ty:'jhie',t:[10,17,26],L:[12,20,35],c:.028,a:[.5,.4,.8,1],rg:{bottom:1,worm:.8,nage:.3,float:.1},d:[1,18],r:.9,f:{pw:1.0,spd:.9,st:.8,k:'dive'},hk:.2,
 txt:'ごつごつした頭と鋭いトゲ。消波ブロックの穴に潜む。味噌汁が絶品。',lk:{b:'stock',col:['#8a3e2e','#b55a3e','#e8c9ab'],pat:[['spots','#5a2318',14,.02,.05,.05,.6,.15,.9,.7],['spots','#e0b090',10,.015,.03,.1,.6,.3,.9,.6]],dorsal:[[.2,.74,.11,.4]],anal:[[.62,.76,.06,.3]],tail:['round',.2],pect:[.24,.16],pelv:[.3,.06],eye:.04,mouth:1.6,spiny:true}});
S({id:'mebaru',n:'メバル',sci:'Sebastes inermis',z:A,ty:'jhi',t:[8,14,20],L:[12,20,32],c:.0225,a:[.5,.2,.9,1],rg:{worm:1,float:.7,bottom:.4,sabiki:.3,minnow:.3},d:[3,28],r:.8,f:{pw:.9,spd:1,st:.8,k:'dive'},hk:.25,
 txt:'大きな目の夜の住人。冬から春、常夜灯の下の軽いワームで。',lk:{b:'stock',h:.26,col:['#3a4630','#706c44','#cdc7aa'],pat:[['bars','#2a3024',4,.6,0,.5,.25,.8,.3]],dorsal:[[.24,.62,.1,.3]],anal:[[.62,.76,.06,.3]],tail:['round',.2],pect:[.24,.14],pelv:[.3,.06],eye:.05}});
S({id:'ainame',n:'アイナメ',sci:'Hexagrammos otakii',z:'hok toh jn jc kan',ty:'ijh',t:[6,13,20],L:[20,32,55],c:.0155,a:[.6,.5,.7,.8],rg:{worm:.9,bottom:1,minnow:.2},d:[2,25],r:.6,f:{pw:1.1,spd:1,st:1,k:'dive'},hk:.2,
 txt:'岩礁帯のハンター。ねっとりした粘りのある引きで根に潜る。',lk:{b:'stock',h:.22,col:['#6f6128','#9b8838','#d8cfa3'],pat:[['spots','#4e4318',16,.02,.04,.1,.6,.1,.95,.5]],dorsal:[[.2,.8,.09,.5]],anal:[[.55,.8,.06,.4]],tail:['round',.17],pect:[.24,.13],pelv:[.3,.05],eye:.03,lat2:true}});
S({id:'hokke',n:'ホッケ',sci:'Pleurogrammus azonus',z:'hok toh jn',ty:'jhi',t:[5,11,17],L:[20,32,50],c:.0105,a:[1,.5,1,.6],rg:{sabiki:.8,jig:.8,worm:.5,float:.4},d:[5,50],r:.8,f:{pw:1,spd:1.7,st:.9,k:'run'},hk:.25,
 txt:'北の海の定番。群れで岸に寄る。脂ののった身は干物でも抜群。',lk:{b:'fusi',h:.2,col:['#6b6c4a','#9a9a76','#e7e4cf'],pat:[['bars','#3b3b28',6,.8,0,.6,.25,.95,.3]],dorsal:[[.25,.75,.09,.4]],anal:[[.55,.8,.06,.4]],tail:['trunc',.17],pect:[.24,.1],pelv:[.3,.06],eye:.026}});
S({id:'mahata',n:'キジハタ・ミーバイ類',sci:'Epinephelus akaara',z:'oki kuro kyu',ty:'ijh',t:[20,26,31],L:[20,32,60],c:.0235,a:[.5,.4,.8,1],rg:{bottom:1,worm:.8,minnow:.4,live:.8,float:.2},d:[2,25],r:.45,f:{pw:1.7,spd:1.5,st:1.2,k:'dive'},hk:.15,
 txt:'岩穴に潜むハタ類。掛けたら一気に根へ突っ込む。力勝負。',lk:{b:'stock',h:.28,col:['#b8523f','#c97055','#e7cdb8'],pat:[['spots','#e34a30',40,.008,.016,.05,.8,.1,.95,.9]],dorsal:[[.22,.7,.1,.4]],anal:[[.65,.8,.07,.3]],tail:['round',.2],pect:[.25,.13],pelv:[.3,.06],eye:.03}});
// ---- 底物・フラット ----
S({id:'karei',n:'マコガレイ',sci:'Pseudopleuronectes yokohamae',z:'hok toh jn jc kan tok set jw kyu',ty:'bhe',t:[6,13,22],L:[20,32,50],c:.017,a:[.6,.6,.8,.9],rg:{nage:1,bottom:.7},d:[20,70],r:.6,f:{pw:.9,spd:.8,st:1,k:'dead'},hk:.3,
 txt:'有眼側は茶褐色。冬から春の投げ釣りで、ズシッとした重い引き。',lk:{b:'flat',h:.06,wr:7.4,pk:.42,hs:.52,pd:.14,ts:.85,mouth:.6,col:['#7a6a4a','#8a7757','#f1ede3'],pat:[['spots','#d8a04a',12,.012,.03,.1,.9,.1,.9,.7],['spots','#4a3d27',24,.006,.014,.1,.9,.1,.9,.6]],dorsal:[[.1,.95,.032,.5]],anal:[[.28,.95,.03,.5]],tail:['round',.12],pect:[.22,.05],pelv:[.3,.03],eye:.02,flat:true}});
S({id:'hirame',n:'ヒラメ',sci:'Paralichthys olivaceus',z:A,ty:'bhje',t:[8,16,25],L:[30,52,90],c:.0105,a:[1,.4,.9,.6],rg:{live:1,minnow:.8,jig:.5,worm:.6},d:[15,70],r:.4,f:{pw:1.1,spd:1.3,st:1.1,k:'dead'},hk:.25,nm:[[60,'ソゲ'],[999,'ヒラメ']],
 txt:'砂に潜み、獲物を待ち伏せる。口が大きく、左側に両目がある。',lk:{b:'flat',h:.06,wr:6.2,pk:.42,hs:.52,pd:.14,ts:.85,col:['#6e6048','#8a7b5c','#f7f5ee'],pat:[['spots','#e8e0c4',22,.01,.025,.1,.9,.1,.9,.8],['spots','#3a2e1c',30,.006,.012,.1,.9,.1,.9,.6]],dorsal:[[.07,.95,.032,.5]],anal:[[.27,.95,.03,.5]],tail:['round',.13],pect:[.22,.05],pelv:[.3,.03],eye:.022,mouth:1.5,flat:true}});
S({id:'magochi',n:'マゴチ',sci:'Platycephalus sp.',z:J,ty:'bhje',t:[18,25,30],L:[30,50,75],c:.0065,a:[.9,.6,.8,.4],rg:{minnow:.6,worm:.6,live:.9,nage:.3},d:[10,60],r:.4,f:{pw:1,spd:1.1,st:1,k:'dead'},hk:.25,
 txt:'ひらべったい頭の底魚。夏の浜や河口で、ルアーを追って食う。',lk:{b:'flat',h:.055,wr:3.6,pk:.26,hs:.5,pd:.1,ts:1.3,col:['#7d6d4a','#9a8a62','#f3efe2'],pat:[['spots','#4a3f26',46,.005,.012,.08,.95,.1,.95,.75]],dorsal:[[.22,.42,.05,.3],[.5,.78,.04,.35]],anal:[[.52,.8,.032,.4]],tail:['round',.13,'#6a5a38'],pect:[.22,.1],eye:.02,mouth:1.5,flat:true,cot:true}});
S({id:'anago',n:'マアナゴ',sci:'Conger myriaster',z:'kan tok set kyu jw',ty:'jhe',t:[14,22,28],L:[40,55,90],c:.0012,a:[0,0,.5,1],rg:{nage:1,bottom:.8},d:[10,50],r:.4,f:{pw:.9,spd:1,st:.8,k:'dead'},hk:.2,
 txt:'夜の海底を這う細長い魚。体側の白い点列が目印。ぬるぬるに注意。',lk:{b:'eel',h:.052,pk:.2,hs:.55,pd:.05,ts:1.15,col:['#8a7b5c','#aa9b7c','#e9e4d0'],pat:[['spots','#f5f1e0',26,.004,.006,.4,.46,.15,.95,1]],dorsal:[[.14,.98,.011,.5]],anal:[[.34,.98,.009,.5]],tail:['point',.03],pect:[.15,.035],eye:.011,mouth:1.4}});
// ---- 沿岸フィッシュ ----
S({id:'suzuki',n:'スズキ',sci:'Lateolabrax japonicus',z:A,ty:'jhbie',t:[10,21,29],L:[25,60,100],c:.0085,a:[1,.4,1,.9],rg:{minnow:1,worm:.6,jig:.4,live:.8,popper:.45,float:.2,bottom:.2},d:[5,45],r:.7,f:{pw:1.1,spd:2.0,st:.9,k:'jump'},hk:.4,nm:[[30,'セイゴ'],[60,'フッコ'],[999,'スズキ']],
 txt:'シーバスの名で人気。エラ洗いで針を外そうとジャンプする。',lk:{b:'fusi',col:['#5a6b74','#bfc9c9','#f3f4f1'],pat:[['speck','#2a3238',45],['gill','#2a3238']],dorsal:[[.3,.46,.09,.3],[.5,.64,.07,.4]],anal:[[.62,.76,.05,.3]],tail:['fork',.2],pect:[.24,.1],pelv:[.3,.06],mouth:1.6,eye:.024}});
S({id:'kurodai',n:'クロダイ(チヌ)',sci:'Acanthopagrus schlegelii',z:J,ty:'jhie',t:[12,22,29],L:[20,35,60],c:.0215,a:[.8,.6,1,.7],rg:{float:1,bottom:.6,minnow:.1,worm:.3,popper:.15},d:[3,35],r:.6,f:{pw:1.3,spd:1.5,st:1.1,k:'dive'},hk:.2,nm:[[25,'カイズ'],[999,'クロダイ']],
 txt:'銀黒い体の堤防の人気魚。警戒心が強く、強烈に突っ込む。',lk:{b:'deep',col:['#2f3b44','#69767f','#cfd4d2'],pat:[['bars','#232c33',6,.35,0,.5,.3,.9,.3],['lat','#8a959c']],dorsal:[[.25,.7,.12,.35]],anal:[[.58,.76,.07,.3]],tail:['fork',.2],pect:[.25,.14],pelv:[.32,.08],eye:.026}});
S({id:'mejina',n:'メジナ(グレ)',sci:'Girella punctata',z:J,ty:'ihj',t:[13,20,27],L:[20,32,55],c:.0195,a:[.9,.6,.9,.3],rg:{float:1,bottom:.1},d:[8,35],r:.6,f:{pw:1.5,spd:1.8,st:1.1,k:'dive'},hk:.2,
 txt:'磯釣りの花形。青みがかった黒い体。掛けると一気に根に突っ込む。',lk:{b:'deep',h:.34,col:['#2d4850','#586f74','#c0c7c3'],pat:[['speck','#2a3a40',30]],dorsal:[[.25,.72,.1,.35]],anal:[[.58,.76,.07,.3]],tail:['fork',.2],pect:[.25,.13],pelv:[.32,.07],eye:.03,eyeCol:'#3a6aa0'}});
S({id:'madai',n:'マダイ',sci:'Pagrus major',z:'toh jc jw kan tok kuro set kyu',ty:'ijhb',t:[13,20,26],L:[18,38,90],c:.0225,a:[.9,.5,.9,.4],rg:{float:.8,jig:.8,worm:.5,bottom:.6,live:.4,sabiki:.2},d:[10,60],r:.3,f:{pw:1.5,spd:1.7,st:1.1,k:'dive'},hk:.2,nm:[[25,'チャリコ'],[999,'マダイ']],
 txt:'魚の王様。桜色の体に青い小斑点。「鯛の三段引き」で知られる。',lk:{b:'deep',h:.38,col:['#d46a68','#e9a09a','#f7e6e0'],pat:[['spots','#3aa0d8',26,.005,.009,.08,.45,.15,.9,.9]],dorsal:[[.24,.72,.11,.3]],anal:[[.58,.76,.08,.3]],tail:['fork',.22,'#e04a50'],pect:[.25,.13],pelv:[.32,.08],eye:.03}});
S({id:'isaki',n:'イサキ',sci:'Parapristipoma trilineatum',z:'jc jw tok kuro set kyu',ty:'ij',t:[16,22,28],L:[18,30,45],c:.0165,a:[.9,.3,.9,.5],mo:[5,6,7,8,9],rg:{float:1,sabiki:.5,jig:.3,worm:.3},d:[8,40],r:.4,f:{pw:1.2,spd:1.5,st:1,k:'dive'},hk:.25,
 txt:'梅雨時が旬。若魚には縞があり、ウリ坊と呼ばれる。',lk:{b:'fusi',h:.26,col:['#6f6a4a','#a89f6e','#e8e3c9'],pat:[['stripe','#4a4630',.25,.03,.1,.95,.6],['stripe','#4a4630',.4,.03,.1,.95,.6]],dorsal:[[.28,.7,.09,.3]],anal:[[.6,.78,.06,.3]],tail:['fork',.2],pect:[.25,.1],pelv:[.3,.06],eye:.028}});
S({id:'kawahagi',n:'カワハギ',sci:'Stephanolepis cirrhifer',z:'tok kuro kan set kyu jw jc',ty:'jhi',t:[14,22,28],L:[12,22,32],c:.0575,a:[.8,.8,.9,.4],rg:{bottom:1,nage:.6,float:.3},d:[3,30],r:.5,f:{pw:.9,spd:.8,st:.8,k:'dive'},hk:.4,
 txt:'エサ取り名人。小さな口でエサだけかすめ取る。肝がごちそう。',lk:{b:'round',col:['#a89c78','#d0c6a0','#f2eddc'],pat:[['spots','#6a6040',30,.006,.012,.1,.8,.2,.95,.5]],dorsal:[[.42,.84,.075,.5]],anal:[[.5,.84,.065,.5]],spine:[.2,.12],mouth:.45,tail:['round',.16],pect:[.3,.07],pelv:[.3,.03],eye:.032}});
S({id:'bera',n:'キュウセン(ベラ)',sci:'Parajulis poecilepterus',z:WM,ty:'jhb',t:[16,24,29],L:[10,18,30],c:.014,a:[.8,1,.9,0],rg:{nage:.9,bottom:.8,float:.4},d:[3,40],r:.6,f:{pw:.6,spd:.8,st:.5,k:'head'},hk:.2,
 txt:'夏の砂地に多い。夜は砂に潜って眠る。色鮮やかなオスとメスがいる。',lk:{b:'slim',h:.15,col:['#3c8a6d','#7ab894','#e8f0e3'],pat:[['stripe','#e8d060',.38,.06,.1,.95,.9],['stripe','#206050',.2,.04,.1,.95,.6]],dorsal:[[.2,.85,.07,.5]],anal:[[.5,.85,.06,.5]],tail:['round',.15],pect:[.22,.07],pelv:[.3,.04],eye:.025}});
S({id:'hase',n:'マハゼ',sci:'Acanthogobius flavimanus',z:J,w:'s',ty:'ehbj',t:[14,22,28],L:[8,14,28],c:.0104,a:[.9,.9,.8,.2],mo:[7,8,9,10,11,12],rg:{nage:1,bottom:.9,float:.5,worm:.3},d:[3,35],r:.9,f:{pw:.5,spd:.7,st:.4,k:'head'},hk:.3,
 txt:'河口の秋の主役。デキハゼからセミ型まで。天ぷらにすると絶品。',lk:{b:'goby',col:['#a58d63','#c5b389','#efe8d2'],pat:[['spots','#6a5a3a',24,.008,.018,.1,.7,.15,.95,.7]],dorsal:[[.25,.45,.07,.3],[.5,.75,.05,.4]],anal:[[.55,.78,.045,.4]],tail:['round',.13],pect:[.2,.09],pelv:[.22,.04],eye:.03}});
S({id:'bora',n:'ボラ',sci:'Mugil cephalus',z:A,ty:'ehjb',t:[10,21,29],L:[25,45,80],c:.0125,a:[.6,1,.6,.4],rg:{float:.8,sabiki:.1,bottom:.1},d:[2,30],r:.4,f:{pw:1.3,spd:2.0,st:1.2,k:'jump'},hk:.5,nm:[[20,'オボコ'],[35,'イナ'],[999,'ボラ']],
 txt:'河口や港に群れる。ジャンプが得意で、掛けると派手に跳ねる。',lk:{b:'fusi',h:.2,col:['#6b7a76','#c0cbc8','#f0f3f1'],pat:[['stripe','#8a9894',.3,.02,.1,.95,.5],['stripe','#8a9894',.4,.02,.1,.95,.5]],dorsal:[[.3,.42,.07,.3],[.62,.7,.04,.3]],anal:[[.65,.75,.04,.3]],tail:['fork',.2],pect:[.24,.07],pelv:[.4,.05],eye:.022}});
// ---- 青物 ----
S({id:'buri',n:'ブリ',sci:'Seriola quinqueradiata',z:A,ty:'jhib',t:[14,21,27],L:[25,55,110],c:.0105,a:[1,.5,1,.4],rg:{jig:1,minnow:.6,popper:.4,live:1,sabiki:.15},d:[25,90],r:.45,f:{pw:1.9,spd:3,st:1.2,k:'run'},hk:.25,
 nm:[[35,'ワカシ'],[60,'イナダ'],[80,'ワラサ'],[999,'ブリ']],nm2:[[35,'ツバス'],[60,'ハマチ'],[80,'メジロ'],[999,'ブリ']],
 txt:'出世魚の代表。ショアジギングの花形で、猛烈に走る。',lk:{b:'torp',h:.22,col:['#2d5560','#a9bbc0','#f0f1ec'],pat:[['stripe','#e5c64a',.5,.05,.12,.95,.9]],dorsal:[[.3,.4,.07,.3],[.5,.62,.05,.4]],anal:[[.6,.72,.045,.3]],tail:['fork',.24,'#c8d0b0'],pect:[.25,.08],pelv:[.3,.05],eye:.022}});
S({id:'kanpachi',n:'カンパチ',sci:'Seriola dumerili',z:'tok kuro set kyu oki jw',ty:'ijh',t:[18,25,30],L:[35,60,120],c:.0125,a:[1,.6,1,.5],rg:{jig:1,live:.9,minnow:.5},d:[25,90],r:.2,f:{pw:2.1,spd:3,st:1.3,k:'run'},hk:.2,
 txt:'目を斜めに走る黒い帯が名前の由来(一の字)。ずっしり重い走り。',lk:{b:'torp',h:.24,col:['#4d5a4a','#b0b69f','#ede9d2'],pat:[['stripe','#d8b84a',.55,.03,.15,.95,.7]],dorsal:[[.3,.4,.07,.3],[.5,.64,.05,.4]],anal:[[.6,.72,.045,.3]],tail:['fork',.24],pect:[.25,.08],pelv:[.3,.05],eye:.02}});
S({id:'hiramasa',n:'ヒラマサ',sci:'Seriola lalandi',z:'jc jw kyu kuro set',ty:'ij',t:[16,22,27],L:[50,80,130],c:.0095,a:[1,.6,1,.3],rg:{jig:1,popper:.6,minnow:.4,live:.8},d:[30,90],r:.08,f:{pw:2.3,spd:3.4,st:1.4,k:'run'},hk:.2,
 txt:'ブリよりスマートで、さらに速く力強い。磯のロマンの魚。',lk:{b:'torp',h:.2,col:['#3d6a78','#b5c9cc','#f2f3ee'],pat:[['stripe','#e0cc55',.5,.045,.1,.95,.9]],dorsal:[[.3,.4,.06,.3],[.5,.62,.045,.4]],anal:[[.6,.72,.04,.3]],tail:['fork',.25,'#d8d890'],pect:[.25,.08],pelv:[.3,.05],eye:.02}});
S({id:'sawara',n:'サワラ',sci:'Scomberomorus niphonius',z:'jn jc jw kan tok set kyu',ty:'jhbi',t:[13,19,25],L:[45,65,100],c:.0055,a:[1,.4,.9,.2],rg:{jig:1,minnow:.6},d:[25,80],r:.25,f:{pw:1.2,spd:2.8,st:.8,k:'run'},hk:.3,nm:[[60,'サゴシ'],[999,'サワラ']],
 txt:'鋭い歯を持つ細身の青物。切れやすいので、ワイヤーが欲しくなる魚。',lk:{b:'torp',h:.14,col:['#6c7f8a','#c7d0d2','#f1f2f0'],pat:[['spots','#44525a',18,.01,.016,.05,.45,.15,.95,.8]],dorsal:[[.35,.46,.06,.3],[.5,.68,.04,.4]],anal:[[.6,.72,.035,.3]],tail:['lunate',.2],pect:[.24,.06],pelv:[.3,.04],eye:.02,finlets:[.7,.9,7,.026],mouth:1.4}});
S({id:'kamasu',n:'アカカマス',sci:'Sphyraena pinguis',z:J,ty:'jhb',t:[15,22,28],L:[20,30,42],c:.0035,a:[1,.4,1,.6],rg:{minnow:.6,jig:.8,worm:.5,sabiki:.5,float:.4},d:[5,50],r:.5,f:{pw:.9,spd:2,st:.6,k:'run'},hk:.3,
 txt:'鋭い歯と細長い体。ルアーにも泳がせにも果敢にアタックする。',lk:{b:'pike',col:['#8aa0a0','#cfd9d6','#f2f3ee'],pat:[['lat','#7a8a88']],dorsal:[[.55,.66,.05,.3],[.2,.3,.035,.3]],anal:[[.62,.72,.04,.3]],tail:['fork',.13],pect:[.22,.04],pelv:[.42,.03],eye:.022,mouth:1.9,snout:1.25}});
S({id:'tachiuo',n:'タチウオ',sci:'Trichiurus japonicus',z:J,ty:'jhb',t:[16,23,28],L:[60,85,130],c:.0008,a:[.3,.1,.8,1],rg:{minnow:.6,jig:.9,worm:.6,live:.6,float:.6},d:[10,60],r:.5,f:{pw:.9,spd:1.6,st:.6,k:'head'},hk:.3,
 txt:'銀色の太刀のような姿。夕暮れから夜、堤防に寄ってくる。',lk:{b:'ribbon',h:.068,wr:.42,pk:.15,hs:.75,pd:0,ts:.75,col:['#cfd6da','#dfe5e8','#f4f7f8'],pat:[['lat','#b0bcc0']],dorsal:[[.15,.97,.011,.5]],tail:['point',.015],pect:[.19,.028],eye:.017,snout:1.1,mouth:1.6}});
S({id:'soda',n:'ヒラソウダ',sci:'Auxis/Frigate',z:'toh jc jw kan tok kuro set kyu',ty:'jhib',t:[18,24,29],L:[25,35,50],c:.0165,a:[1,.5,1,.2],mo:[6,7,8,9,10,11],rg:{jig:1,minnow:.7,sabiki:.6,popper:.3},d:[20,70],r:.4,f:{pw:1.3,spd:3,st:.8,k:'run'},hk:.25,
 txt:'カツオの仲間。回遊が速く、ルアーへの反応も猛烈。血合いが多いので早く〆る。',lk:{b:'torp',h:.24,col:['#25405a','#6c8693','#e8ecea'],pat:[['bars','#10202e',10,.7,0,.35,.4,.97,.25]],dorsal:[[.3,.4,.08,.3],[.55,.6,.03,.5]],anal:[[.62,.67,.03,.5]],tail:['lunate',.2],pect:[.25,.07],pelv:[.3,.04],eye:.025,finlets:[.66,.9,6,.03]}});
S({id:'shiira',n:'シイラ',sci:'Coryphaena hippurus',z:'jc jw kan tok kuro set kyu oki',ty:'jib',t:[22,27,31],L:[50,80,130],c:.005,a:[.9,.9,.9,.1],mo:[7,8,9,10],rg:{popper:1,jig:.8,minnow:.7,live:.8},d:[25,90],r:.25,f:{pw:1.6,spd:3,st:1,k:'jump'},hk:.5,
 txt:'金色に輝く夏の海の人気者。ジャンプしながら暴れまわる。',lk:{b:'shiira',col:['#3a8f6a','#cfd24a','#f4f0c8'],pat:[['spots','#2a7ab5',24,.006,.012,.1,.5,.2,.95,.9]],dorsal:[[.1,.96,.1,.2]],anal:[[.5,.96,.07,.3]],tail:['fork',.22,'#d0d050'],pect:[.25,.06],pelv:[.3,.05],eye:.02}});
// ---- 北の魚 ----
S({id:'sake',n:'シロザケ',sci:'Oncorhynchus keta',z:'hok toh jn',ty:'beh',t:[4,10,17],L:[55,65,90],c:.0095,a:[1,.3,.8,.4],mo:[9,10,11,12],rg:{spoon:1,minnow:.5,jig:.8},d:[10,70],r:.3,f:{pw:1.5,spd:2.2,st:1.3,k:'run'},hk:.3,
 txt:'秋、生まれ故郷の川へ帰る途中の浜や河口で。銀白色の婚姻色前の姿。',lk:{b:'fusi',h:.2,col:['#5a6572','#aab4b8','#eef0ee'],pat:[['spots','#2a3036',16,.005,.01,.05,.3,.5,.95,.5]],dorsal:[[.4,.52,.08,.3]],adip:true,anal:[[.65,.78,.05,.3]],tail:['fork',.2],pect:[.25,.09],pelv:[.45,.05],eye:.02}});
S({id:'sakuramasu',n:'サクラマス',sci:'Oncorhynchus masou',z:'hok toh jn',ty:'bje',t:[4,9,15],L:[35,48,65],c:.0105,a:[1,.4,1,.3],mo:[3,4,5],rg:{minnow:1,spoon:1,jig:.7},d:[10,60],r:.2,f:{pw:1.4,spd:2.6,st:1,k:'jump'},hk:.4,
 txt:'春の海で銀色に光るサクラ色のマス。引きの強さは随一。',lk:{b:'fusi',h:.2,col:['#4f6a85','#c3ccd1','#f4f4f2'],pat:[['spots','#2a3038',24,.005,.009,.05,.35,.4,.95,.7]],dorsal:[[.4,.52,.08,.3]],adip:true,anal:[[.65,.78,.05,.3]],tail:['fork',.18],pect:[.25,.08],pelv:[.45,.05],eye:.02}});
S({id:'nishin',n:'ニシン',sci:'Clupea pallasii',z:'hok toh',ty:'jhb',t:[3,8,14],L:[20,28,38],c:.0085,a:[1,.5,1,.4],mo:[2,3,4],rg:{sabiki:1,jig:.4},d:[3,40],r:.7,f:{pw:.6,spd:1.5,st:.5,k:'head'},hk:.3,
 txt:'春告魚。早春の北海道の港に群れで寄ってくる。',lk:{b:'fusi',h:.2,col:['#3c5a6e','#bfd0d8','#f5f8f9'],pat:[],dorsal:[[.4,.54,.08,.3]],anal:[[.65,.78,.05,.3]],tail:['fork',.2],pect:[.25,.07],pelv:[.45,.04],eye:.026}});
// ---- 沖縄 ----
S({id:'gaara',n:'ギンガメアジ(ガーラ)',sci:'Caranx sexfasciatus',z:'oki kyu kuro',ty:'jhibe',t:[22,27,32],L:[30,55,100],c:.0175,a:[1,.5,1,.5],rg:{popper:1,minnow:.7,jig:.8,live:.7},d:[10,70],r:.7,f:{pw:1.9,spd:2.9,st:1.2,k:'run'},hk:.2,
 txt:'南の海のパワフルなアジ。ルアーに猛然とアタックし、一気に走る。',lk:{b:'fusi',h:.3,col:['#6b7f85','#c6d0d0','#f3f4f2'],pat:[['scute','#555'],['gill','#111']],dorsal:[[.32,.46,.09,.3],[.5,.66,.06,.4]],anal:[[.6,.74,.06,.3]],tail:['fork',.25,'#a0a8a8'],pect:[.27,.1],pelv:[.32,.06],eye:.024,snout:.88}});
S({id:'gt',n:'ロウニンアジ(GT)',sci:'Caranx ignobilis',z:'oki',ty:'ijb',t:[24,28,32],L:[60,90,150],c:.0225,a:[1,.6,1,.4],rg:{popper:1,jig:.8,live:.8},d:[20,90],r:.08,f:{pw:3,spd:3.3,st:1.8,k:'run'},hk:.15,
 txt:'ショア最強ターゲット。怪物級のパワーに、ライン強度が問われる。',lk:{b:'fusi',h:.3,col:['#4e5c60','#aeb6b6','#e6e8e4'],pat:[['scute','#444'],['spots','#222',12,.004,.008,.1,.3,.3,.9,.6]],dorsal:[[.32,.46,.1,.3],[.5,.68,.06,.4]],anal:[[.6,.74,.06,.3]],tail:['fork',.26,'#4a5458'],pect:[.27,.12],pelv:[.32,.06],eye:.02,snout:.78,mouth:1.5}});
S({id:'tama',n:'イソフエフキ(タマン)',sci:'Lethrinus atkinsoni',z:'oki kyu kuro',ty:'ijhb',t:[22,26,30],L:[25,40,70],c:.0185,a:[.7,.6,.8,.9],rg:{nage:.9,bottom:.9,float:.4,minnow:.2},d:[5,50],r:.5,f:{pw:1.4,spd:1.8,st:1.1,k:'run'},hk:.2,
 txt:'南の海のフエフキダイ。頬にオレンジ色の模様。ズバッと引き込む。',lk:{b:'fusi',h:.27,col:['#8a9ea3','#c6d0cf','#efeeea'],pat:[['stripe','#e08a3a',.62,.05,.05,.28,.8],['speck','#6a7e82',30]],dorsal:[[.28,.7,.1,.3]],anal:[[.6,.78,.06,.3]],tail:['fork',.2,'#c05a3a'],pect:[.26,.1],pelv:[.32,.06],eye:.03}});
S({id:'gurukun',n:'タカサゴ(グルクン)',sci:'Pterocaesio digramma',z:'oki',ty:'jhi',t:[22,26,30],L:[15,24,35],c:.011,a:[.9,.6,.9,.3],rg:{sabiki:1,float:.5,worm:.3},d:[5,40],r:.7,f:{pw:.7,spd:1.6,st:.6,k:'head'},hk:.25,
 txt:'沖縄の県魚。青みがかった体に、淡いピンクと黄色の筋が走る。',lk:{b:'fusi',h:.2,col:['#3f7eb5','#cfd7d4','#f1d8d5'],pat:[['stripe','#f0c840',.34,.06,.05,.95,.9],['stripe','#f0c840',.52,.04,.05,.95,.8]],dorsal:[[.3,.58,.08,.3]],anal:[[.6,.76,.05,.3]],tail:['fork',.22,'#d8c040'],pect:[.25,.08],pelv:[.32,.05],eye:.03}});
// ---- 淡水 ----
S({id:'bass',n:'ブラックバス',sci:'Micropterus salmoides',w:'f',ty:'jbhr',t:[12,24,31],L:[20,35,60],c:.0185,a:[1,.5,1,.7],rg:{worm:1,minnow:.8,popper:.9,spoon:.6,live:.3},d:[3,35],r:.9,f:{pw:1.3,spd:2,st:1,k:'jump'},hk:.4,
 txt:'湖の人気ルアーフィッシュ。ジャンプでバラシを誘う。',lk:{b:'fusi',h:.24,col:['#4d5a2e','#8a9658','#e9ecd0'],pat:[['stripe','#2a3320',.4,.08,.05,.95,.8]],dorsal:[[.28,.44,.1,.3],[.48,.68,.07,.4]],anal:[[.6,.76,.05,.3]],tail:['trunc',.18],pect:[.24,.1],pelv:[.3,.06],eye:.03,mouth:1.9,snout:1.15}});
S({id:'bluegill',n:'ブルーギル',sci:'Lepomis macrochirus',w:'f',ty:'jbh',t:[12,25,32],L:[8,15,25],c:.06,a:[.8,1,.8,.2],rg:{float:1,bottom:.4,worm:.3,spoon:.3},d:[2,25],r:1.0,f:{pw:.6,spd:.9,st:.5,k:'head'},hk:.2,
 txt:'丸い体の小型淡水魚。エラぶたの青黒い斑がトレードマーク。',lk:{b:'deep',h:.36,col:['#5b6f3a','#9bb066','#f0b86a'],pat:[['bars','#3a4a28',6,.4,0,.6,.3,.9,.3],['gill','#14283c']],dorsal:[[.25,.7,.1,.4]],anal:[[.55,.76,.07,.3]],tail:['trunc',.16],pect:[.25,.1],pelv:[.3,.06],eye:.04}});
S({id:'koi',n:'コイ',sci:'Cyprinus carpio',w:'f',ty:'jbhr',t:[8,22,30],L:[35,60,100],c:.0153,a:[.6,.7,.8,.8],rg:{float:1,bottom:1,nage:1},d:[3,35],r:.6,f:{pw:1.6,spd:1.6,st:1.5,k:'dead'},hk:.2,
 txt:'池や湖の大物。ヒゲが二対あり、パワーだけでなく粘り強い。',lk:{b:'fusi',h:.27,col:['#7a6a3c','#b8a766','#efe5c2'],pat:[['speck','#5a4a24',50]],dorsal:[[.35,.7,.1,.3]],anal:[[.7,.78,.05,.3]],tail:['fork',.22,'#b04a2a'],pect:[.26,.11],pelv:[.4,.07],eye:.018,barbel:true}});
S({id:'funa',n:'フナ',sci:'Carassius sp.',w:'f',ty:'jbhr',t:[5,20,30],L:[15,25,45],c:.0275,a:[.7,.7,.8,.4],rg:{float:1,bottom:.6},d:[2,25],r:.9,f:{pw:.7,spd:.8,st:.8,k:'head'},hk:.2,
 txt:'釣りは鮒に始まり鮒に終わる。小さなアタリを見極める繊細な釣り。',lk:{b:'deep',h:.32,col:['#8c8a6c','#c3c1a0','#f1efe0'],pat:[],dorsal:[[.3,.8,.09,.3]],anal:[[.7,.8,.05,.3]],tail:['fork',.2],pect:[.25,.1],pelv:[.4,.07],eye:.025}});
S({id:'nijimasu',n:'ニジマス',sci:'Oncorhynchus mykiss',w:'f',ty:'jbhr',t:[4,13,20],L:[25,38,70],c:.0105,a:[1,.4,1,.3],rg:{spoon:1,minnow:.8,float:.6,nage:.5,worm:.6},d:[3,35],r:.7,f:{pw:1.4,spd:2.2,st:1,k:'jump'},hk:.4,
 txt:'体側のピンクの帯が虹のよう。釣ると激しくジャンプする。',lk:{b:'fusi',h:.22,col:['#5c6f56','#c8cfc5','#f2f2ee'],pat:[['stripe','#d86a8a',.45,.08,.05,.95,.85],['speck','#1c2420',70]],dorsal:[[.4,.54,.08,.3]],adip:true,anal:[[.65,.78,.05,.3]],tail:['trunc',.2],pect:[.25,.08],pelv:[.45,.05],eye:.022}});
S({id:'yamame',n:'ヤマメ',sci:'Oncorhynchus masou masou',w:'f',ty:'r',t:[3,11,18],L:[15,22,35],c:.0115,a:[1,.4,1,.2],mo:[3,4,5,6,7,8,9],rg:{spoon:1,minnow:.9,float:.8,nage:.3},d:[3,25],r:.8,f:{pw:.9,spd:1.8,st:.8,k:'run'},hk:.3,
 txt:'渓流の宝石。体側のパーマークと赤い小点が美しい。',lk:{b:'fusi',h:.2,col:['#7a8a6a','#cfd4b8','#f4f2e6'],pat:[['bars','#4a5440',8,.7,.15,.55,.25,.8,.3],['spots','#d84a3a',10,.004,.007,.3,.5,.3,.95,.9]],dorsal:[[.4,.52,.08,.3]],adip:true,anal:[[.65,.78,.05,.3]],tail:['fork',.18],pect:[.25,.09],pelv:[.45,.05],eye:.03}});
S({id:'iwana',n:'イワナ',sci:'Salvelinus leucomaenis',w:'f',ty:'r',t:[2,9,16],L:[18,28,50],c:.011,a:[1,.4,1,.3],mo:[4,5,6,7,8,9],rg:{spoon:.8,minnow:.8,float:1,bottom:.5},d:[3,25],r:.6,f:{pw:1,spd:1.4,st:.9,k:'dive'},hk:.3,
 txt:'清流の最上流に棲む。体側の白い斑点と、橙色の腹。',lk:{b:'fusi',h:.21,col:['#5f5f4f','#8d8c6c','#e8d4a8'],pat:[['spots','#f0ead0',30,.006,.012,.05,.6,.2,.95,.9]],dorsal:[[.4,.54,.07,.3]],adip:true,anal:[[.65,.78,.05,.3]],tail:['trunc',.18],pect:[.25,.09],pelv:[.45,.05],eye:.025}});
S({id:'namazu',n:'ナマズ',sci:'Silurus asotus',w:'f',ty:'jbhr',t:[14,24,30],L:[30,55,100],c:.0065,a:[.1,.1,.4,1],rg:{bottom:1,worm:.5,popper:.4,live:.8,nage:.8},d:[2,30],r:.4,f:{pw:1.2,spd:1.2,st:1.2,k:'dead'},hk:.2,
 txt:'夜行性の大きな口と長いヒゲ。ぬるりとした重い引き。',lk:{b:'cat',col:['#3d3a30','#5e5846','#bdb8a2'],pat:[['speck','#2a2820',20]],dorsal:[[.25,.33,.03,.5]],anal:[[.4,.98,.05,.5]],tail:['round',.07],pect:[.2,.06],eye:.012,barbel:true}});
S({id:'wakasagi',n:'ワカサギ',sci:'Hypomesus nipponensis',w:'f',ty:'jbh',t:[0,8,18],L:[7,10,15],c:.0066,a:[1,.8,.6,.2],mo:[11,12,1,2,3],rg:{sabiki:1},d:[3,30],r:1,f:{pw:.3,spd:.6,st:.3,k:'head'},hk:.3,
 txt:'冬の湖の人気者。ごく小さなアタリを合わせて、天ぷらに。',lk:{b:'slim',h:.12,col:['#b5c0b5','#dfe6df','#f7f9f6'],pat:[['lat','#a8b8b0']],dorsal:[[.45,.58,.06,.3]],adip:true,anal:[[.6,.78,.05,.3]],tail:['fork',.18],pect:[.24,.06],pelv:[.45,.04],eye:.04}});
S({id:'oikawa',n:'オイカワ',sci:'Opsariichthys platypus',w:'f',ty:'jbhr',t:[10,23,31],L:[8,13,18],c:.011,a:[.8,1,.8,.1],mo:[5,6,7,8,9,10],rg:{float:1,sabiki:.6,spoon:.3},d:[2,20],r:.8,f:{pw:.4,spd:1,st:.4,k:'head'},hk:.3,
 txt:'夏の川で最も身近な小魚。オスは婚姻色で赤や青に色づく。',lk:{b:'slim',h:.18,col:['#7a9a80','#cfdacc','#f4f4ee'],pat:[['bars','#4a9ab0',9,.5,.25,.65,.25,.8,.25],['stripe','#e86a4a',.55,.06,.5,.9,.7]],dorsal:[[.42,.54,.06,.3]],anal:[[.55,.8,.08,.4]],tail:['fork',.2,'#d8d0b0'],pect:[.24,.07],pelv:[.35,.05],eye:.035}});
S({id:'raigyo',n:'カムルチー(ライギョ)',sci:'Channa argus',w:'f',ty:'jbhr',t:[18,27,32],L:[40,65,100],c:.0075,a:[.8,.9,.8,.3],mo:[6,7,8,9],rg:{popper:1,worm:.8,live:.5},d:[3,25],r:.3,f:{pw:1.7,spd:1.6,st:1.4,k:'dead'},hk:.3,
 txt:'蛇のような頭と模様。水草の隙間から水面を割ってルアーに襲いかかる。',lk:{b:'snake',col:['#4a4a2c','#6e6a40','#d8d4b0'],pat:[['bars','#2a281a',10,.75,0,.6,.3,.95,.35]],dorsal:[[.2,.98,.05,.5]],anal:[[.35,.98,.05,.5]],tail:['round',.07],pect:[.22,.05],pelv:[.3,.03],eye:.014}});
S({id:'ayu',n:'アユ',sci:'Plecoglossus altivelis',w:'f',ty:'r',t:[8,19,26],L:[12,18,28],c:.0095,a:[.9,1,.8,.1],mo:[6,7,8,9],rg:{float:.8,sabiki:.9,minnow:.4},d:[3,25],r:.6,f:{pw:.8,spd:2,st:.6,k:'run'},hk:.3,
 txt:'香魚。川底の苔を食み、独特の香りを放つ。黄色い追星が目印。',lk:{b:'slim',h:.19,col:['#8a8a4a','#b3b27a','#f2eecc'],pat:[['spots','#f0d040',2,.025,.035,.3,.4,.2,.26,1]],dorsal:[[.42,.55,.07,.3]],adip:true,anal:[[.65,.78,.04,.3]],tail:['fork',.17],pect:[.24,.07],pelv:[.45,.04],eye:.03}});

const SP_BY_ID={}; SPECIES.forEach(s=>SP_BY_ID[s.id]=s);


/* ---- 仕掛けの部品: エサ・カラー・針・ハリス・タナ ---- */
const BAITS={
  okiami:{n:'オキアミ',ic:'🦐',use:['float','sabiki','nage','bottom'],m:{plank:1,shrimp:.85,omni:.6,worm:.35,fish:.15,insect:.2},col:0xf08a6a},
  aoiso:{n:'アオイソメ',ic:'🪱',use:['nage','bottom','float'],m:{worm:1,shrimp:.7,fish:.35,omni:.6,plank:.15,insect:.3},col:0xa8403a},
  amiebi:{n:'アミエビ(コマセ)',ic:'🦐',use:['sabiki','float'],m:{plank:1,shrimp:.3,omni:.3,worm:.1,fish:.1,insect:.1},col:0xf0a0a0},
  ebi:{n:'シラサエビ',ic:'🦐',use:['float','bottom','nage'],m:{shrimp:1,fish:.8,omni:.6,worm:.4,plank:.2,insect:.4},col:0xc8b8a8},
  mimizu:{n:'ミミズ・川虫',ic:'🪱',use:['float','nage','bottom'],m:{insect:1,omni:.8,worm:.5,shrimp:.3,fish:.3,plank:.1},col:0x8a5a3a},
  neriesa:{n:'練りエサ・コーン',ic:'🌽',use:['float','bottom','nage'],m:{omni:1,insect:.3,plank:.15,worm:.3,shrimp:.1,fish:.05},col:0xe8dcb0},
  kirimi:{n:'サバの切り身',ic:'🐟',use:['nage','bottom','float'],m:{fish:.9,worm:.5,shrimp:.6,omni:.5,plank:.2,insect:.1},col:0xd8a098},
  ikiaji:{n:'活きアジ',ic:'🐟',use:['live'],m:{fish:1,shrimp:.1,worm:.05,omni:.05,plank:.03,insect:.03},col:0xaab8c8},
  ikiebi:{n:'活きエビ',ic:'🦐',use:['live'],m:{fish:.7,shrimp:.8,omni:.3,worm:.1,plank:.05,insect:.1},col:0xd8c8b8}
};
const DEFAULT_BAIT={sabiki:'amiebi',nage:'aoiso',float:'okiami',bottom:'aoiso',live:'ikiaji'};
const LURE_COLORS={
  natural:{n:'ナチュラル(銀青)',hex:0x7fa8d0,f:[1,1.1,1,.9]},
  chart:{n:'チャート(黄緑)',hex:0xd8e84a,f:[1.1,.95,1.15,.85]},
  pink:{n:'ピンク',hex:0xf08aa8,f:[1.15,.9,1.15,.8]},
  glow:{n:'グロー(夜光)',hex:0xdfffd0,f:[1.1,.85,1.2,1.35]},
  silver:{n:'シルバー',hex:0xd8dee4,f:[1,1.15,1,.8]}
};
const HOOKS=[{n:'小 (#4)',ref:15},{n:'中 (#8)',ref:30},{n:'大 (#12)',ref:60}];
const LEADERS=[{n:'0.8号 (1.5kg)',kg:1.5,fine:1.25},{n:'1.5号 (3kg)',kg:3,fine:1.0},{n:'3号 (6kg)',kg:6,fine:.8},{n:'6号 (12kg)',kg:12,fine:.55}];
const TANA_RIGS=['float','sabiki','live'];
const TANA_DEFAULT={float:1.5,sabiki:3,live:1.2};
const SINK_RATE={sabiki:.6,nage:.7,bottom:.6,float:.35,live:.3,minnow:.4,jig:1.3,worm:.45,popper:6,spoon:.5};
const LAYER={aji:'m',iwashi:'sm',saba:'sm',kisu:'b',ishimochi:'b',ankou_sakana:'m',kasago:'b',mebaru:'mb',ainame:'b',hokke:'m',mahata:'b',karei:'b',hirame:'b',magochi:'b',anago:'b',suzuki:'sm',kurodai:'mb',mejina:'sm',madai:'mb',isaki:'m',kawahagi:'b',bera:'b',hase:'b',bora:'s',buri:'sm',kanpachi:'m',hiramasa:'sm',sawara:'sm',kamasu:'sm',tachiuo:'m',soda:'sm',shiira:'s',sake:'m',sakuramasu:'sm',nishin:'m',gaara:'sm',gt:'s',tama:'b',gurukun:'m',bass:'sm',bluegill:'sm',koi:'b',funa:'mb',nijimasu:'m',yamame:'sm',iwana:'bm',namazu:'b',wakasagi:'m',oikawa:'sm',raigyo:'s',ayu:'m'};
const DIET={aji:'plank',iwashi:'plank',saba:'plank fish',kisu:'worm',ishimochi:'worm shrimp',ankou_sakana:'plank worm',kasago:'shrimp fish',mebaru:'plank shrimp',ainame:'worm shrimp',hokke:'plank',mahata:'shrimp fish',karei:'worm',hirame:'fish',magochi:'fish shrimp',anago:'worm fish',suzuki:'fish shrimp',kurodai:'omni shrimp worm',mejina:'plank omni',madai:'shrimp plank',isaki:'plank shrimp',kawahagi:'shrimp worm',bera:'worm shrimp',hase:'worm',bora:'omni',buri:'fish',kanpachi:'fish',hiramasa:'fish',sawara:'fish',kamasu:'fish',tachiuo:'fish',soda:'fish plank',shiira:'fish',sake:'plank',sakuramasu:'fish plank',nishin:'plank',gaara:'fish',gt:'fish',tama:'worm shrimp',gurukun:'plank',bass:'fish shrimp',bluegill:'insect omni',koi:'omni',funa:'omni',nijimasu:'insect omni',yamame:'insect',iwana:'insect fish',namazu:'fish worm',wakasagi:'plank',oikawa:'insect omni',raigyo:'fish',ayu:'insect'};
SPECIES.forEach(s=>{ s.lay=LAYER[s.id]||'m'; s.diet=(DIET[s.id]||'omni').split(' '); });
function baitFit(sp,id){ const m=(BAITS[id]||{}).m||{}; let b=0.08; for(const t of sp.diet) b=Math.max(b,m[t]||0); return b; }
function colorFit(c,tod,spot){ const C=LURE_COLORS[c]||LURE_COLORS.natural; let f=C.f[tod]; if(spot.t==='e'&&(c==='chart'||c==='pink')) f*=1.1; if(spot.t==='e'&&c==='silver') f*=.9; return f; }
function hookFit(sp,idx){ const x=Math.log(sp.L[1]/HOOKS[idx].ref); return Math.exp(-Math.pow(x/0.9,2)); }
function layerFit(sp,l){ return sp.lay.includes(l)?1:0.35; }
function rigLayer(rig,tana,depth,speed){
  if(TANA_RIGS.includes(rig)){ const f=depth>0?tana/depth:.5; return f<.3?'s':f<.72?'m':'b'; }
  if(rig==='nage'||rig==='bottom') return 'b';
  if(rig==='jig') return speed>1.2?'m':'b'; if(rig==='worm') return speed>.7?'m':'b';
  if(rig==='minnow'||rig==='popper') return 's'; return 'm';
}

/* ---- 計算 ---- */
function tempFit(sp,T){
  const [mn,op,mx]=sp.t; if(T<=mn||T>=mx) return 0;
  const f=T<op?Math.pow((T-mn)/(op-mn),0.8):Math.pow((mx-T)/(mx-op),0.8);
  return 0.3+0.7*f;
}
function seasonFit(sp,m){
  if(!sp.mo) return 1; if(sp.mo.includes(m)) return 1;
  const p=((m+10)%12)+1, n=(m%12)+1; return (sp.mo.includes(p)||sp.mo.includes(n))?0.35:0;
}
function distFit(sp,d){
  const [a,b]=sp.d; if(d>=a&&d<=b) return 1;
  const g=d<a?(a-d)/(a*0.5+5):(d-b)/(b*0.4+8); return Math.exp(-g*g);
}
function speciesAllowed(sp,spot){
  if(sp.zs&&spot.w==='s'&&!sp.zs.includes(spot.z)) return false;
  if(sp.w==='f'&&spot.w!=='f') return false;
  if(sp.w!=='f'&&spot.w==='f') return false;
  return sp.ty.includes(spot.t);
}
// ctx: {pref,spot,month,tod,rig,line,dist,speed,twitchAge,tide}
function rigAction(rigId,speed,twitchAge){
  const r=RIGS[rigId];
  if(r.kind==='lure'){
    let fit=Math.exp(-Math.pow((speed-r.sp)/(r.sp*0.8+0.3),2));
    if(rigId==='popper'||rigId==='spoon') fit=Math.max(fit,twitchAge<2?0.9:0);
    if(speed<0.08&&twitchAge>3) fit*=0.25;
    return 0.2+0.8*fit;
  }
  if(rigId==='sabiki') return twitchAge<4?1:0.5;
  if(rigId==='nage') return speed<0.7?1:0.35;
  if(rigId==='live') return speed<0.4?1:0.35;
  return speed<0.2?1:0.3; // float, bottom
}
function calcWeights(ctx){
  const T=waterTemp(ctx.pref,ctx.spot,ctx.month), out=[];
  const act=rigAction(ctx.rig,ctx.speed,ctx.twitchAge);
  const line=LINES[ctx.line], kind=RIGS[ctx.rig].kind;
  const bait=ctx.bait||DEFAULT_BAIT[ctx.rig]||'okiami', hookI=ctx.hook===undefined?1:ctx.hook, lead=LEADERS[ctx.leader===undefined?1:ctx.leader];
  const layer=ctx.layer||rigLayer(ctx.rig,TANA_DEFAULT[ctx.rig]||1.5,6,ctx.speed);
  for(const sp of SPECIES){
    if(!speciesAllowed(sp,ctx.spot)) continue;
    const aff=sp.rg[ctx.rig]||0; if(aff<=0) continue;
    const tf=tempFit(sp,T); if(tf<=0) continue;
    const sf=seasonFit(sp,ctx.month); if(sf<=0) continue;
    const lf=lerp(1,lead.fine*Math.pow(line.fine,0.4),sp.fine);
    const bf=kind==='bait'?baitFit(sp,bait):colorFit(ctx.color||'natural',ctx.tod,ctx.spot);
    const hf=0.4+0.6*hookFit(sp,hookI), yf=layerFit(sp,layer);
    const h=sp.r*aff*tf*sf*sp.a[ctx.tod]*distFit(sp,ctx.dist)*act*lf*bf*hf*yf*(ctx.tide||1);
    if(h>0.001) out.push({sp,h});
  }
  return out;
}
function fishName(sp,L,zone){
  let arr=sp.nm;
  if(sp.nm2&&['set','jw','kyu','kuro','tok'].includes(zone)) arr=sp.nm2;
  if(arr){ for(const [mx,n] of arr) if(L<mx) return n; }
  return sp.n;
}
function randn(){ let s=0; for(let i=0;i<4;i++)s+=Math.random(); return (s-2)/0.58; }
function sampleSize(sp,rig){
  const [lo,ty,hi]=sp.L; const z=RIGS[rig].sz;
  let L;
  if(Math.random()<0.04) L=ty+(hi-ty)*(0.55+0.45*Math.random());
  else L=ty*(1+0.22*randn())*(0.9+0.1*z);
  L=clamp(L*(0.92+0.08*z),lo,hi);
  L=Math.round(L*10)/10;
  const W=sp.c*Math.pow(L,3)*(0.92+Math.random()*0.16)/1000; // kg
  return {L,W};
}
function tideInfo(clock){
  const ph=clock/150*Math.PI*2; // 150秒で1潮
  const lvl=Math.cos(ph);   // 1=満潮, -1=干潮
  const flow=Math.abs(Math.sin(ph));
  const rising=Math.sin(ph)<0;
  let label=flow<0.25?(lvl>0?'満潮(潮止まり)':'干潮(潮止まり)'):(rising?'上げ潮':'下げ潮');
  return {lvl,flow,rising,label,act:0.7+0.55*flow};
}
// 設定時点で狙えそうな魚(上位)
function forecast(pref,spot,month,tod,rig,line,o){
  o=o||{};
  const list=calcWeights({pref,spot,month,tod,rig,line,bait:o.bait,color:o.color,hook:o.hook,leader:o.leader,dist:25,speed:RIGS[rig].kind==='lure'?RIGS[rig].sp:0.1,twitchAge:1,tide:1});
  list.sort((a,b)=>b.h-a.h);
  const tot=list.reduce((s,x)=>s+x.h,0);
  return {list,total:tot};
}
if(typeof module!=='undefined') module.exports={BAITS,DEFAULT_BAIT,LURE_COLORS,HOOKS,LEADERS,TANA_RIGS,TANA_DEFAULT,SINK_RATE,hookFit,rigLayer,baitFit,PREFS,SPECIES,RIGS,REELS,LINES,calcWeights,waterTemp,sampleSize,forecast,tideInfo,SP_BY_ID,fishName,castFactor,needThumb,tempFit,clamp,lerp,rigAction};
