// TPX build adapter only. The upstream app and capture/export engines stay untouched.
export function memberRecordingPlugin(){return {name:'tpx-member-recording-event',enforce:'pre',transform(code,id){
  if(!id.replaceAll('\\','/').endsWith('/prompterson/src/App.jsx'))return;
  const saved='await put("videos", video);',state='onState={setRecordState}';
  if(!code.includes(saved)||!code.includes(state))throw Error('Member recording adapter needs review');
  return code.replace(saved,saved+`\n      window.tpxRecordingActivity?.('complete', {id:video.id,duration:video.duration,bytes:video.blob.size,width:video.width,height:video.height,verified:video.verified,needsRepair:video.needsRepair});`)
    .replace(state,`onState={(next)=>{setRecordState(next);window.tpxRecordingActivity?.('state',next);}}`);
}};}
