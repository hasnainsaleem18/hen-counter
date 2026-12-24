{
const $=i=>document.getElementById(i),D=Store.day,show=(i,v)=>$(i).hidden=!v;
const pl=(n,w)=>n+' '+w+(n===1?'':'s');
let holding=false,state='idle',job=0,dots=[],same=[],undo=[],nest=0,mark=0,frame=null,stream=null,model='wait',view='count',mon=new Date(),pick=D(Date.now());

// ---- dialog: returns the value of the pressed button, or null
function ask({t,p='',n,b,check}){return new Promise(res=>{$('dT').textContent=t;$('dP').textContent=p;$('dE').textContent='';show('dN',n!==undefined);$('dN').value=n??'';
  $('dB').replaceChildren(...b.map(([v,l,go])=>{const e=document.createElement('button');e.type='button';e.textContent=l;if(go)e.className='go';e.onclick=()=>{if(n!==undefined&&v!==null){const x=Number($('dN').value),m=$('dN').value===''||!Number.isInteger(x)||x<0?'Enter a whole number.':x>100000?'That number is too big.':check?.(x);if(m)return void($('dE').textContent=m);end({v,n:x})}else end(v===null?null:{v})};return e}));
  const end=r=>{$('dlg').onclose=null;$('dlg').close();res(r)};$('dlg').onclose=()=>res(null);$('dlg').querySelector('form').onsubmit=e=>{e.preventDefault();$('dB').querySelector('.go')?.click()};$('dlg').showModal()})}
const kept=x=>{if(!x)$('say').textContent='';if(!x)ask({t:'Not saved',p:'The phone refused to save. Free some space, or leave private browsing.',b:[[1,'OK',1]]});return x};

// ---- model
const work=new Worker('detector.js'+(/[?&]cpu/.test(location.search)?'?cpu':'')),wait=new Map();let nid=0,wake=[];
work.onerror=()=>{model='fail';wake.forEach(f=>f());wake=[]};
work.onmessage=({data:m})=>{if(m.t==='load'){if(state==='idle'||holding){bar(Math.min(1,m.mb/CFG.mb));$('say').textContent=`Getting the counter ready, first time only: ${Math.min(CFG.mb,Math.round(m.mb))} of ${CFG.mb} MB`}}
  else if(m.t==='ready'||m.t==='fail'){model=m.t;self.engine=m.how;wake.forEach(f=>f());wake=[];bar();if(state==='idle')$('say').textContent=m.t==='ready'?'':'The counter could not load. Check the internet and open the page again. You can still mark hens by tapping.'}
  else{wait.get(m.id)?.(m);wait.delete(m.id)}};
const loaded=()=>model==='wait'?new Promise(r=>wake.push(r)):Promise.resolve();
const look=async(c,long)=>{const bmp=await createImageBitmap(c);return new Promise((r,j)=>{const id=++nid;wait.set(id,m=>m.err?j(Error(m.err)):r(m.d));work.postMessage({id,bmp,long},[bmp])})};

// ---- screen states: idle, rec, think, result
const bar=v=>{show('bar',v!==undefined);if(v!==undefined)$('bar').firstChild.style.width=Math.round(v*100)+'%'};
function set(s){state=s;document.body.dataset.s=s;$('bStop').textContent=s==='rec'?'Done':'Cancel';show('idle',s==='idle');show('cam',s==='rec');show('shot',s==='think'||s==='result');show('ready',s==='idle');show('bStop',s==='rec'||s==='think');show('bLens',false);show('result',s==='result');show('over',s==='rec'||s==='result');if(s!=='idle'||model!=='wait')bar();if(s==='result'){zoom=1;slid=false;$('pan').scrollLeft=0;scrollTo(0,0)}}
// how large the picture is shown; a wide picture fills the height and slides sideways
let zoom=1,slid=false;$('pan').addEventListener('scroll',()=>{if($('pan').scrollLeft>8){slid=true;show('hint',false)}},{passive:true});
function fit(){if(state!=='result'||!frame)return;const side=matchMedia('(orientation:landscape) and (max-height:500px)').matches,W=$('pan').clientWidth,H=side?innerHeight:Math.min(innerHeight*.52,560),w=frame.width,h=frame.height,k=(w>h*1.1?Math.max(W/w,Math.min(H,w>h*1.6&&!side?H*.8:H)/h):h>w*2.1?W*.8/w:Math.min(W/w,H/h))*zoom;$('pan').style.maxHeight=H+'px';$('pan').style.height=side?H+'px':'';$('shot').style.width=w*k+'px';$('shot').style.height=h*k+'px';if(!slid)show('hint',w*k>W+20);$('zOut').disabled=zoom<=1;$('zIn').disabled=zoom>=4}
function setZoom(z){const p=$('pan'),x=(p.scrollLeft+p.clientWidth/2)/p.scrollWidth,y=(p.scrollTop+p.clientHeight/2)/p.scrollHeight;zoom=Math.max(1,Math.min(4,z));paint();p.scrollLeft=x*p.scrollWidth-p.clientWidth/2;p.scrollTop=y*p.scrollHeight-p.clientHeight/2}
function off(){stream?.getTracks().forEach(t=>t.stop());stream=null;$('cam').srcObject=null}
function reset(m='',ok){holding=false;job++;off();dots=[];same=[];undo=[];nest=0;mark=0;frame=null;set('idle');$('say').textContent=m;$('say').className=ok?'ok':'';for(const c of[$('pan'),$('shot')])c.removeAttribute('style')}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const draw=(src,w,h,sx=0,sy=0,sw=w,sh=h,max=CFG.long)=>{const k=Math.min(1,max/Math.max(sw,sh)),c=document.createElement('canvas');c.width=Math.round(sw*k);c.height=Math.round(sh*k);c.getContext('2d').drawImage(src,sx,sy,sw,sh,0,0,c.width,c.height);return c};
// follows the camera with small copies of the picture
function follower(){const p=new Sweep.Path(),a=document.createElement('canvas'),b=document.createElement('canvas');a.width=a.height=Sweep.N;const ax=a.getContext('2d',{willReadFrequently:true}),bx=b.getContext('2d',{willReadFrequently:true});
  return{path:p,add(v,w,h){if(!b.width||b.dataset.s!==w+'x'+h){const k=480/Math.max(w,h);b.width=Math.round(w*k);b.height=Math.round(h*k);b.dataset.s=w+'x'+h}bx.drawImage(v,0,0,b.width,b.height);ax.drawImage(b,0,0,Sweep.N,Sweep.N);
    // g: a small grey copy, used later to follow each hen from one part to the next
    const d=bx.getImageData(0,0,b.width,b.height).data,g=new Uint8Array(b.width*b.height);for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=.3*d[j]+.59*d[j+1]+.11*d[j+2];
    return{...p.add(ax.getImageData(0,0,Sweep.N,Sweep.N).data),sharp:Sweep.sharp(d,b.width,b.height),g,gw:b.width}}}}

// Opens the camera as wide as it can go. The 4:3 picture is the whole sensor; the usual 16:9 one is cut from it and shows less.
// Phones with an extra wide lens (0.5x) start on it, and a button switches back.
let far=true;try{far=localStorage.getItem('lens')!=='1'}catch{}
async function camera(){const size={width:{ideal:1920},height:{ideal:1440}},ask=x=>navigator.mediaDevices.getUserMedia({audio:false,video:{...x,...size}}),back={facingMode:{ideal:'environment'},.../Android/.test(navigator.userAgent)?{zoom:true}:{}};let st=await ask(back),lens=false;
  try{const t=st.getVideoTracks()[0],z=t.getCapabilities?.().zoom;
    if(z&&z.min<.95){lens=true;await t.applyConstraints({advanced:[{zoom:far?z.min:1}]})}
    else{const d=(await navigator.mediaDevices.enumerateDevices()).find(d=>d.kind==='videoinput'&&/ultra.?wide/i.test(d.label)&&!/front/i.test(d.label));if(d){lens=true;if(far&&t.getSettings().deviceId!==d.deviceId){t.stop();try{st=await ask({deviceId:{exact:d.deviceId}})}catch{st=await ask(back)}}}}}catch(e){console.warn(e)}
  return{st,lens}}

// kind: 'sweep' follows a moving phone, 'pic' takes one picture
let done=false,kind='sweep';
async function record(k=kind){kind=k;const me=++job;done=false;$('say').textContent='';let lens;
  try{const c=await camera();if(me!==job)return c.st.getTracks().forEach(t=>t.stop());stream=c.st;lens=c.lens}
  catch(e){return reset(e?.name==='NotAllowedError'?'The camera is blocked. Allow it in your browser settings, or use a saved video.':'No camera found here. Use a saved video or photo.')}
  const v=$('cam');v.srcObject=stream;set('rec');show('bLens',lens);$('bLens').textContent=far?'0.5×':'1×';if(kind==='pic'){$('bStop').textContent='Take';$('overN').textContent='Fit in all the hens';$('overT').textContent='Step back to see more, then press Take'}await v.play().catch(()=>{});for(let i=0;i<50&&!v.videoWidth;i++)await sleep(100);if(me!==job)return;if(!v.videoWidth)return reset('The camera did not start. Try again.');
  let f=follower(),P=[],best=new Map(),t0=performance.now(),size='',fast=0;
  if(kind==='pic'){while(!done){await sleep(50);if(me!==job)return}
    // a few pictures in one second: the hens move, so the count uses the best of them
    $('overN').textContent='Hold still';$('overT').textContent='Taking the picture';for(let i=0;i<6;i++){P.push({...f.add(v,v.videoWidth,v.videoHeight),t:i,pic:draw(v,v.videoWidth,v.videoHeight,0,0,v.videoWidth,v.videoHeight,1600)});await sleep(150);if(me!==job)return}
    off();return think({P,still:true,lost:0,get:async p=>p.pic},me)}
  while(!done){const t=performance.now()-t0;if(t>CFG.seconds*1000)break;const w=v.videoWidth,h=v.videoHeight;
    if(size&&size!==w+'x'+h){f=follower();P=[];best=new Map();t0=performance.now();size=w+'x'+h;continue}size=w+'x'+h; // the phone was turned: start again by itself
    const q=f.add(v,w,h),l=P.at(-1),sp=l?Math.hypot(q.x-l.x,q.y-l.y)/Math.max(.05,(t-l.t)/1000):0;q.t=t;P.push(q);
    // keep only the sharpest picture for each place, so the phone's memory does not fill up
    for(const k of['x'+Math.round(q.x/.12)+(Math.floor(t/12000)),'y'+Math.round(q.y/.12)+(Math.floor(t/12000))]){const o=best.get(k);if(!o||q.sharp>o.sharp){q.pic||=draw(v,w,h);q.uses=(q.uses||0)+1;if(o&&!--o.uses)o.pic=null;best.set(k,q)}}
    if(best.size>70)break;fast=!q.ok||sp>.5?5:Math.max(0,fast-1);
    $('overN').textContent=fast?'Slower':'Good';$('overT').textContent=fast?'Move the phone more slowly':'Keep moving to the other side';$('over').classList.toggle('bad2',!!fast);await sleep(Math.max(20,1000/CFG.live-(performance.now()-t0-t)));if(me!==job)return}
  $('over').classList.remove('bad2');off();think({P,lost:f.path.lost,get:async p=>p.pic},me)}

async function open(f){reset();const me=job,u=URL.createObjectURL(f),photo=f.type?f.type.startsWith('image/'):/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);let v;$('shot').width=$('shot').height=1;set('think');bar(.02);$('say').textContent=photo?'Opening the photo':'Opening the video';try{
  if(photo){const i=new Image();i.src=u;await i.decode();const w=i.naturalWidth,h=i.naturalHeight,P=[];
    // a panorama is one very wide picture: check it piece by piece
    if(w/h>2.1){const pw=h*1.5,n=Math.ceil((w-pw)/(pw*.55))+1;for(let k=0;k<n;k++){const x=k*(w-pw)/(n-1);P.push({x:x/pw,y:0,sharp:1,ok:true,pic:draw(i,w,h,x,0,pw,h)})}}else if(h/w>2.1){const ph=w*1.5,n=Math.ceil((h-ph)/(ph*.55))+1;for(let k=0;k<n;k++){const y=k*(h-ph)/(n-1);P.push({x:0,y:y/ph,sharp:1,ok:true,pic:draw(i,w,h,0,y,w,ph)})}}
    else P.push({x:0,y:0,sharp:1,ok:true,pic:draw(i,w,h,0,0,w,h,1600)});
    if(me===job)await think({P,all:true,lost:0,get:async p=>p.pic},me)}
  else{const till=(ok,ms)=>new Promise(r=>{const t0=performance.now(),c=()=>{if(ok()||v.error||performance.now()-t0>ms){clearInterval(i);r(!v.error&&ok())}},i=setInterval(c,15);c()});
    // iPhones only decode a video that is on the page and has been started once
    const mount=async()=>{if(v){v.removeAttribute('src');v.load();v.remove()}v=document.createElement('video');v.muted=true;v.playsInline=true;v.setAttribute('muted','');v.setAttribute('playsinline','');v.preload='auto';v.style.cssText='position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';document.body.append(v);
      v.src=u;v.load();if(!await till(()=>v.readyState>=1,20000))throw Error('read');if(v.readyState<2||!v.videoWidth){const p=v.play();await Promise.race([p?.catch(()=>{}),sleep(3000)])}v.pause();if(!await till(()=>v.readyState>=2,10000)||!v.videoWidth)throw Error('read')};
    await mount();let miss=0;
    const jump=async(t,ms)=>{let hit=false;const on=()=>hit=true;v.addEventListener('seeked',on,{once:true});v.currentTime=t;const ok=await till(()=>hit&&!v.seeking&&v.readyState>=2,ms);v.removeEventListener('seeked',on);return ok};
    // Safari can get stuck after a few hundred jumps: open the video again and carry on from the same place
    const go=async t=>{let ok=await jump(t,3000);if(!ok&&me===job){await mount();ok=await jump(t,5000)}miss=ok?0:miss+1;if(miss>3)throw Error('seek');return ok};
    const w=v.videoWidth,h=v.videoHeight,d=Number.isFinite(v.duration)?Math.min(v.duration,90):0,n=Math.max(1,Math.floor(d*(d<=20?CFG.fps*2:CFG.fps))),F=follower(),P=[];$('say').textContent='Reading the video';
    for(let i=0;i<n;i++){const t=(i+.5)*d/n,ok=!d||await go(t);if(me!==job)return;if(ok)P.push({...F.add(v,w,h),t});if(i%5===0){bar(i/n);frame=draw(v,w,h,0,0,w,h,640);paint()}}
    if(!P.length)throw Error('seek');await think({P,lost:F.path.lost,get:async p=>{if(d)await go(p.t);return draw(v,w,h)}},me)}
  }catch(e){console.warn(e);if(me===job)reset(photo?'This browser could not open that photo. Try a JPG photo or a video.':'This browser could not open that video. Try another browser, or press Start counting and record here.')}finally{if(v){v.removeAttribute('src');v.load();v.remove()}URL.revokeObjectURL(u)}}

