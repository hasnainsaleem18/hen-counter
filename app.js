{
const $=i=>document.getElementById(i),D=Store.day,show=(i,v)=>$(i).hidden=!v;
const pl=(n,w)=>n+' '+w+(n===1?'':'s');
let state='idle',job=0,dots=[],undo=[],nest=0,mark=0,frame=null,stream=null,model='wait',view='count',mon=new Date(),pick=D(Date.now());

// ---- dialog: returns the value of the pressed button, or null
function ask({t,p='',n,b,check}){return new Promise(res=>{$('dT').textContent=t;$('dP').textContent=p;$('dE').textContent='';show('dN',n!==undefined);$('dN').value=n??'';
  $('dB').replaceChildren(...b.map(([v,l,go])=>{const e=document.createElement('button');e.type='button';e.textContent=l;if(go)e.className='go';e.onclick=()=>{if(n!==undefined&&v!==null){const x=Number($('dN').value),m=$('dN').value===''||!Number.isInteger(x)||x<0?'Enter a whole number.':x>100000?'That number is too big.':check?.(x);if(m)return void($('dE').textContent=m);end({v,n:x})}else end(v===null?null:{v})};return e}));
  const end=r=>{$('dlg').onclose=null;$('dlg').close();res(r)};$('dlg').onclose=()=>res(null);$('dlg').querySelector('form').onsubmit=e=>{e.preventDefault();$('dB').querySelector('.go')?.click()};$('dlg').showModal()})}
const kept=x=>{if(!x)$('say').textContent='';if(!x)ask({t:'Not saved',p:'The phone refused to save. Free some space, or leave private browsing.',b:[[1,'OK',1]]});return x};

// ---- model
const work=new Worker('detector.js'+(/[?&]cpu/.test(location.search)?'?cpu':'')),wait=new Map();let nid=0,wake=[];
work.onerror=()=>{model='fail';wake.forEach(f=>f());wake=[]};
work.onmessage=({data:m})=>{if(m.t==='load'){if(state==='idle')$('say').textContent=`Getting the counter ready: ${Math.round(m.mb)} MB`}
  else if(m.t==='ready'||m.t==='fail'){model=m.t;self.engine=m.how;wake.forEach(f=>f());wake=[];if(state==='idle')$('say').textContent=m.t==='ready'?'':'The counter could not load. Check the internet and open the page again. You can still mark hens by tapping.'}
  else{wait.get(m.id)?.(m);wait.delete(m.id)}};
const loaded=()=>model==='wait'?new Promise(r=>wake.push(r)):Promise.resolve();
const look=bmp=>new Promise((r,j)=>{const id=++nid;wait.set(id,m=>m.err?j(Error(m.err)):r(m.d));work.postMessage({id,bmp},[bmp])});

// ---- screen states: idle, rec, think, result
function set(s){state=s;$('stage').classList.toggle('pic',s==='result'||s==='think');show('idle',s==='idle');show('cam',s==='rec');show('shot',s==='think'||s==='result');show('ready',s==='idle');show('bStop',s==='rec'||s==='think');show('result',s==='result');show('over',s==='rec'||s==='result')}
function off(){stream?.getTracks().forEach(t=>t.stop());stream=null;$('cam').srcObject=null}
function reset(m=''){job++;off();dots=[];undo=[];nest=0;mark=0;frame=null;set('idle');$('say').textContent=m}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function grab(src,w,h){const k=Math.min(1,1920/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext('2d').drawImage(src,0,0,c.width,c.height);return c}

async function record(){const me=++job;$('say').textContent='';
  try{const st=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});if(me!==job)return st.getTracks().forEach(t=>t.stop());stream=st}
  catch(e){return reset(e?.name==='NotAllowedError'?'The camera is blocked. Allow it in your browser settings, or use a saved video.':'No camera found here. Use a saved video or photo.')}
  const v=$('cam');v.srcObject=stream;set('rec');await v.play().catch(()=>{});for(let i=0;i<50&&!v.videoWidth;i++)await sleep(100);if(me!==job)return;if(!v.videoWidth)return reset('The camera did not start. Try again.');
  const F=[],t0=performance.now(),T=CFG.seconds*1000;$('say').textContent='Keep the phone still. All the hens should be in the picture.';
  while(F.length<CFG.frames){const t=performance.now()-t0;$('overN').textContent=Math.max(1,Math.ceil((T-t)/1000));$('overT').textContent='seconds';if(t>=(F.length+.5)*T/CFG.frames)F.push(grab(v,v.videoWidth,v.videoHeight));await sleep(100);if(me!==job)return}
  off();think(F,me)}

