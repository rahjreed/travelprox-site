let offer=null;const install=document.getElementById('installArcade');
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();offer=e;install.hidden=false;});
install?.addEventListener('click',async()=>{if(!offer)return;const prompt=offer;offer=null;install.hidden=true;await prompt.prompt();});
window.addEventListener('appinstalled',()=>{if(install)install.hidden=true;offer=null;});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
