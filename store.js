// Records. The hen total is never stored: it is always start + new - died.
{
const KEY='hen-counter-v1';let s={v:1,log:[],eggs:{}};
const ok=x=>x&&x.v===1&&Array.isArray(x.log)&&x.eggs&&typeof x.eggs==='object'&&!Array.isArray(x.eggs)&&
  x.log.every(e=>e&&typeof e.id==='string'&&['start','new','died','count','found'].includes(e.k)&&Number.isInteger(e.n)&&e.n>=0&&Number.isFinite(e.at))&&
  Object.entries(x.eggs).every(([d,n])=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isInteger(n)&&n>=0);
try{const x=JSON.parse(localStorage.getItem(KEY));if(ok(x))s=x}catch{}
const day=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(s));return true}catch{return false}};
const sum=(l,k)=>l.filter(e=>e.k===k).reduce((a,e)=>a+e.n,0);
self.Store={day,ok,
  get log(){return s.log},started:()=>s.log.some(e=>e.k==='start'),
  total:()=>sum(s.log,'start')+sum(s.log,'new')-sum(s.log,'died'),
  // hens missing since the last count; later deaths and new hens do not change that
  missing(){const i=s.log.findLastIndex(e=>e.k==='count');if(i<0)return 0;const a=s.log.slice(i+1);if(a.some(e=>e.k==='found'))return 0;return Math.max(0,this.total()-(s.log[i].n+sum(a,'new')-sum(a,'died')))},
  last:()=>s.log.findLast(e=>e.k==='count'),
  add(k,n){s.log.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),at:Date.now(),k,n});return save()},
  edit(id,n){s.log.find(e=>e.id===id).n=n;return save()},
  del(id){s.log=s.log.filter(e=>e.id!==id);return save()},
  eggs:d=>s.eggs[d]||0,hasEggs:d=>d in s.eggs,setEggs(d,n){s.eggs[d]=Math.max(0,n);return save()},delEggs(d){delete s.eggs[d];return save()},
  dump:()=>JSON.stringify(s),load(x){if(!ok(x))return false;const o=s;s=x;if(save())return true;s=o;return false}};
}
