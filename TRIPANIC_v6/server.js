const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const rooms={},ROLES=['operateur','relais','expert'],DIFF=[[2,300,5],[3,240,3],[4,180,2],[1,1800,99]]; // modules, secondes, vies
const COL=['rouge','bleu','vert','jaune'],SYM=['banane','etoile','lune','coeur','spirale'];
const int=n=>crypto.randomInt(n),mix=a=>{a=[...a];for(let i=a.length-1;i;i--){const j=int(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const table=(k,f)=>Object.fromEntries(k.map(x=>[x,f()]));
const ORDRES={endroit:[0,1,2,3],envers:[3,2,1,0],dernier:[3,0,1,2],paires:[1,0,3,2]};
// Chaque module : op (indice secret de l'Opérateur), relay (indice secret du Relais), book (manuel de l'Expert), answer (serveur seul).
// Règle : la solution dépend des DEUX indices ; l'Expert ne peut la trouver qu'en les combinant.
const ONAMES=Object.keys(ORDRES),ordByKey=keys=>{const r=mix(ONAMES);return Object.fromEntries(keys.map((k,i)=>[k,r[i%4]]))};
const distinct=a=>new Set(a).size==a.length;
// Grille : chaque case = 2 éléments distincts à presser dans l'ordre. Lignes toutes différentes, colonnes avec au moins 3 cases différentes.
const grid=(rows,cols,pool,colMin,free)=>{const K=p=>(free?[...p].sort():p).join();for(;;){const g={};let ok=true;for(const r of rows){g[r]={};for(const c of cols){if(r===c&&rows===cols){g[r][c]=null;continue}const p=mix(pool).slice(0,2);g[r][c]=p}}
  for(const r of rows){const v=cols.filter(c=>g[r][c]).map(c=>K(g[r][c]));if(!distinct(v)){ok=false;break}}
  if(ok)for(const c of cols){const v=rows.filter(r=>g[r][c]).map(r=>K(g[r][c]));if(new Set(v).size<Math.min(colMin,v.length)){ok=false;break}}
  if(ok)return g}};
const F={
 // Opérateur : symbole secret + touches numérotées. Relais : voyant + couleurs des touches. Expert : grille symbole x voyant -> 2 couleurs.
 couleurs(){const g=grid(SYM,COL,COL,3),center=SYM[int(5)],color=COL[int(4)],colors=mix(COL);
  return{op:{center},relay:{colors,color},book:{g},answer:g[center][color].map(c=>colors.indexOf(c))}},
 // Opérateur : symbole du boîtier + 4 fils numérotés (gris). Relais : voyant + couleurs des fils. Expert : grille symbole x voyant -> 2 fils à couper (ordre libre).
 fils(){const g=grid(SYM,COL,COL,3,true),center=SYM[int(5)],color=COL[int(4)],colors=mix(COL);
  return{op:{center},relay:{colors,color},book:{g},answer:g[center][color].map(c=>colors.indexOf(c)).sort((a,b)=>a-b)}},
 // Opérateur : symbole repère + 4 touches-symboles. Relais : voyant. Expert : grille repère x voyant -> 2 symboles.
 symboles(){const g=grid(SYM,COL,SYM,3),ref=SYM[int(5)],color=COL[int(4)],ans=g[ref][color],items=mix([...ans,...mix(SYM.filter(x=>!ans.includes(x))).slice(0,2)]);
  return{op:{ref,items},relay:{color},book:{g},answer:ans.map(x=>items.indexOf(x))}},
 // Opérateur : indice numérique 1-4 + clavier. Relais : 3 pictogrammes. Expert : tableau pictogramme x indice -> chiffre.
 code(){let digits;do{const cols=[0,1,2,3].map(()=>mix([1,2,3,4,5,6,7,8,9]).slice(0,5));digits=Object.fromEntries(SYM.map((s,r)=>[s,cols.map(c=>c[r])]))}while(!SYM.every(s=>distinct(digits[s])));
  const pictos=[0,1,2].map(()=>SYM[int(5)]),n=1+int(4);
  return{op:{n},relay:{pictos},book:{digits},answer:pictos.map(s=>digits[s][n-1])}},
 // Opérateur : cadran + symbole de départ. Relais : voyant. Expert : tableau départ x voyant -> nombre de tours (0 à 3).
 cadran(){const wheel=mix(SYM).slice(0,4),w0=int(4),color=COL[int(4)];let turns;
  do turns=Object.fromEntries(SYM.map(s=>{const p=mix([0,1,2,3]);return[s,Object.fromEntries(COL.map((c,i)=>[c,p[i]]))]}));while(!COL.every(c=>new Set(wheel.map(s=>turns[s][c])).size>=3));
  const k=turns[wheel[w0]][color];
  return{op:{wheel,w0},relay:{color},book:{turns},answer:[(w0+k)%4]}},
 // Opérateur : 1 symbole à mémoriser (disparaît). Relais : 1 symbole. Expert : grille symbole x symbole -> 2 symboles.
 memoire(){const S4=SYM.slice(0,4),g=grid(S4,S4,SYM,2),i=int(4);let j;do j=int(4);while(j==i);
  return{op:{a:[S4[i]]},relay:{b:[S4[j]]},book:{g},answer:g[S4[i]][S4[j]]}}};
function start(R){const[n,time,lives]=DIFF[R.diff];
 const all=Object.keys(F).map(type=>({type,done:false,...F[type]()}));
 R.books=Object.fromEntries(all.map(m=>[m.type,m.book]));R.mods=mix(all).slice(0,n);
 Object.assign(R,{state:'play',round:(R.round||0)+1,sel:0,start:Date.now()+3000,end:Date.now()+3000+time*1000,lives,errors:0,result:null})}
function finish(R,win){R.state='over';R.result={train:R.diff==3,win,left:Math.max(0,Math.ceil((R.end-Date.now())/1000)),done:R.mods.filter(m=>m.done).length,total:R.mods.length,errors:R.errors}}
function view(R,p){const now=Date.now();if(R.state=='play'&&now>=R.end)finish(R,false);
 const v={code:R.code,state:R.state,diff:R.diff,you:p.role,host:R.players[0]==p,result:R.result,players:R.players.map(q=>({name:q.name,role:q.role,online:now-q.seen<5000}))};
 if(R.state=='play'){v.count=Math.max(0,Math.ceil((R.start-now)/1000));v.left=Math.ceil((R.end-Math.max(now,R.start))/1000);v.lives=R.lives;v.sel=R.sel;v.round=R.round;
  v.mods=R.mods.map(m=>({type:p.role=='expert'?undefined:m.type,done:m.done}));
  if(!v.count){const m=R.mods[R.sel];if(p.role=='operateur')v.mod=m.op;if(p.role=='relais')v.mod=m.relay;if(p.role=='expert')v.books=R.books}}
 return v}
function act(b){
 for(const c in rooms)if(Date.now()-rooms[c].used>72e5)delete rooms[c];
 if(b.a=='create'||b.a=='join'){let R;
  if(b.a=='create'){let c;do c=String(1000+int(9000));while(rooms[c]);R=rooms[c]={code:c,players:[],state:'lobby',diff:1,used:Date.now()}}else R=rooms[b.code];
  if(!R)throw'Salon introuvable.';if(R.players.length>2)throw'Salon complet.';
  const p={token:crypto.randomBytes(12).toString('hex'),name:String(b.name||'Singe').slice(0,14),role:mix(ROLES.filter(r=>!R.players.some(q=>q.role==r)))[0],seen:Date.now()};
  R.players.push(p);return{code:R.code,token:p.token}}
 const R=rooms[b.code],p=R&&R.players.find(q=>q.token===b.token);if(!p)throw'Session perdue.';p.seen=R.used=Date.now();
 if(b.a=='leave'){R.players=R.players.filter(q=>q!==p);if(!R.players.length)delete rooms[R.code];else if(R.state!='lobby'){R.state='lobby';delete R.result}return{left:true}}
 const host=R.players[0]==p,rotate=()=>R.players.forEach(q=>q.role=ROLES[(ROLES.indexOf(q.role)+1)%3]);
 if(R.state=='lobby'){
  if(b.a=='role'&&ROLES.includes(b.role)){const q=R.players.find(q=>q.role==b.role);if(q)q.role=p.role;p.role=b.role}
  if(host&&b.a=='diff'&&DIFF[b.diff])R.diff=b.diff;
  if(host&&b.a=='shuffle'){const r=mix(ROLES);R.players.forEach((q,i)=>q.role=r[i])}
  if(host&&b.a=='start'&&R.players.length==3)start(R)}
 else if(R.state=='over'){if(b.a=='again')start(R);if(b.a=='rotate'){rotate();start(R)}if(b.a=='lobby')R.state='lobby'}
 else if(p.role=='operateur'&&Date.now()>=R.start&&Date.now()<R.end){
  if(b.a=='select'&&R.mods[b.m])R.sel=b.m;
  const m=R.mods[R.sel];
  if(b.a=='answer'&&b.m===R.sel&&!m.done){if(JSON.stringify(b.value)===JSON.stringify(m.answer)){m.done=true;const n=R.mods.findIndex(x=>!x.done);if(n<0)finish(R,true);else R.sel=n}
   else{R.errors++;if(!--R.lives)finish(R,false)}}}
 return view(R,p)}
const MIME={'.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.mp3':'audio/mpeg'},ROOT=__dirname;
http.createServer((q,s)=>{
 if(q.method=='POST'){let d='';q.on('data',c=>{d+=c;if(d.length>2000)q.destroy()});q.on('end',()=>{let out,code=200;
  try{out=act(JSON.parse(d))}catch(e){code=400;out={error:typeof e=='string'?e:'Requête invalide.'}}
  s.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});s.end(JSON.stringify(out))});return}
 let u;try{u=decodeURIComponent(q.url.split('?')[0])}catch(e){return s.writeHead(400).end()}
 const rel=u=='/'?'index.html':u.replace(/^\/+/,''),f=path.join(ROOT,rel),t=MIME[path.extname(f)];
 if(!t||!f.startsWith(path.join(ROOT,path.sep))||/server\.js|package|render/.test(rel))return s.writeHead(404).end();
 fs.readFile(f,(e,d)=>{if(e)return s.writeHead(404).end();const h={'Content-Type':t,'Cache-Control':u=='/'?'no-cache':'max-age=86400','Accept-Ranges':'bytes'},r=/^bytes=(\d*)-(\d*)$/.exec(q.headers.range||'');
  if(r&&(r[1]||r[2])){let a=r[1]===''?Math.max(0,d.length-+r[2]):+r[1],z=r[1]===''||r[2]===''?d.length-1:Math.min(+r[2],d.length-1);if(a>z||a>=d.length)return s.writeHead(416,{'Content-Range':'bytes */'+d.length}).end();
   s.writeHead(206,{...h,'Content-Range':`bytes ${a}-${z}/${d.length}`,'Content-Length':z-a+1});return s.end(d.subarray(a,z+1))}
  s.writeHead(200,{...h,'Content-Length':d.length});s.end(d)})
}).listen(process.env.PORT||3000);