async function open(f){const me=++job,u=URL.createObjectURL(f);$('say').textContent='Opening…';try{const F=[];
  if(f.type.startsWith('image/')){const i=new Image();i.src=u;await i.decode();F.push(grab(i,i.naturalWidth,i.naturalHeight))}
  else{const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=u;const ev=n=>new Promise((r,j)=>{const t=setTimeout(()=>j(Error('slow')),15000);v.addEventListener(n,()=>{clearTimeout(t);r()},{once:true});v.addEventListener('error',()=>{clearTimeout(t);j(Error('bad'))},{once:true})});
    await ev('loadeddata');const d=Number.isFinite(v.duration)?Math.min(v.duration,120):0,n=d>15?CFG.fileFrames:CFG.frames;if(!d)F.push(grab(v,v.videoWidth,v.videoHeight));for(let i=0;d&&i<n;i++){const p=ev('seeked');v.currentTime=(i+.5)*d/n;await p;if(me!==job)return;F.push(grab(v,v.videoWidth,v.videoHeight))}v.removeAttribute('src');v.load()}
  if(me===job)think(F,me)}catch{if(me===job)reset('That file could not be opened. Try another video or photo.')}finally{URL.revokeObjectURL(u)}}

// Hens move, so use one real frame. Steady camera: the one at the upper quarter of the counts.
// Moving camera (counts differ a lot): the one that shows the most hens.
// Eggs do not move, so keep an egg that appears in at least a third of the frames.
self.combine=function(R){const hens=R.map(r=>r.filter(d=>d.c===0)),ord=hens.map((h,i)=>[h.length,i]).sort((a,b)=>a[0]-b[0]),top=ord.at(-1),mid=ord[Math.floor((ord.length-1)*.75)],moving=ord[0][0]<top[0]*.6,best=(moving?top:mid)[1],C=[];
  R.forEach((r,i)=>r.filter(d=>d.c===1).forEach(d=>{const c=C.find(c=>Math.hypot(c.x-d.x,c.y-d.y)<Math.max(d.w,d.h)*.6);if(c){if(i===best){c.x=d.x;c.y=d.y}c.s.add(i);c.p=Math.max(c.p,d.p);c.sure||=d.sure}else C.push({...d,s:new Set([i])})}));
  return{best,dots:[...hens[best],...C.filter(c=>moving?c.s.has(best):c.s.size>=Math.ceil(R.length/3))].map(d=>({c:d.c,x:d.x,y:d.y,sure:d.sure}))}};

async function think(F,me){frame=F[0];dots=[];undo=[];set('think');paint();$('say').textContent=model==='wait'?'Getting the counter ready…':'Counting…';await loaded();if(me!==job)return;
  if(model==='fail'){set('result');$('say').textContent='The counter could not load. Tap each hen to mark it.';return refresh(true)}
  const R=[],K=[];let i=0;for(const f of F){$('say').textContent=F.length>1?`Counting: ${++i} of ${F.length}`:'Counting…';try{const r=await look(await createImageBitmap(f));if(me!==job)return;R.push(r);K.push(f)}catch{if(me!==job)return}}
  if(!R.length){set('result');$('say').textContent='Counting did not work on this phone. Tap each hen to mark it.';return refresh(true)}
  const c=combine(R);frame=K[c.best];dots=c.dots;set('result');refresh()}

const N=c=>dots.filter(d=>d.c===c).length,hens=()=>N(0)+nest;
function paint(){if(!frame)return;const c=$('shot'),x=c.getContext('2d');if(c.width!==frame.width||c.height!==frame.height){c.width=frame.width;c.height=frame.height}x.drawImage(frame,0,0);const u=c.width/Math.max(1,c.getBoundingClientRect().width||390);
  for(const d of dots){x.beginPath();const X=d.x*c.width,Y=d.y*c.height;d.c?x.ellipse(X,Y,6*u,8*u,0,0,7):x.arc(X,Y,7*u,0,7);x.fillStyle=d.c?'#1677ff':d.sure?'#d7261e':'#ffc629';x.fill();x.lineWidth=2*u;x.strokeStyle='#fff';x.stroke()}}
function refresh(quiet){paint();$('nest').textContent=nest;$('mHen').setAttribute('aria-pressed',!mark);$('mEgg').setAttribute('aria-pressed',!!mark);$('bUndo').disabled=!undo.length;
  const h=hens(),t=Store.total(),y=dots.filter(d=>!d.c&&!d.sure).length;$('overN').textContent=`${h} of ${t} hens`;$('overT').textContent=pl(N(1),'egg');if(quiet)return;
  $('say').textContent=(h===t?'All here.':h<t?`${t-h} not seen. Tap any hen without a dot, or count again.`:`${h-t} more than your total. Tap a wrong dot to remove it.`)+(y?` Check the ${y===1?'yellow dot':y+' yellow dots'}: the counter was not sure.`:'')}
