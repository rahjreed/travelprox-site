// Loaded on the TPX-hosted app only; ordinary standalone use never authenticates.
const query=new URLSearchParams(location.search);
if(query.get('itinerary')==='1'){
  const embedded=query.get('embedded')==='1'&&window.parent!==window;
  const stylesheet=document.createElement('link');stylesheet.rel='stylesheet';stylesheet.href='/member/itinerary.css';document.head.append(stylesheet);
  // Independent of itinerary state or authentication response. A normal link also
  // works when progress cannot load and does not reset the member's itinerary.
  const dashboardReturn=document.createElement('div');
  dashboardReturn.className='tpx-prompterson-return';
  const dashboardLink=document.createElement('a');
  dashboardLink.href='/dashboard/';
  dashboardLink.className='tpx-prompterson-return-link';
  const arrow=document.createElement('span');arrow.setAttribute('aria-hidden','true');arrow.textContent='←';
  dashboardLink.append(arrow,document.createTextNode('Back to Dashboard'));
  dashboardReturn.append(dashboardLink);
  if(!embedded)document.body.prepend(dashboardReturn);
  const connection=import('./client.js').then(async client=>{await client.ready;const {itineraryExperience}=await import('./itinerary.js');if(!embedded)await itineraryExperience({container:document.body});return client;});
  let pending=null,recording=false,verifying=false,captureState='idle';
  if(embedded)window.tpxWorkspaceStatus=()=>({busy:['preparing','recording','paused','stopping','saving','processing'].includes(captureState)||verifying});
  const note=document.createElement('p');note.role='status';note.style.cssText='margin:12px;padding:12px;color:#fbbf24;background:#0f172a';note.textContent='Marketing Itinerary: successful saved recordings of 30 seconds or longer qualify automatically.';
  document.body.append(note);
  const itinerary=document.createElement('a');itinerary.href='/dashboard/missions/';itinerary.textContent='Return to Your Marketing Itinerary';itinerary.style.cssText='display:block;margin:12px;color:#fbbf24';if(!embedded)document.body.append(itinerary);
  window.tpxRecordingActivity=async(type,value)=>{
    if(type==='state')captureState=value;
    try{
      if(type==='state'&&value==='recording'&&!recording){
        recording=true;
        pending=connection.then(({request})=>request('/api/member',{action:'activity',kind:'record',operation:'begin'}));
        await pending;
      }
      if(type==='state'&&['idle','ready','error'].includes(value))recording=false;
      if(type==='complete'){
        verifying=true;
        const session=await pending;
        pending=null;
        if(!session?.token||value.duration<30||!value.verified||value.needsRepair){
          note.textContent='This take did not qualify: a saved, verified recording of at least 30 seconds is required.';
          return;
        }
        const {request}=await connection;
        await request('/api/member',{action:'activity',kind:'record',operation:'finish',token:session.token,recording:value});
        if(embedded)window.parent.dispatchEvent(new CustomEvent('tpx:activity-confirmed'));
        note.textContent='Recording activity verified. Your Marketing Itinerary and earned XP are saved.';
      }
    }catch{note.textContent='Your recording is unaffected. Activity verification was unavailable; no recording XP was awarded.';}
    finally{if(type==='complete')verifying=false;}
  };
  connection.catch(()=>{});
}