// q: 1 turns the picture clockwise, 3 the other way
function turn(c,q){if(!q)return c;const o=document.createElement('canvas');o.width=c.height;o.height=c.width;const x=o.getContext('2d');x.translate(o.width/2,o.height/2);x.rotate(q*Math.PI/2);x.drawImage(c,-c.width/2,-c.height/2);return o}
// If the phone's rotation lock is on, a sideways video arrives lying on its side. The right way up is the one that shows hens.
async function upright(V){const s=p=>p.reduce((a,d)=>a+(d.c===0&&d.p>.3?d.p:0),0);const T=[0,0,0,0];for(const c of V)for(const q of[0,1,3])T[q]+=s(await look(turn(c,q),640));const q=T[1]>T[3]?1:3;return T[q]>T[0]*1.25+.5?q:0}

// Hens move, so use one real frame. Steady camera: the one at the upper quarter of the counts.
// Moving camera (counts differ a lot): the one that shows the most hens.
// Eggs do not move, so keep an egg that appears in at least a third of the frames.
self.combine=function(R){const hens=R.map(r=>r.filter(d=>d.c===0)),ord=hens.map((h,i)=>[h.length,i]).sort((a,b)=>a[0]-b[0]),top=ord.at(-1),mid=ord[Math.floor((ord.length-1)*.75)],moving=ord[0][0]<top[0]*.6,best=(moving?top:mid)[1],C=[];
  R.forEach((r,i)=>r.filter(d=>d.c===1).forEach(d=>{const c=C.find(c=>Math.hypot(c.x-d.x,c.y-d.y)<Math.max(d.w,d.h)*.6);if(c){if(i===best){c.x=d.x;c.y=d.y}c.s.add(i);c.p=Math.max(c.p,d.p);c.sure||=d.sure}else C.push({...d,s:new Set([i])})}));
  return{best,dots:[...hens[best],...C.filter(c=>moving?c.s.has(best):c.s.size>=Math.ceil(R.length/3))].map(d=>({c:d.c,x:d.x,y:d.y,sure:d.sure}))}};

