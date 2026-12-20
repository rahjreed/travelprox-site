import {renderBlogWebsite} from '/member/subscriber-blog-website.js';

const params=new URLSearchParams(location.search);
const id=params.get('journal'),article=params.get('article');
const endpoint='/api/public?resource=subscriber-journal';
const root=document.getElementById('travel-journal');

function record(event,articleId){
 void fetch(endpoint,{
  method:'POST',keepalive:true,
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({id,articleId,event})
 }).catch(()=>{});
}

async function sendInquiry(inquiry){
 let response;
 try{
  response=await fetch(endpoint+'&action=inquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,...inquiry})});
 }catch{throw Error('Connection interrupted. Please try again.');}
 if(response.ok)return;
 if(response.status===429)throw Error('Please wait a minute, then try again.');
 if(response.status===404)throw Error('This journal is no longer accepting inquiries.');
 throw Error('Your inquiry could not be sent. Please try again.');
}

try{
 const query=new URLSearchParams({journal:id||''});
 if(article)query.set('article',article);
 const response=await fetch(endpoint+'&'+query);
 if(!response.ok)throw Error('Journal unavailable');
 const state=await response.json();
 const selected=article?state.articles[0]:null;
 document.title=selected?selected.title+' | '+state.design.name:state.design.name;
 if(selected?.seo)document.querySelector('meta[name="description"]').content=selected.seo;
 renderBlogWebsite(root,state,{base:'/travel-journal/?journal='+encodeURIComponent(id),publicSite:true,onInquiry:sendInquiry,onOffer:articleId=>record('click',articleId)});
 if(selected)record('view',selected.id);
}catch{
 const heading=document.createElement('h1');heading.textContent='This travel journal is unavailable.';
 root.replaceChildren(heading);
}
