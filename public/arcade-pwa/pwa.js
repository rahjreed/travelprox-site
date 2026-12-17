let offer = null;
const install = document.getElementById('installArcade');
const dialog = document.getElementById('installDialog');
const standalone = matchMedia('(display-mode: standalone)');
const installKey = 'coconut-escape-installed:' + location.pathname.replace(/\/$/, '');
let installConfirmed = false;
try { installConfirmed = localStorage.getItem(installKey) === 'yes'; } catch {}
const installed = () => installConfirmed || standalone.matches || navigator.standalone === true;
function rememberInstall(value) {
  installConfirmed = value;
  try {
    if (value) localStorage.setItem(installKey, 'yes');
    else localStorage.removeItem(installKey);
  } catch {}
  syncInstallButton();
}

function syncInstallButton() {
  if (install) install.hidden = installed();
}
syncInstallButton();
standalone.addEventListener?.('change', syncInstallButton);
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  offer = event;
  rememberInstall(false);
});
install?.addEventListener('click', async () => {
  if (!offer) {
    dialog.showModal();
    return;
  }
  const prompt = offer;
  offer = null;
  install.disabled = true;
  try {
    await prompt.prompt();
    if ((await prompt.userChoice).outcome === 'accepted') rememberInstall(true);
  } catch {
    dialog.showModal();
  } finally {
    install.disabled = false;
  }
});
window.addEventListener('appinstalled', () => {
  offer = null;
  if (dialog?.open) dialog.close();
  rememberInstall(true);
});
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