const step=()=>undo.push({dots:[...dots],nest});
$('shot').onclick=e=>{if(state!=='result')return;const r=$('shot').getBoundingClientRect(),X=e.clientX-r.left,Y=e.clientY-r.top;let b=-1,m=16;dots.forEach((d,i)=>{const q=Math.hypot(d.x*r.width-X,d.y*r.height-Y);if(d.c===mark&&q<m){m=q;b=i}});step();b>=0?dots.splice(b,1):dots.push({c:mark,x:X/r.width,y:Y/r.height,sure:true});refresh()};
$('bUndo').onclick=()=>{const u=undo.pop();if(u){dots=u.dots;nest=u.nest;refresh()}};
$('mHen').onclick=()=>{mark=0;refresh()};$('mEgg').onclick=()=>{mark=1;refresh()};
$('nPlus').onclick=()=>{step();nest++;refresh()};$('nMinus').onclick=()=>{if(nest){step();nest--;refresh()}};
$('bCount').onclick=record;$('bStop').onclick=()=>reset('Stopped. Nothing was saved.');$('bAgain').onclick=()=>{reset();record()};
$('file').onchange=()=>{const f=$('file').files[0];$('file').value='';if(f)open(f)};
$('bSave').onclick=async()=>{const h=hens(),t=Store.total(),g=N(1);let died=0,extra=0;
  if(h<t){const a=await ask({t:`${pl(t-h,'hen')} ${t-h===1?'is':'are'} missing`,p:'What happened?',b:[['again','Count again',1],['miss','Still missing'],['died',t-h===1?'It died':'They died'],[null,'Go back']]});if(!a)return;if(a.v==='again'){reset();return record()}if(a.v==='died')died=t-h}
  if(h>t){const a=await ask({t:`${h-t} more than your total`,p:`Your total is ${t}. Did you get new hens?`,b:[['keep','No, keep my total',1],['more',`Yes, change it to ${h}`],[null,'Go back']]});if(!a)return;if(a.v==='more')extra=h-t}
  if(died)Store.add('died',died);if(extra)Store.add('new',extra);if(!kept(Store.add('count',h)))return;
  // the same eggs can be filmed twice in a day, so keep the larger number, never the sum
  const d=D(Date.now());if(g>Store.eggs(d))Store.setEggs(d,g);reset(`Saved: ${pl(h,'hen')}, ${pl(g,'egg')}.`);navigator.storage?.persist?.()};

// ---- today
function today(){const t=D(Date.now()),m=Store.missing(),l=Store.last();$('tTotal').textContent=Store.total();$('tEggs').textContent=Store.eggs(t);show('tWarn',m>0);$('tWarnT').textContent=`${pl(m,'hen')} missing since the last count`;
  $('tLast').textContent=l?`Last count: ${l.n}, ${new Date(l.at).toLocaleString(undefined,{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}`:'No count yet. Press Count to do the first one.'}
const egg=n=>{const t=D(Date.now());kept(Store.setEggs(t,Store.eggs(t)+n));today()};$('ePlus').onclick=()=>egg(1);$('eMinus').onclick=()=>egg(-1);
$('bFound').onclick=()=>{kept(Store.add('found',Store.missing()));today()};
$('bDied').onclick=async()=>{const a=await ask({t:'How many hens died?',n:1,check:x=>!x?'Enter 1 or more.':x>Store.total()?`You only have ${Store.total()}.`:'',b:[[1,'Save',1],[null,'Cancel']]});if(a){kept(Store.add('died',a.n));today()}};
$('bNew').onclick=async()=>{const a=await ask({t:'How many new hens?',n:1,check:x=>x?'':'Enter 1 or more.',b:[[1,'Save',1],[null,'Cancel']]});if(a){kept(Store.add('new',a.n));today()}};

