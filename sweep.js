// Turns a slow sideways sweep into one wide picture, so every hen is counted once.
// Positions are in picture widths (x) and picture heights (y).
{
const N=128,cosT=new Float32Array(N/2),sinT=new Float32Array(N/2),hann=new Float32Array(N),rev=new Uint8Array(N);
for(let i=0;i<N/2;i++){cosT[i]=Math.cos(2*Math.PI*i/N);sinT[i]=Math.sin(2*Math.PI*i/N)}
for(let i=0;i<N;i++){hann[i]=.5-.5*Math.cos(2*Math.PI*i/(N-1));let r=0;for(let b=0;b<7;b++)r|=(i>>b&1)<<(6-b);rev[i]=r}
function line(re,im,o,s,inv){for(let i=0;i<N;i++){const j=rev[i];if(j>i){const a=o+i*s,b=o+j*s;let t=re[a];re[a]=re[b];re[b]=t;t=im[a];im[a]=im[b];im[b]=t}}
  for(let L=2;L<=N;L*=2){const h=L/2,q=N/L;for(let i=0;i<N;i+=L)for(let k=0;k<h;k++){const c=cosT[k*q],d=inv?sinT[k*q]:-sinT[k*q],a=o+(i+k)*s,b=a+h*s,x=re[b]*c-im[b]*d,y=re[b]*d+im[b]*c;re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y}}}
function fft(re,im,inv){for(let y=0;y<N;y++)line(re,im,y*N,1,inv);for(let x=0;x<N;x++)line(re,im,x,N,inv)}
// small grey copy of a picture, ready for comparing; px is RGBA, N by N
function prep(px){const g=new Float32Array(N*N),im=new Float32Array(N*N);let m=0;for(let i=0;i<N*N;i++)m+=g[i]=.3*px[4*i]+.59*px[4*i+1]+.11*px[4*i+2];m/=N*N;let s=0;
  for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=y*N+x,l=4*g[i]-g[i-1]-g[i+1]-g[i-N]-g[i+N];s+=l*l}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)g[y*N+x]=(g[y*N+x]-m)*hann[x]*hann[y];fft(g,im,false);return{re:g,im,sharp:s/N/N}}
// how far the scene moved from a to b, and how sure that is (0 to 1)
function shift(a,b){const re=new Float32Array(N*N),im=new Float32Array(N*N);for(let i=0;i<N*N;i++){const fx=Math.min(i%N,N-i%N),fy=Math.min(i/N|0,N-(i/N|0)),x=a.re[i]*b.re[i]+a.im[i]*b.im[i],y=a.im[i]*b.re[i]-a.re[i]*b.im[i],m=Math.hypot(x,y)||1,w=Math.exp(-(fx*fx+fy*fy)/(2*22*22));re[i]=x/m*w;im[i]=y/m*w}
  fft(re,im,true);let p=0,tot=0;for(let i=0;i<N*N;i++)if(re[i]>re[p])p=i;const X=p%N,Y=p/N|0,at=(x,y)=>re[((y+N)%N)*N+(x+N)%N],sub=(l,c,r)=>{const d=l-2*c+r;return d?Math.max(-.5,Math.min(.5,(l-r)/(2*d))):0};
  for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)tot+=Math.max(0,at(X+x,Y+y));let W=0;for(let i=0;i<N*N;i++)W+=Math.max(0,re[i]);
  const dx=X+sub(at(X-1,Y),re[p],at(X+1,Y)),dy=Y+sub(at(X,Y-1),re[p],at(X,Y+1));return{dx:(dx>N/2?dx-N:dx)/N,dy:(dy>N/2?dy-N:dy)/N,sure:tot/W}}
// follows the camera; compares with a fixed reference until it has moved a fifth of a picture, so errors do not add up
class Path{constructor(){this.x=this.y=0;this.ref=null;this.lost=0}
  add(px){const f=prep(px);if(!this.ref){this.ref={f,x:0,y:0};this.last=f;return{x:0,y:0,sharp:f.sharp,ok:true}}
    let s=shift(this.ref.f,f),bx=this.ref.x,by=this.ref.y;if(s.sure<Path.MIN){s=shift(this.last,f);bx=this.x;by=this.y;this.ref=null}
    const ok=s.sure>=Path.MIN;if(ok){this.x=bx+s.dx;this.y=by+s.dy}else this.lost++;
    if(!this.ref||Math.abs(s.dx)>.2||Math.abs(s.dy)>.2)this.ref={f,x:this.x,y:this.y};this.last=f;return{x:this.x,y:this.y,sharp:f.sharp,ok}}}
