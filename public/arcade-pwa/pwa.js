let offer=null;const install=document.getElementById('installArcade');
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();offer=e;install.hidden=false;});
install?.addEventListener('click',async()=>{if(!offer)return;const prompt=offer;offer=null;install.hidden=true;await prompt.prompt();});
window.addEventListener('appinstalled',()=>{if(install)install.hidden=true;offer=null;});
if('serviceWorker' in navigator){
  const update=document.getElementById('updateArcade');
  let refreshing=false,requested=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(requested&&!refreshing){refreshing=true;location.reload();}
  });
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
    const show=()=>{if(update)update.hidden=!reg.waiting;};
    show();
    reg.addEventListener('updatefound',()=>{reg.installing?.addEventListener('statechange',show);});
    update?.addEventListener('click',()=>{if(reg.waiting){if(!window.dispatchEvent(new Event('coconut-before-update',{cancelable:true}))){alert('Your saved progress could not be confirmed. Please try Save & Exit before updating.');return;}requested=true;reg.waiting.postMessage({type:'ACTIVATE_ARCADE_UPDATE'});}else reg.update().catch(()=>{});});
    reg.update().catch(()=>{});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{});});
  }).catch(()=>{});
}
