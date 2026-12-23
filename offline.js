// Saves the app on the phone so it works without internet, then starts it.
// The very first visit needs one reload, which lets the counter use more than one processor core.
// It happens behind the "Setting up" screen, before anything can be pressed. After that the page never reloads by itself.
{
let begun=false;
const begin=()=>{if(begun)return;begun=true;document.getElementById('boot').remove();for(const f of['config.js','sweep.js','store.js','app.js']){const s=document.createElement('script');s.src=f;s.async=false;document.body.append(s)}};
const can='serviceWorker'in navigator&&isSecureContext;let tried=true;try{tried=!!sessionStorage.getItem('iso')}catch{}
const ready=can?navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready):Promise.resolve();
if(!can||self.crossOriginIsolated||tried){ready.catch(()=>{});begin()}
else{const t=setTimeout(begin,12000);ready.then(()=>{if(begun)return;clearTimeout(t);begun=true;sessionStorage.setItem('iso','1');location.reload()}).catch(()=>{clearTimeout(t);begin()})}
}
