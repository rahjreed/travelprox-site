import {games} from './registry.js';
import {Game} from '/signature/runtime/engine.js';
import {createRenderer} from '/signature/runtime/render.js';
const $=id=>document.getElementById(id),match=location.pathname.match(/^\/arcade\/([a-f0-9]{32})(?:\/(coconut-escape))?\/?$/),key=match?.[1],hub=!match?.[2];
document.querySelector('link[rel=manifest]').href='/arcade/'+key+(hub?'/':'/coconut-escape/')+'manifest.webmanifest';
let current='home',campaign,frame,selected=null,run=null,pendingStart=null,lastResult=null,period='week',metric='score',installEvent=null,toastTimer,resortOfferLive=false;
const requestId=()=>crypto.randomUUID();
async function api(data){const r=await fetch('/api/public?resource=arcade'+(!data?'&campaign='+key+'&period='+period:''),{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:{},...(data?{body:JSON.stringify({campaign:key,requestId:requestId(),...data})}:{})});const result=await r.json();if(!r.ok)throw Error(result.error||'Arcade unavailable');return result;}
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5500);}
function visitor(){try{let v=localStorage.getItem('tpx-arcade-visitor');if(!v){v=requestId();localStorage.setItem('tpx-arcade-visitor',v);}return v;}catch{return requestId();}}
function go(page){if(page==='hub'&&!hub){location.assign('/arcade/'+key+'/');return;}if(page==='home'&&hub){location.assign('/arcade/'+key+'/coconut-escape/');return;}if(current==='game'&&page!=='game'){frame?.remove();frame=null;run=null;}current=page;document.querySelectorAll('.page').forEach(el=>el.hidden=el.id!==page);document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));if(page==='game'&&!frame){frame=document.createElement('iframe');frame.title='Original Coconut Escape arcade cabinet';frame.src='/arcade/'+key+'/coconut-escape/runtime/index.html'+(selected?'?traveler='+selected:'');selected=null;frame.allow='gamepad; autoplay';$('engineMount').replaceChildren(frame);}scrollTo(0,0);}
function render(){const d=campaign.data;document.querySelectorAll('[data-brand]').forEach(n=>n.textContent=d.brand);document.querySelectorAll('[data-offer]').forEach(n=>n.textContent=d.offer);document.querySelectorAll('[data-cta]').forEach(n=>n.textContent=d.cta);document.querySelectorAll('.offer-body>p').forEach(n=>n.textContent=d.description||'Your next trip starts with a conversation.');document.querySelector('.avatar').textContent=d.brand[0];for(const id of ['share','downloadCard','copyGameLink'])$(id).hidden=!d.sharing;const board=$('leader');board.replaceChildren();board.closest('.panel').hidden=!d.leaderboard;const form=$('nicknameForm');form.closest('.panel').hidden=!d.leaderboard;for(const row of (campaign.leaderboards?.[metric]||(metric==='score'?campaign.leaderboard:[])||[])){const n=document.createElement('div');n.className='leader-row';for(const value of [row.rank,row.nickname,metric==='level'?'Lv '+row.level:metric==='life'?Math.floor(row.longestLifeTicks/3600)+':'+String(Math.floor(row.longestLifeTicks/60)%60).padStart(2,'0'):row.score.toLocaleString()]){const cell=document.createElement('strong');cell.textContent=value;n.append(cell);}board.append(n);}if(!board.childNodes.length)board.textContent='No verified scores yet. Be the first to escape.';
 document.querySelectorAll('.offer-img').forEach(n=>{if(d.image)n.style.backgroundImage='url('+JSON.stringify(d.image)+')';});
 document.querySelectorAll('.public-offer-link,.offer-media').forEach(n=>n.remove());
 for(const body of document.querySelectorAll('.offer-body')){if(d.video){const v=document.createElement('iframe');v.className='offer-media';v.title='Featured travel video';v.src=d.video;v.referrerPolicy='no-referrer';v.allowFullscreen=true;body.prepend(v);}const target=d.quizId?'/q/?id='+encodeURIComponent(d.quizId):d.offerUrl;if(target){const a=document.createElement('a');a.className='public-offer-link';a.href=target;a.textContent=d.quizId?'Take your host’s travel quiz ↗':'View host’s featured offer ↗';if(d.offerUrl&&!d.quizId){a.target='_blank';a.rel='noopener noreferrer';}a.onclick=()=>api({operation:'offer'}).catch(()=>{});body.append(a);}}
 $('nicknameForm').querySelector('button').disabled=!lastResult?.verified||lastResult?.submitted;
 syncResortOffer();
}
// The always-visible desktop card is sourced only from this host's current
// published campaign. No offers/contacts are persisted in the offline cache.
const desktopOfferLayout=matchMedia('(min-width:721px) and (pointer:fine) and (hover:hover)');
const mobileOfferDevice=navigator.userAgentData?.mobile===true||
 /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||
 (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

function syncResortOffer(){
 const visible=!mobileOfferDevice&&desktopOfferLayout.matches;
 $('resortOffer').hidden=!visible;
 const d=campaign?.data,online=!!(navigator.onLine&&resortOfferLive&&d);
 const image=$('resortOfferImage'),link=$('resortOfferLink'),inquiry=$('resortOfferInquiry');
 $('resortOfferTitle').textContent=online?d.offer:'Connect to view travel offers';
 image.hidden=!visible||!online||!d.image;
 image.style.backgroundImage=image.hidden?'':'url('+JSON.stringify(d.image)+')';
 const target=online?(d.quizId?'/q/?id='+encodeURIComponent(d.quizId):d.offerUrl):'';
 link.hidden=!target;
 if(target){link.href=target;link.textContent=d.cta;}else{link.removeAttribute('href');link.textContent='';}
 inquiry.hidden=!!target;inquiry.disabled=!online;inquiry.textContent=online?d.cta:'Internet required';
}
function pauseForResortOffer(){
 if(!navigator.onLine||!resortOfferLive){toast('Connect to view your host’s current offer.');return false;}
 frame?.contentWindow?.postMessage({channel:'tpx-coconut-host',type:'pause-for-offer'},location.origin);
 api({operation:'offer'}).catch(()=>{});
 return true;
}
$('resortOfferLink').addEventListener('click',event=>{if(!pauseForResortOffer())event.preventDefault();});
$('resortOfferInquiry').addEventListener('click',()=>{if(pauseForResortOffer())$('leadDialog').showModal();});
desktopOfferLayout.addEventListener('change',syncResortOffer);
async function refresh(){campaign=await api();resortOfferLive=true;render();}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page));document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{selected=b.dataset.pick;go('game');});
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
document.querySelectorAll('[data-lead]').forEach(b=>b.onclick=()=>{if(!navigator.onLine)return toast('Connect to the internet to contact your host.');api({operation:'offer'}).catch(()=>{});$('leadDialog').showModal();});
document.querySelectorAll('[data-metric]').forEach(b=>b.onclick=()=>{metric=b.dataset.metric;document.querySelectorAll('[data-metric]').forEach(n=>n.classList.toggle('on',n===b));render();});
document.querySelectorAll('[data-period]').forEach(b=>b.onclick=async()=>{period=b.dataset.period;document.querySelectorAll('[data-period]').forEach(n=>n.classList.toggle('on',n===b));try{await refresh();}catch(e){toast('Leaderboard unavailable. Connect and retry.');}});
// Keep the same request ID for retries, including a response lost after a successful write.
let inquiry=null;
$('leadForm').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;const fields={operation:'lead',name:$('leadName').value,email:$('leadEmail').value,interest:$('interest').value,contactConsent:$('contactConsent').checked,marketingConsent:$('consent').checked,revision:campaign.revision};if(!inquiry||JSON.stringify(inquiry.fields)!==JSON.stringify(fields))inquiry={fields,requestId:requestId()};try{await api({...fields,requestId:inquiry.requestId});inquiry=null;e.target.reset();$('leadDialog').close();toast('Your inquiry was saved for your host.');}catch(error){toast('Inquiry not confirmed: '+error.message);}finally{button.disabled=false;}};
$('nicknameForm').onsubmit=async e=>{e.preventDefault();if(!lastResult?.verified)return toast('Only verified online runs can enter the leaderboard.');try{await api({operation:'nickname',runId:lastResult.runId,token:lastResult.token,nickname:$('nickname').value});e.target.reset();lastResult.submitted=true;await refresh();toast('Verified score added.');}catch(error){toast(error.message);}};
window.addEventListener('message',async e=>{if(e.origin!==location.origin||e.source!==frame?.contentWindow||!e.data||e.data.channel!=='tpx-coconut-engine')return;const data=e.data;
 if(data.type==='menu-exit'){go('home');return;}
 if(data.type==='restored'){run=null;pendingStart=Promise.resolve(null);$('runStatus').textContent='Saved progress resumed locally. Verification for resumed games is not yet available.';}
 if(data.type==='start'){run=null;pendingStart=navigator.onLine?api({operation:'start',visitorId:visitor(),traveler:data.traveler,...(data.scoringVersion?{scoringVersion:data.scoringVersion}:{})}).then(v=>data.eligible?(run=v):null).catch(()=>null):Promise.resolve(null);$('runStatus').textContent=data.eligible?'Classic Arcade: fresh online runs up to 30 minutes can be verified.':'Endless Adventure: progress is saved on this device. Verified Adventure rankings are coming later.';}
 if(data.type==='local-perks'){$('runStatus').textContent='Carried-over power-ups are local-only until checkpoint verification is available.';}
 if(data.type==='finish'){const source=frame;const session=data.eligible?await pendingStart:null;if(frame!==source||current!=='game')return;const result={score:data.score,level:data.level,verified:false,...session};if(!data.eligible)result.reason='Saved, Adventure, or carried-inventory power-up attempts use local records until checkpoint verification is available.';if(session)try{Object.assign(result,await api({operation:'finish',runId:session.runId,token:session.token,ticks:data.ticks,inputs:data.inputs,score:data.score,level:data.level}));}catch(error){result.reason=error.message;}
 if(frame!==source||current!=='game')return;lastResult=result;$('resultContinue').textContent=data.mode==='adventure'?'Continue level '+data.level:'Play again · Level 1';$('finalScore').textContent=result.score.toLocaleString();$('resultLabel').textContent=result.verified?'Verified escape':'Local escape · unverified';$('resultNote').textContent=result.verified?'Original-engine replay confirmed. Optional leaderboard entry below.':'Local unverified score; excluded from ranked leaderboards. '+(result.reason||'Play online to verify your next run.');go('result');render();if(!sessionStorage.getItem('tpx-arcade-install-seen')&&!installed()){sessionStorage.setItem('tpx-arcade-install-seen','1');toast('Keep the island handy: Add to home screen is available below.');}}
});
async function scoreCard(downloadOnly=false){if(!lastResult)return;const canvas=document.createElement('canvas');canvas.width=canvas.height=1080;const c=canvas.getContext('2d');c.fillStyle='#081725';c.fillRect(0,0,1080,1080);c.strokeStyle='#d9b773';c.lineWidth=5;c.strokeRect(36,36,1008,1008);c.textAlign='center';for(const [text,size,y,color]of [['COCONUT ESCAPE',46,180,'#d9b773'],['CAN YOU BEAT ME?',64,330,'#fff'],[lastResult.score.toLocaleString(),150,550,'#d9b773'],[campaign.data.brand.slice(0,45),30,720,'#fff'],[lastResult.verified?'VERIFIED ENGINE REPLAY':'LOCAL SCORE · UNVERIFIED',29,810,'#13c9b5'],[location.origin+'/arcade/'+key+'/coconut-escape/',22,910,'#fff']]){c.fillStyle=color;c.font='bold '+size+'px system-ui';c.fillText(text,540,y,970);}const blob=await new Promise(r=>canvas.toBlob(r)),file=new File([blob],'coconut-escape-score.png',{type:'image/png'}),url=location.origin+'/arcade/'+key+'/coconut-escape/';try{if(!downloadOnly&&navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'Coconut Escape',text:campaign.data.brand,url});else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);try{await navigator.clipboard?.writeText(url);}catch{}toast('Score card downloaded with your host’s game URL. Use Copy game link to share the address.');}api({operation:'share'}).catch(()=>{});}catch(error){if(error.name!=='AbortError')toast('Sharing unavailable. Copy your host’s game link from the address bar.');}}
$('share').onclick=()=>scoreCard();$('downloadCard').onclick=()=>scoreCard(true);$('copyGameLink').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+'/arcade/'+key+'/coconut-escape/');toast('Your host’s game link copied.');}catch{toast('Copy your host’s game URL from the address bar.');}};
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