Path.MIN=.035; // unrelated pictures score about .01, the same shed .05 or more
// choose few, sharp views that cover the whole sweep. P: [{x,sharp}]
function choose(P,gap=.5){const s=[...P].sort((a,b)=>a.x-b.x),n=s.length;if(!n)return[];const med=s.map(p=>p.sharp).sort((a,b)=>a-b)[n>>1]||1,lo=s[0].x,hi=s[n-1].x,cost=p=>.12+.3*Math.min(6,med/Math.max(p.sharp,1e-6)),B=[],F=[];
  for(let i=0;i<n;i++){B[i]=s[i].x-lo<=.12?0:Infinity;F[i]=-1;for(let j=0;j<i;j++){const g=s[i].x-s[j].x,c=B[j]+(g>gap?40*(g-gap):0);if(c<B[i]){B[i]=c;F[i]=j}}B[i]+=cost(s[i])}
  let e=-1;for(let i=0;i<n;i++)if(hi-s[i].x<=.12&&(e<0||B[i]<B[e]))e=i;const o=[];for(;e>=0;e=F[e])o.unshift(s[e]);return o}
// D[i]: detections in view i, 0..1 inside that view. Returns dots in sweep positions and the seams.
function join(K,D){K=K.map(k=>({...k}));const n=K.length,mid=d=>[d.x,d.y];
  for(let i=1;i<n;i++){const a=D[i-1].filter(d=>!d.c),b=D[i].filter(d=>!d.c);if(a.length<3||b.length<3)continue;let best=[0,0,0,0];const ox=K[i].x-K[i-1].x,oy=K[i].y-K[i-1].y;
    for(const u of a)for(const w of b){const ex=u.x-w.x-ox,ey=u.y-w.y-oy;if(Math.abs(ex)>.12||Math.abs(ey)>.08)continue;let m=0,r=0;for(const q of b){let z=1;for(const p of a)z=Math.min(z,Math.max(Math.abs(p.x-q.x-ox-ex),Math.abs(p.y-q.y-oy-ey)));if(z<.02){m++;r+=z}}if(m>best[0]||m===best[0]&&r<best[3])best=[m,ex,ey,r]}
    if(best[0]>=3)for(let j=i;j<n;j++){K[j].x+=best[1];K[j].y+=best[2]}}
  const cut=[];for(let i=0;i<=n;i++)cut.push(i===0?-Infinity:i===n?Infinity:(K[i-1].x+K[i].x)/2+.5);
  // A hen on a seam can fall just outside both strips, so look a little past each seam, then drop the doubles.
  const M=.07,all=[],keep=[];D.forEach((l,i)=>l.forEach(d=>{const x=K[i].x+d.x,o=Math.max(cut[i]-x,x-cut[i+1],0);if(o<M)all.push({...d,x,y:K[i].y+d.y,v:i,o})}));all.sort((a,b)=>(a.o>0)-(b.o>0)||b.p-a.p);
  for(const a of all)if(!keep.some(b=>{if(a.v===b.v||a.c!==b.c)return false;const w=Math.min(a.x+a.w/2,b.x+b.w/2)-Math.max(a.x-a.w/2,b.x-b.w/2),h=Math.min(a.y+a.h/2,b.y+b.h/2)-Math.max(a.y-a.h/2,b.y-b.h/2);return w>0&&h>0&&w*h/Math.min(a.w*a.h,b.w*b.h)>(a.o||b.o?.35:.5)}))keep.push(a);return{K,cut,dots:keep}}
// The part of the recording that goes from one end to the other, once. Small swings back are fine.
// Going all the way back over the same hens would count them twice, so that part is left out.
function pass(P){let best=[0,0,-1];for(const s of[1,-1]){let i=0;for(let j=0;j<P.length;j++){if(!P[j].ok||s*P[j].x<=s*P[i].x)i=j;const r=s*(P[j].x-P[i].x);if(r>best[2]+.02)best=[i,j,r]}}return P.slice(best[0],best[1]+1)}
// how sharp a picture is; px is RGBA
function sharp(px,w,h){let s=0,m=0;const g=new Float32Array(w*h);for(let i=0;i<w*h;i++)m+=g[i]=.3*px[4*i]+.59*px[4*i+1]+.11*px[4*i+2];for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,l=4*g[i]-g[i-1]-g[i+1]-g[i-w]-g[i+w];s+=l*l}return s/(m*m/(w*h)+1)}
const api={N,prep,shift,Path,choose,join,pass,sharp};if(typeof module==='object')module.exports=api;else self.Sweep=api;
}