// ---- history
const NAME={start:'Starting number',count:'Hens counted',died:'Hens died',new:'New hens',found:'Missing hens found'};
function history(){const y=mon.getFullYear(),m=mon.getMonth(),lead=(new Date(y,m,1).getDay()+6)%7,len=new Date(y,m+1,0).getDate(),now=D(Date.now());$('mName').textContent=mon.toLocaleDateString(undefined,{month:'long',year:'numeric'});$('mNext').disabled=D(new Date(y,m+1,1))>now;
  const C=['M','T','W','T','F','S','S'].map(x=>{const e=document.createElement('span');e.textContent=x;return e});for(let i=0;i<lead;i++)C.push(document.createElement('span'));
  for(let d=1;d<=len;d++){const k=D(new Date(y,m,d)),L=Store.log.filter(e=>D(e.at)===k),c=L.findLast(e=>e.k==='count'),e=document.createElement('button'),s=document.createElement('small');e.textContent=d;s.textContent=c?c.n:Store.hasEggs(k)?Store.eggs(k)+' eg':'';e.append(s);e.disabled=k>now;e.className=(L.length||Store.hasEggs(k)?'has ':'')+(k===now&&Store.missing()?'miss':'');e.setAttribute('aria-pressed',k===pick);e.setAttribute('aria-label',new Date(y,m,d).toDateString()+(c?`, ${c.n} hens`:''));e.onclick=()=>{pick=k;history()};C.push(e)}
  $('cal').replaceChildren(...C);
  const[a,b,c]=pick.split('-').map(Number),h=document.createElement('h2');h.textContent=new Date(a,b-1,c).toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'});const R=[h];
  const row=(t,sub,n,ed,de)=>{const r=document.createElement('div'),l=document.createElement('span'),q=document.createElement('div');r.className='line';l.textContent=`${t}: ${n}`;if(sub){const s=document.createElement('small');s.className='soft';s.textContent=' '+sub;l.append(s)}q.className='seg';for(const[x,f]of[['Edit',ed],['Delete',de]])if(f){const z=document.createElement('button');z.textContent=x;z.onclick=f;q.append(z)}r.append(l,q);R.push(r)};
  if(Store.hasEggs(pick))row('Eggs','',Store.eggs(pick),async()=>{const v=await ask({t:'Eggs that day',n:Store.eggs(pick),b:[[1,'Save',1],[null,'Cancel']]});if(v){kept(Store.setEggs(pick,v.n));history()}},async()=>{if(await sure()){Store.delEggs(pick);history()}});
  for(const e of Store.log.filter(e=>D(e.at)===pick))row(NAME[e.k],new Date(e.at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}),e.n,e.k==='found'?null:async()=>{const v=await ask({t:NAME[e.k],n:e.n,check:x=>{const d=e.k==='died'?e.n-x:e.k==='count'?0:x-e.n;return Store.total()+d<0?'Your total would go below zero.':''},b:[[1,'Save',1],[null,'Cancel']]});if(v){kept(Store.edit(e.id,v.n));history()}},e.k==='start'?null:async()=>{if(e.k==='new'&&Store.total()<e.n)return ask({t:'Cannot delete this',p:'Your total would go below zero.',b:[[1,'OK',1]]});if(await sure()){Store.del(e.id);history()}});
  if(R.length===1){const p=document.createElement('p');p.className='soft';p.textContent='Nothing saved on this day.';R.push(p)}$('day').replaceChildren(...R)}
const sure=()=>ask({t:'Delete this record?',p:'This cannot be undone.',b:[[1,'Delete',1],[null,'Keep it']]});
$('mPrev').onclick=()=>{mon=new Date(mon.getFullYear(),mon.getMonth()-1,1);history()};$('mNext').onclick=()=>{mon=new Date(mon.getFullYear(),mon.getMonth()+1,1);history()};
$('bBackup').onclick=()=>{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([Store.dump()],{type:'application/json'}));a.href=u;a.download=`hens-${D(Date.now())}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
$('rest').onchange=async()=>{const f=$('rest').files[0];$('rest').value='';if(!f)return;let x;try{x=JSON.parse(await f.text())}catch{}if(!Store.ok(x))return ask({t:'That is not a backup file',p:'Choose a file made with the Backup button.',b:[[1,'OK',1]]});if(await ask({t:'Restore this backup?',p:'It replaces everything saved on this phone now.',b:[[1,'Restore',1],[null,'Cancel']]})){kept(Store.load(x));history()}};

// ---- start
function route(){const v=['count','today','history'].find(v=>'#'+v===location.hash)||'count';if(v!=='count'&&(state==='rec'||state==='think'))reset('Stopped. Nothing was saved.');view=v;for(const k of['count','today','history'])show('v-'+k,k===v);for(const a of document.querySelectorAll('nav a'))a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');if(v==='today')today();if(v==='history')history();if(v==='count'&&state==='result')refresh();scrollTo(0,0)}
addEventListener('hashchange',route);addEventListener('resize',paint);document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='rec')reset('Stopped, because the page was hidden.');else if(!document.hidden)route()});
set('idle');route();
(async()=>{while(!Store.started()){const a=await ask({t:'How many hens do you have?',p:'Your best guess is fine. You can change it later in History.',n:'',b:[[1,'Start',1]]});if(a&&!kept(Store.add('start',a.n)))break}route()})();
}
