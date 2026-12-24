// Finds hens (and eggs) in one picture. Runs in the background so the page stays smooth.
importScripts('config.js','vendor/ort.webgpu.min.js');
ort.env.wasm.wasmPaths=new URL('vendor/',location.href).href;
ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;
const M=[{c:CFG}];let how='wasm',got=0;
async function get(f){const r=await fetch(f);if(!r.ok)throw Error(f+' '+r.status);const rd=r.body.getReader(),parts=[];for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;postMessage({t:'load',mb:got/1e6})}return new Uint8Array(await new Blob(parts).arrayBuffer())}
const make=(m,ep)=>ort.InferenceSession.create(m.buf,{executionProviders:[ep]});
async function load(){for(const m of M)m.buf=await get(m.c.file);
  if(navigator.gpu&&!/[?&]cpu/.test(location.search))try{for(const m of M){m.s=await make(m,'webgpu');await infer(m,new Float32Array(3*64*64),64,64)}how='webgpu'}catch{how='wasm'}
  if(how==='wasm'){for(const m of M)m.s=await make(m,'wasm');M.forEach(m=>m.buf=null)}}
async function infer(m,x,w,h){const o=await m.s.run({[m.s.inputNames[0]]:new ort.Tensor('float32',x,[1,3,h,w])}),t=o[m.s.outputNames[0]];return{d:t.data,n:t.dims[2]}}
// Of two boxes on the same bird keep the stronger one. That includes a box that lies wholly inside the other.
function nms(l){l.sort((a,b)=>b.p-a.p);const keep=[];for(const a of l){if(!keep.some(b=>{const w=Math.min(a.x+a.w/2,b.x+b.w/2)-Math.max(a.x-a.w/2,b.x-b.w/2),h=Math.min(a.y+a.h/2,b.y+b.h/2)-Math.max(a.y-a.h/2,b.y-b.h/2);return w>0&&h>0&&(w*h/(a.w*a.h+b.w*b.h-w*h)>CFG.iou||a.c===0&&w*h>CFG.inside*Math.min(a.w*a.h,b.w*b.h))}))keep.push(a)}return keep}
async function look(bmp,long){const m=M[0],k=(long||CFG.long)/Math.max(bmp.width,bmp.height),w=Math.max(32,Math.round(bmp.width*k/32)*32),h=Math.max(32,Math.round(bmp.height*k/32)*32),cv=new OffscreenCanvas(w,h),cx=cv.getContext('2d',{willReadFrequently:true});
  cx.imageSmoothingQuality='high';cx.drawImage(bmp,0,0,w,h);const p=cx.getImageData(0,0,w,h).data,A=w*h,x=new Float32Array(3*A);for(let i=0,j=0;i<A;i++,j+=4){x[i]=p[j]/255;x[A+i]=p[j+1]/255;x[2*A+i]=p[j+2]/255}
  const{d,n}=await infer(m,x,w,h);return CFG.find.flatMap(f=>{const l=[],c=(4+f.cls)*n;for(let i=0;i<n;i++)if(d[c+i]>=f.maybe&&!(f.c===1&&d[n+i]/h<CFG.eggTop))l.push({c:f.c,p:d[c+i],sure:d[c+i]>=f.sure,x:d[i]/w,y:d[n+i]/h,w:d[2*n+i]/w,h:d[3*n+i]/h});return nms(l)})}
let q=load().then(()=>postMessage({t:'ready',how}),e=>postMessage({t:'fail',m:String(e?.message||e)}));
onmessage=e=>{q=q.then(async()=>{const{id,bmp,long}=e.data;try{let d;try{d=await look(bmp,long)}catch(x){if(how!=='webgpu')throw x;for(const m of M)m.s=await make(m,'wasm');how='wasm';d=await look(bmp,long)}postMessage({t:'done',id,d})}catch(x){postMessage({t:'done',id,err:String(x?.message||x)})}bmp.close()})};