// one wide picture from the views; each view fills the strip that it was counted in
// tall: the phone moved up or down, so x runs down the picture and y runs across
function wide(K,cut,V,tall,dots){const w=V[0].width,h=V[0].height,k=Math.min(1,900/(tall?w:h)),W=w*k,H=h*k,x0=K[0].x,y0=Math.min(...K.map(p=>p.y)),y1=Math.max(...K.map(p=>p.y)),c=document.createElement('canvas');c.width=Math.round(((tall?y1-y0:K.at(-1).x-x0)+1)*W);c.height=Math.round(((tall?K.at(-1).x-x0:y1-y0)+1)*H);const x=c.getContext('2d');x.fillStyle='#2a1508';x.fillRect(0,0,c.width,c.height);
  K.forEach((p,i)=>{const l=Math.max(0,cut[i]-p.x),r=Math.min(1,cut[i+1]-p.x);if(r>l)tall?x.drawImage(V[i],0,l*h,w,(r-l)*h,(p.y-y0)*W,(p.x+l-x0)*H,W,(r-l)*H+1):x.drawImage(V[i],l*w,0,(r-l)*w,h,(p.x+l-x0)*W,(p.y-y0)*H,(r-l)*W+1,H)});
  // a hen that was counted in another view than the one shown here: put its own picture under its dot
  for(const d of dots)if(d.r>0){const p=K[d.v],u=d.x-p.x,v=d.y-p.y,[a,b,m,n]=tall?[v,u,d.h,d.w]:[u,v,d.w,d.h],X=(tall?d.y-y0:d.x-x0)*W,Y=(tall?d.x-x0:d.y-y0)*H;x.save();x.beginPath();x.ellipse(X,Y,m*W/2,n*H/2,0,0,7);x.clip();x.drawImage(V[d.v],(a-m/2)*w,(b-n/2)*h,m*w,n*h,X-m*W/2,Y-n*H/2,m*W,n*H);x.restore()}
  return{c,at:d=>({c:d.c,sure:d.sure,x:(tall?d.y-y0:d.x-x0)*W/c.width,y:(tall?d.x-x0:d.y-y0)*H/c.height})}}

