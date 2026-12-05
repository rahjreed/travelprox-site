try {
  let id=new URLSearchParams(location.search).get('id');const response=await fetch('/api/public?id='+encodeURIComponent(id||''),{cache:'no-store'});if(!response.ok)throw Error('This website is not currently available.');const asset=await response.json();if(asset.type!=='site')throw Error('Website unavailable.');id=asset.publicationId||id;
  window.tpxPublicQuiz=asset.quizId;window.tpxMemberStorage={getItem:key=>JSON.stringify(key==='tpx-brand-demo-v1'?asset.data:key==='tpx-dashboard-demo-v2'?{plan:asset.data.whiteLabel?'business':'economy'}:[])};
  await import('./render-published.js');document.title=asset.data.brandName||'Travel website';document.getElementById('previewNotice')?.remove();
  fetch('/api/public',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'view',id,eventId:crypto.randomUUID(),source:(new URLSearchParams(location.search).get('utm_source')||'direct').slice(0,80)})}).catch(()=>{});
}catch(error){document.querySelector('main').replaceChildren(Object.assign(document.createElement('p'),{textContent:error.message}));}
finally{document.documentElement.style.visibility='visible';}
