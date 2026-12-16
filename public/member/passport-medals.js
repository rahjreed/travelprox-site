import {ranks,passport} from './itinerary-model.js';
const medals=[
 ['brief','Flight Planner','Complete your marketing brief','25 XP','#2563eb','#60a5fa','M12 3 20 7v10l-8 4-8-4V7z M8 10h8M8 14h5'],
 ['quiz','Curiosity Creator','Save your first quiz','25 XP','#7c3aed','#c084fc','M5 4h14v13H9l-4 4z M9 9a3 3 0 1 1 4 3l-1 2 M12 16h.01'],
 ['website','Brand Builder','Save your branded website','25 XP','#0891b2','#67e8f9','M3 4h18v16H3z M3 9h18 M7 14h4 M15 14h2'],
 ['quizPublished','Quiz Airborne','Publish your first quiz','25 XP','#059669','#6ee7b7','M3 12 21 3l-6 18-4-7z M11 14l5-5'],
 ['sitePublished','Cleared for Launch','Publish your website','25 XP','#ea580c','#fdba74','M12 3c5 3 6 8 4 12H8C6 11 7 6 12 3z M12 9h.01 M8 15l-3 4h5 M16 15l3 4h-5 M12 17v4'],
 ['script','Story Architect','Generate a marketing prompt','25 XP','#db2777','#f9a8d4','M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5'],
 ['record','Camera Star','Save a verified recording','50 XP','#dc2626','#fca5a5','M3 6h12v12H3z M15 10l6-4v12l-6-4z'],
 ['links','Connection Pilot','Save a smart marketing link','25 XP','#0d9488','#5eead4','M10 8l3-3a4 4 0 0 1 6 6l-3 3 M14 16l-3 3a4 4 0 0 1-6-6l3-3 M9 15l6-6'],
 ['lead','First Connection','Receive a qualifying lead','25 XP','#ca8a04','#fde047','M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8z M4 21v-3a8 8 0 0 1 16 0v3 M18 3v6 M15 6h6']
];
const rankColors=[['#92400e','#fdba74'],['#2563eb','#93c5fd'],['#059669','#6ee7b7'],['#7c3aed','#d8b4fe'],['#ca8a04','#fde047']];
const rankIcons=['M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z','M3 6h12v12H3z M15 10l6-4v12l-6-4z','M3 12 21 3l-6 18-4-7z M11 14l5-5','M4 8h16v12H4z M8 8V4h8v4 M4 13h16','M3 6l5 6 4-8 4 8 5-6-2 14H5z'];
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function emblem(id,color,light,path){
 const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 112 124');s.setAttribute('aria-hidden','true');s.classList.add('pp-emblem');
 // Only fixed local design constants are used in the SVG markup.
 s.innerHTML='<defs><linearGradient id="metal-'+id+'" x2="1" y2="1"><stop stop-color="'+light+'"/><stop offset=".5" stop-color="'+color+'"/><stop offset="1" stop-color="'+light+'"/></linearGradient></defs><path d="M30 79L20 120l22-10 14 9 14-9 22 10-10-41" fill="'+color+'" stroke="#18243a" stroke-width="2"/><path d="M56 4 99 23 105 66 83 95 56 107 29 95 7 66 13 23Z" fill="url(#metal-'+id+')" stroke="'+light+'" stroke-width="3"/><path d="M56 13 91 29 96 64 77 88 56 98 35 88 16 64 21 29Z" fill="#101b32" stroke="'+light+'" stroke-width="2"/><circle cx="56" cy="55" r="29" fill="'+color+'" stroke="'+light+'" stroke-width="2"/><g transform="translate(35 34) scale(1.75)" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></g><path d="M25 23l4 8 8 4-8 4-4 8-4-8-8-4 8-4z" fill="#fff" opacity=".8"/>';
 return s;
}
export function renderPassport(main,journey){
 let root=main.querySelector('#passport-medal-board');const preview=root?.dataset.preview==='true';
 if(!root){root=el('section',undefined,'pp-board');root.id='passport-medal-board';const old=Array.from(main.querySelectorAll(':scope > section')).filter(s=>s.querySelector('[data-xp]')||s.querySelector('h2')?.textContent==='Destinations ahead');if(old.length){old[0].before(root);old.forEach(s=>s.remove());}else main.append(root);}
 root.dataset.preview=String(preview);root.replaceChildren();
 const rank=passport(journey.xp),earned=new Set(journey.achievements||[]);
 const hero=el('section',undefined,'pp-hero'),copy=el('div',undefined,'pp-hero-copy');hero.append(copy);
 copy.append(el('div','TRAVEL PRO X • PLAYER PROFILE','pp-kicker'),el('h2',rank.name,'pp-title'),el('strong',journey.xp.toLocaleString()+' XP','pp-xp'),el('p',rank.next?'Next rank: '+rank.next+' • '+Math.max(0,rank.ceiling-journey.xp).toLocaleString()+' XP to go':'Maximum rank achieved'));
 const progress=el('progress');progress.max=100;progress.value=rank.percent;progress.setAttribute('aria-label','Current rank progress');copy.append(progress);hero.append(emblem('profile',...rankColors[ranks.findIndex(r=>r[0]===rank.name)],rankIcons[ranks.findIndex(r=>r[0]===rank.name)]));root.append(hero);
 const header=el('div',undefined,'pp-heading');const group=el('div');group.append(el('div','COLLECTION','pp-kicker'),el('h2','Achievement medals'),el('p',medals.filter(m=>earned.has(m[0])).length+' of '+medals.length+' unlocked'));header.append(group);
 const toggle=el('button',preview?'Restore earned colors':'Preview all medal colors','pp-toggle');toggle.type='button';toggle.setAttribute('aria-pressed',String(preview));toggle.onclick=()=>{root.dataset.preview=String(!preview);renderPassport(main,journey);root.querySelector('.pp-toggle').focus();};header.append(toggle);root.append(header);
 const note=el('p',preview?'DESIGN PREVIEW ONLY — locked medals are shown in color. No XP or achievements have been granted.':'Earn medals by completing verified marketing activities. Locked medals remain gray until earned.','pp-note');note.setAttribute('role','status');root.append(note);
 const grid=el('div',undefined,'pp-grid');root.append(grid);
 function card(parent,id,title,description,points,color,light,icon,unlocked){
  const c=el('article',undefined,'pp-card');c.dataset.earned=String(unlocked);c.style.setProperty('--medal-color',color);c.style.setProperty('--medal-light',light);
  const art=el('div',undefined,'pp-art');art.append(emblem(id,color,light,icon));c.append(art,el('span',unlocked?'✓ UNLOCKED':preview?'🔒 LOCKED · PREVIEW':'🔒 LOCKED','pp-state'),el('h3',title),el('p',description),el('strong',points,'pp-points'));parent.append(c);
 }
 medals.forEach(([id,title,desc,points,color,light,icon])=>card(grid,id,title,desc,points,color,light,icon,earned.has(id)));
 const ranksHeading=el('div',undefined,'pp-heading');const rankCopy=el('div');rankCopy.append(el('div','LEVEL PROGRESSION','pp-kicker'),el('h2','Passport ranks'),el('p','Achievement ranks are separate from your membership plan.'));ranksHeading.append(rankCopy);root.append(ranksHeading);
 const rankGrid=el('div',undefined,'pp-grid pp-rank-grid');root.append(rankGrid);
 ranks.forEach(([name,floor],i)=>card(rankGrid,'rank-'+i,name,journey.xp>=floor?'Rank reached':'Reach '+floor.toLocaleString()+' total XP',floor.toLocaleString()+' XP',...rankColors[i],rankIcons[i],journey.xp>=floor));
}