// Which hen in one view is which hen in the next: follows each one through the small grey pictures in between.
async function links(A,K,D,q){if(!A[0].g)return[];const F={w:A[0].gw,h:A[0].g.length/A[0].gw,P:A,g:A.map(p=>p.g)},n=K.map(k=>A.findIndex(p=>p.g===k.g)),T=[],
    back=l=>q===1?l.map(d=>({...d,x:d.y,y:1-d.x,w:d.h,h:d.w})):q===3?l.map(d=>({...d,x:1-d.y,y:d.x,w:d.h,h:d.w})):l;
  $('say').textContent='Checking that no hen is counted twice';for(let i=1;i<K.length;i++){await sleep(20);T.push(Sweep.link(F,n[i-1],n[i],back(D[i-1]),back(D[i])))}return T}

async function think(src,me){let slow=src.lost>0;dots=[];same=[];undo=[];const first=await src.get(src.P.find(p=>p.pic)||src.P[0]);if(me!==job)return;frame=first;set('think');bar(.03);paint();$('say').textContent=model==='wait'?'Getting the counter ready…':'Counting…';holding=true;await loaded();holding=false;if(me!==job)return;
  if(model==='fail'){set('result');$('say').textContent='The counter could not load. Tap each hen to mark it.';return refresh(true)}
  try{let P=src.P,q=0;const have=()=>P.filter(p=>p.pic||!src.P.some(o=>o.pic));
    if(P.length){const h=have(),n=h.length,pk=(a,b)=>h.slice(Math.floor(n*a),Math.max(Math.floor(n*a)+1,Math.floor(n*b))).reduce((x,y)=>y.sharp>x.sharp?y:x),T=[...new Set(n>5?[pk(.2,.5),pk(.5,.8)]:[h[n>>1]])],V=[];for(const t of T)V.push(await src.get(t));q=await upright(V);if(me!==job)return}
    if(q===1)P=P.map(p=>({...p,x:-p.y,y:p.x}));if(q===3)P=P.map(p=>({...p,x:p.y,y:-p.x}));
    const swap=l=>l.map(p=>({...p,x:p.y,y:p.x,w:p.h,h:p.w})),span=k=>{const l=P.filter(p=>p.ok).map(p=>p[k]);return Math.max(...l)-Math.min(...l)},tall=!src.still&&span('y')>.2&&span('y')>span('x');if(tall)P=swap(P);
    let K;if(src.all)K=P;else{const A=Sweep.pass(P),X=A.map(p=>p.x),r=Math.max(...X)-Math.min(...X),keep=l=>l.filter(p=>p.pic||!src.P.some(o=>o.pic));
      if(src.still||r<.2){const h=keep(P),n=h.length;K=n<3?h:[0,1,2].map(i=>h.slice(Math.floor(i*n/3),Math.floor((i+1)*n/3)).reduce((x,y)=>y.sharp>x.sharp?y:x));K.still=true}else K=Sweep.choose(keep(A));self.sweepInfo={range:r,from:A[0].t,to:A.at(-1).t,turn:q,tall,views:K.length}}
    const V=[],D=[];let i=0;for(const p of K){$('say').textContent=K.length>1?`Counting: part ${++i} of ${K.length}`:'Counting…';bar(K.length>1?(i-.5)/K.length:.5);const c=turn(await src.get(p),q);if(me!==job)return;frame=c;paint();const d=await look(c);if(me!==job)return;V.push(c);D.push(d)}
    if(K.still){const c=combine(D);frame=V[c.best];dots=c.dots;slow=false}else if(K.length===1){frame=V[0];dots=D[0].map(d=>({c:d.c,x:d.x,y:d.y,sure:d.sure}))}
    else{const j=Sweep.join(K,tall?D.map(swap):D,await links(src.P,K,D,q)),m=wide(j.K,j.cut,V,tall,j.dots);if(me!==job)return;frame=m.c;dots=j.dots.map(m.at);same=j.dots.flatMap(d=>d.again).map(m.at)}
    set('result');refresh();if(slow)$('say').textContent='The phone moved too fast in one place, so some hens may be missing. Count again more slowly.'}
  catch(e){console.warn(e);if(me!==job)return;set('result');$('say').textContent='Counting did not work on this phone. Tap each hen to mark it.';refresh(true)}}