function syncInstallButton(){
  document.querySelectorAll('[data-install]').forEach(button=>button.hidden=installed());
}
standalone.addEventListener?.('change',syncInstallButton);
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installEvent=event;
  rememberInstall(false);
});
async function installApp(){
  if(!installEvent){
    $('installDialog').showModal();
    return;
  }
  const prompt=installEvent;
  installEvent=null;
  try {
    await prompt.prompt();
    if((await prompt.userChoice).outcome==='accepted')rememberInstall(true);
  } catch {
    $('installDialog').showModal();
  }
}
document.querySelectorAll('[data-install]').forEach(button=>button.onclick=installApp);
window.addEventListener('appinstalled',()=>{
  installEvent=null;
  if($('installDialog').open)$('installDialog').close();
  rememberInstall(true);
});
window.addEventListener('online',()=>{$('connectionStatus').textContent='Online';refresh().catch(()=>toast('Your host’s campaign is unavailable.'));});window.addEventListener('offline',()=>{resortOfferLive=false;syncResortOffer();$('connectionStatus').textContent='Offline · local play only';});
try{if(!key)throw Error('Open a published subscriber arcade link.');await refresh();localStorage.setItem('tpx-arcade-offline-'+key,JSON.stringify({brand:campaign.data.brand,leaderboard:false,sharing:true}));}
catch(error){let cached;try{cached=JSON.parse(localStorage.getItem('tpx-arcade-offline-'+key));}catch{}if(navigator.onLine||!cached){$('loading').textContent='Arcade unavailable: '+error.message;throw error;}campaign={data:{...cached,offer:'Connect for current travel offers',cta:'Internet required',description:'Current offers and inquiries require an internet connection.'},leaderboard:[]};render();$('connectionStatus').textContent='Offline · local unverified play only';}
$('campaignApp').hidden=false;$('loading').hidden=true;go(hub?'hub':'home');syncInstallButton();const preview=new Game();createRenderer($('heroBoard'))(preview,'man',0);
if('serviceWorker'in navigator)navigator.serviceWorker.register('/arcade/'+key+(hub?'/':'/coconut-escape/')+'sw.js',{scope:'/arcade/'+key+(hub?'/':'/coconut-escape/')}).then(reg=>{if(reg.waiting)toast('An arcade update is ready. Close and reopen to refresh.');}).catch(()=>{});


