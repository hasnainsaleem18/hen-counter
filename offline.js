// Saves the app on the phone so it works without internet. The first visit reloads once,
// which also lets the counter use more than one processor core.
if('serviceWorker'in navigator&&isSecureContext)navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
  if(!self.crossOriginIsolated&&!sessionStorage.getItem('iso')){sessionStorage.setItem('iso','1');location.reload()}}).catch(()=>{});