const N=c=>dots.filter(d=>d.c===c).length,hens=()=>N(0)+nest;
function paint(){if(!frame||state==='idle')return;fit();const c=$('shot'),x=c.getContext('2d');if(c.width!==frame.width||c.height!==frame.height){c.width=frame.width;c.height=frame.height}x.drawImage(frame,0,0);const u=c.width/Math.max(1,c.getBoundingClientRect().width||390);
  // the same hen seen a second time: an empty ring, not counted
  for(const d of same){const X=d.x*c.width,Y=d.y*c.height;for(const[l,s]of[[2.2,'#0008'],[1,'#fff']]){x.beginPath();x.arc(X,Y,2.8*u,0,7);x.lineWidth=l*u;x.strokeStyle=s;x.stroke()}}
  for(const d of dots){x.beginPath();const X=d.x*c.width,Y=d.y*c.height;d.c?x.ellipse(X,Y,2.3*u,3.2*u,0,0,7):x.arc(X,Y,2.6*u,0,7);x.fillStyle=d.c?'#1677ff':d.sure?'#12a05f':'#ffc629';x.fill();x.lineWidth=.9*u;x.strokeStyle='#fff';x.stroke()}}
function refresh(quiet){paint();show('kSame',same.length>0);$('nest').textContent=nest;$('mHen').setAttribute('aria-pressed',!mark);$('mEgg').setAttribute('aria-pressed',!!mark);$('bUndo').disabled=!undo.length;
  const h=hens(),t=Store.total(),y=dots.filter(d=>!d.c&&!d.sure).length;$('overN').textContent=`${h} of ${t} hens`;$('overT').textContent=pl(N(1),'egg');if(quiet)return;
  $('say').textContent=(h===t?(y?'Same as your total.':'All here.'):h<t?`${t-h} not seen. Tap any hen without a dot, or count again.`:`${h-t} more than your total. Tap a wrong dot to remove it.`)+(y?` Check the ${y===1?'yellow dot':y+' yellow dots'}.`:'')}
