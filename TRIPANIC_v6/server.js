const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const rooms={},ROLES=['operateur','relais','expert'],DIFF=[[2,300,5],[3,240,3],[4,180,2]]; // modules, secondes, vies
const COL=['rouge','bleu','vert','jaune'],SYM=['banane','etoile','lune','coeur','spirale'];
const int=n=>crypto.randomInt(n),mix=a=>{a=[...a];for(let i=a.length-1;i;i--){const j=int(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const table=(k,f)=>Object.fromEntries(k.map(x=>[x,f()]));
const ORDRES={endroit:[0,1,2,3],envers:[3,2,1,0],dernier:[3,0,1,2],paires:[1,0,3,2]};
// Chaque module : op (Opérateur), relay (Relais), book (Expert), answer (serveur seul)
const F={
 couleurs(){const center=SYM[int(5)],colors=mix(COL),book=table(SYM,()=>mix(COL));return{op:{center},relay:{colors},book,answer:book[center].map(c=>colors.indexOf(c))}},
 symboles(){const items=mix(SYM).slice(0,4),color=COL[int(4)],book=table(COL,()=>mix(SYM));return{op:{items},relay:{color},book,answer:book[color].filter(s=>items.includes(s)).map(s=>items.indexOf(s))}},
 code(){const pictos=[0,1,2].map(()=>SYM[int(5)]),d=mix([1,2,3,4,5,6,7,8,9]),book=Object.fromEntries(SYM.map((s,i)=>[s,d[i]]));return{op:{},relay:{pictos},book,answer:pictos.map(s=>book[s])}},
 cadran(){const wheel=mix(SYM).slice(0,4),color=COL[int(4)],t=mix(wheel),book={wheel:Object.fromEntries(COL.map((c,i)=>[c,t[i]]))};return{op:{wheel},relay:{color},book,answer:[wheel.indexOf(book.wheel[color])]}},
 memoire(){const seq=mix(SYM).slice(0,4),color=COL[int(4)],r=mix(Object.keys(ORDRES)),book=Object.fromEntries(COL.map((c,i)=>[c,r[i]]));return{op:{seq},relay:{color},book,answer:ORDRES[book[color]].map(i=>seq[i])}}};
function start(R){const[n,time,lives]=DIFF[R.diff];
 const all=Object.keys(F).map(type=>({type,done:false,...F[type]()}));
 R.books=Object.fromEntries(all.map(m=>[m.type,m.book]));R.mods=mix(all).slice(0,n);
 Object.assign(R,{state:'play',sel:0,start:Date.now()+3000,end:Date.now()+3000+time*1000,lives,errors:0,result:null})}
function finish(R,win){R.state='over';R.result={win,left:Math.max(0,Math.ceil((R.end-Date.now())/1000)),done:R.mods.filter(m=>m.done).length,total:R.mods.length,errors:R.errors}}
function view(R,p){const now=Date.now();if(R.state=='play'&&now>=R.end)finish(R,false);
 const v={code:R.code,state:R.state,diff:R.diff,you:p.role,host:R.players[0]==p,result:R.result,players:R.players.map(q=>({name:q.name,role:q.role,online:now-q.seen<5000}))};
 if(R.state=='play'){v.count=Math.max(0,Math.ceil((R.start-now)/1000));v.left=Math.ceil((R.end-Math.max(now,R.start))/1000);v.lives=R.lives;v.sel=R.sel;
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
const MIME={'.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'},ROOT=__dirname;
http.createServer((q,s)=>{
 if(q.method=='POST'){let d='';q.on('data',c=>{d+=c;if(d.length>2000)q.destroy()});q.on('end',()=>{let out,code=200;
  try{out=act(JSON.parse(d))}catch(e){code=400;out={error:typeof e=='string'?e:'Requête invalide.'}}
  s.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});s.end(JSON.stringify(out))});return}
 let u;try{u=decodeURIComponent(q.url.split('?')[0])}catch(e){return s.writeHead(400).end()}
 const rel=u=='/'?'index.html':u.replace(/^\/+/,''),f=path.join(ROOT,rel),t=MIME[path.extname(f)];
 if(!t||!f.startsWith(path.join(ROOT,path.sep))||/server\.js|package|render/.test(rel))return s.writeHead(404).end();
 fs.readFile(f,(e,d)=>{if(e)return s.writeHead(404).end();s.writeHead(200,{'Content-Type':t,'Cache-Control':u=='/'?'no-cache':'max-age=86400'});s.end(d)})
}).listen(process.env.PORT||3000);