const step=()=>undo.push({dots:[...dots],nest});
$('shot').onclick=e=>{if(state!=='result')return;const r=$('shot').getBoundingClientRect(),X=e.clientX-r.left,Y=e.clientY-r.top;let b=-1,m=11;dots.forEach((d,i)=>{const q=Math.hypot(d.x*r.width-X,d.y*r.height-Y);if(d.c===mark&&q<m){m=q;b=i}});step();b>=0?dots.splice(b,1):dots.push({c:mark,x:X/r.width,y:Y/r.height,sure:true});refresh()};
$('bUndo').onclick=()=>{const u=undo.pop();if(u){dots=u.dots;nest=u.nest;refresh()}};
$('mHen').onclick=()=>{mark=0;refresh()};$('mEgg').onclick=()=>{mark=1;refresh()};
$('zIn').onclick=()=>setZoom(zoom*1.5);$('zOut').onclick=()=>setZoom(zoom/1.5);
$('bClose').onclick=async()=>{if(state==='rec')return reset('Stopped. Nothing was saved.');if(await ask({t:'Close this count?',p:'It has not been saved.',b:[[1,'Close without saving',1],[null,'Go back']]}))reset()};
$('nPlus').onclick=()=>{step();nest++;refresh()};$('nMinus').onclick=()=>{if(nest){step();nest--;refresh()}};
$('bCount').onclick=()=>record('sweep');$('bPic').onclick=()=>record('pic');$('bLens').onclick=()=>{far=!far;try{localStorage.setItem('lens',far?'0':'1')}catch{}off();record()};$('bStop').onclick=()=>state==='rec'?done=true:reset('Stopped. Nothing was saved.');$('bAgain').onclick=()=>{reset();record()};
// The box is cleared only when the file is finished with, because clearing it early can drop the file in some browsers.
$('file').onchange=()=>{const f=$('file').files[0];if(f)open(f).finally(()=>{$('file').value=''})};
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer?.files[0];if(f&&state==='idle'&&view==='count')open(f)});
$('bSave').onclick=async()=>{let h=hens();const t=Store.total(),g=N(1);let died=0,extra=0;
  if(h<t){const a=await ask({t:`${pl(t-h,'hen')} not seen`,p:'What happened?',b:[['again','Count again',1],['here',t-h===1?'It is here, just hidden':'All are here, some were hidden'],['miss','Still missing'],['died',t-h===1?'It died':'They died'],[null,'Go back']]});if(!a)return;if(a.v==='again'){reset();return record()}if(a.v==='died')died=t-h;if(a.v==='here')h=t}
  if(h>t){const a=await ask({t:`${h-t} more than your total`,p:`Your total is ${t}. Did you get new hens?`,b:[['keep','No, keep my total',1],['more',`Yes, change it to ${h}`],[null,'Go back']]});if(!a)return;if(a.v==='more')extra=h-t}
  if(died)Store.add('died',died);if(extra)Store.add('new',extra);if(!kept(Store.add('count',h)))return;
  // the same eggs can be filmed twice in a day, so keep the larger number, never the sum
  const d=D(Date.now());if(g>Store.eggs(d))Store.setEggs(d,g);reset(`Saved: ${pl(h,'hen')}, ${pl(g,'egg')}.`,true);navigator.storage?.persist?.()};

// ---- today
function today(){$('tDate').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'});const t=D(Date.now()),m=Store.missing(),l=Store.last();$('tTotal').textContent=Store.total();$('tEggs').textContent=Store.eggs(t);show('tWarn',m>0);$('tWarnT').textContent=`${pl(m,'hen')} missing since the last count`;
  $('tLast').textContent=l?`Last count: ${l.n}, ${new Date(l.at).toLocaleString(undefined,{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}`:'No count yet. Press Count to do the first one.'}
const egg=n=>{const t=D(Date.now());kept(Store.setEggs(t,Store.eggs(t)+n));today()};$('ePlus').onclick=()=>egg(1);$('eMinus').onclick=()=>egg(-1);
$('bFound').onclick=()=>{kept(Store.add('found',Store.missing()));today()};
$('bTotal').onclick=async()=>{const s=Store.log.find(e=>e.k==='start'),t=Store.total(),a=await ask({t:'How many hens do you have?',p:'This corrects your total. For a death or a new hen, use the buttons below it.',n:t,check:x=>s.n+x-t<0?'Use “Hen died” for this.':'',b:[[1,'Save',1],[null,'Cancel']]});if(a){kept(Store.edit(s.id,s.n+a.n-t));today()}};
$('bDied').onclick=async()=>{const a=await ask({t:'How many hens died?',n:1,check:x=>!x?'Enter 1 or more.':x>Store.total()?`You only have ${Store.total()}.`:'',b:[[1,'Save',1],[null,'Cancel']]});if(a){kept(Store.add('died',a.n));today()}};
$('bNew').onclick=async()=>{const a=await ask({t:'How many new hens?',n:1,check:x=>x?'':'Enter 1 or more.',b:[[1,'Save',1],[null,'Cancel']]});if(a){kept(Store.add('new',a.n));today()}};

// ---- history
const NAME={start:'Starting number',count:'Hens counted',died:'Hens died',new:'New hens',found:'Missing hens found'};
function history(){const y=mon.getFullYear(),m=mon.getMonth(),lead=(new Date(y,m,1).getDay()+6)%7,len=new Date(y,m+1,0).getDate(),now=D(Date.now());$('mName').textContent=mon.toLocaleDateString(undefined,{month:'long',year:'numeric'});$('mNext').disabled=D(new Date(y,m+1,1))>now;
  const C=['M','T','W','T','F','S','S'].map(x=>{const e=document.createElement('span');e.textContent=x;return e});for(let i=0;i<lead;i++)C.push(document.createElement('span'));
  for(let d=1;d<=len;d++){const k=D(new Date(y,m,d)),L=Store.log.filter(e=>D(e.at)===k),c=L.findLast(e=>e.k==='count'),e=document.createElement('button'),s=document.createElement('small');e.textContent=d;s.textContent=c?c.n:Store.hasEggs(k)?Store.eggs(k)+' eg':'';e.append(s);e.disabled=k>now;e.className=(L.length||Store.hasEggs(k)?'has ':'')+(k===now&&Store.missing()?'miss':'');e.setAttribute('aria-pressed',k===pick);e.setAttribute('aria-label',new Date(y,m,d).toDateString()+(c?`, ${c.n} hens`:''));e.onclick=()=>{pick=k;history()};C.push(e)}
  $('cal').replaceChildren(...C);
  const[a,b,c]=pick.split('-').map(Number),h=document.createElement('h2');h.textContent=new Date(a,b-1,c).toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'});const L=document.createElement('div');L.className='card';const R=[];
  const row=(t,sub,n,ed,de)=>{const r=document.createElement('div'),l=document.createElement('span'),q=document.createElement('div');r.className='line';l.textContent=`${t}: ${n}`;if(sub){const s=document.createElement('small');s.className='soft';s.textContent=' '+sub;l.append(s)}q.className='seg';for(const[x,f]of[['Edit',ed],['Delete',de]])if(f){const z=document.createElement('button');z.textContent=x;z.onclick=f;q.append(z)}r.append(l,q);R.push(r)};
  if(Store.hasEggs(pick))row('Eggs','',Store.eggs(pick),async()=>{const v=await ask({t:'Eggs that day',n:Store.eggs(pick),b:[[1,'Save',1],[null,'Cancel']]});if(v){kept(Store.setEggs(pick,v.n));history()}},async()=>{if(await sure()){Store.delEggs(pick);history()}});
  for(const e of Store.log.filter(e=>D(e.at)===pick))row(NAME[e.k],new Date(e.at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}),e.n,e.k==='found'?null:async()=>{const v=await ask({t:NAME[e.k],n:e.n,check:x=>{const d=e.k==='died'?e.n-x:e.k==='count'?0:x-e.n;return Store.total()+d<0?'Your total would go below zero.':''},b:[[1,'Save',1],[null,'Cancel']]});if(v){kept(Store.edit(e.id,v.n));history()}},e.k==='start'?null:async()=>{if(e.k==='new'&&Store.total()<e.n)return ask({t:'Cannot delete this',p:'Your total would go below zero.',b:[[1,'OK',1]]});if(await sure()){Store.del(e.id);history()}});
  if(!R.length){const p=document.createElement('p');p.className='soft';p.textContent='Nothing saved on this day.';R.push(p)}L.append(...R);$('day').replaceChildren(h,L)}
const sure=()=>ask({t:'Delete this record?',p:'This cannot be undone.',b:[[1,'Delete',1],[null,'Keep it']]});
$('mPrev').onclick=()=>{mon=new Date(mon.getFullYear(),mon.getMonth()-1,1);history()};$('mNext').onclick=()=>{mon=new Date(mon.getFullYear(),mon.getMonth()+1,1);history()};
$('bBackup').onclick=()=>{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([Store.dump()],{type:'application/json'}));a.href=u;a.download=`hens-${D(Date.now())}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
$('rest').onchange=async()=>{const f=$('rest').files[0];$('rest').value='';if(!f)return;let x;try{x=JSON.parse(await f.text())}catch{}if(!Store.ok(x))return ask({t:'That is not a backup file',p:'Choose a file made with the Backup button.',b:[[1,'OK',1]]});if(await ask({t:'Restore this backup?',p:'It replaces everything saved on this phone now.',b:[[1,'Restore',1],[null,'Cancel']]})){kept(Store.load(x));history()}};

// ---- start
function route(){const v=['count','today','history'].find(v=>'#'+v===location.hash)||'count';if(v!=='count'&&(state==='rec'||state==='think'))reset('Stopped. Nothing was saved.');view=v;for(const k of['count','today','history'])show('v-'+k,k===v);for(const a of document.querySelectorAll('nav a'))a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');if(v==='today')today();if(v==='history')history();if(v==='count'&&state==='result')refresh();scrollTo(0,0)}
addEventListener('hashchange',route);addEventListener('resize',paint);document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='rec')reset('Stopped, because the page was hidden.');else if(!document.hidden)route()});
{const F=[[52,128,40,'#fbf6ea'],[96,146,46,'#8a4a22'],[134,122,36,'#2b2b2e'],[168,148,48,'#fbf6ea'],[206,126,38,'#a55a2a'],[226,54,28,'#2b2b2e'],[262,150,46,'#3a3230'],[274,54,28,'#a55a2a'],[312,132,42,'#fbf6ea'],[20,152,44,'#a55a2a']],ns='http://www.w3.org/2000/svg',mk=(t,a)=>{const e=document.createElementNS(ns,t);for(const k in a)e.setAttribute(k,a[k]);return e};
for(const[x,y,z,c]of F.sort((a,b)=>a[1]-b[1])){const h=mk('use',{href:'#hen',x:x-z/2,y:y-z/2,width:z,height:z});h.style.color=c;const m=mk('circle',{cx:x,cy:y+2,r:3,class:'mark'});m.style.animationDelay=(-.4+x/360*4.6)+'s';$('flock').append(h,m)}}
set('idle');route();
(async()=>{while(!Store.started()){const a=await ask({t:'How many hens do you have?',p:'Your best guess is fine. You can change it later in Today.',n:'',b:[[1,'Start',1]]});if(a&&!kept(Store.add('start',a.n)))break}route()})();
}
