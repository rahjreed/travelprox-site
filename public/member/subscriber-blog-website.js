import {appendArticleBody} from './blog-article-body.js';

export function renderBlogWebsite(root,state,{base='/dashboard/studio/?workspace=blog&view=website',publicSite=false,onOffer}={}){
 const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
 const link=(text,href,cls)=>{const a=el('a',text,cls);a.href=href;return a;};
 const articles=publicSite?state.articles:state.articles.filter(a=>a.status==='preview-published');
 const accent='#b9914c';
 const page=el('div',undefined,'blog-website');
 page.style.setProperty('--blog-accent',accent);
 const style=el('style');
 style.textContent=`
 .blog-website{background:#fff;color:#202b36;font-family:system-ui,sans-serif;min-height:80vh;border-radius:12px;overflow:hidden;text-align:left}
 .blog-website *{box-sizing:border-box}
 .blog-website h1,.blog-website h2,.blog-website h3{color:#172634;line-height:1.2;margin:0 0 .65em}
 .blog-website p{color:#465361;line-height:1.65;margin:0 0 1em}
 .blog-website a{color:#172634;text-decoration:none}
 .blog-website a:focus-visible{outline:3px solid #536b85;outline-offset:3px}
 .blog-website .bw-bar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:12px clamp(16px,4vw,44px);background:#182737;color:white;font-size:12px}
 .blog-website .bw-bar a{color:white;text-decoration:underline}
 .blog-website .bw-brand{padding:clamp(30px,7vw,78px) 20px 28px;text-align:center;border-bottom:1px solid #e5e7eb}
 .blog-website .bw-brand h1{font-family:Georgia,serif;font-size:clamp(34px,6vw,72px);overflow-wrap:anywhere}
 .blog-website .bw-brand p{font-size:15px}
 .blog-website .bw-line{width:56px;height:4px;background:var(--blog-accent);margin:0 auto 24px;border-radius:4px}
 .blog-website .bw-nav{display:flex;justify-content:center;gap:24px;padding:16px;border-bottom:1px solid #e5e7eb;font-size:13px;font-weight:700}
 .blog-website .bw-main{max-width:1180px;margin:auto;padding:clamp(20px,5vw,48px)}
 .blog-website .bw-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px}
 .blog-website .bw-grid.magazine article:first-child{grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);align-items:center}
 .blog-website .bw-card{border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;background:#fff}
 .blog-website .bw-image{width:100%;height:clamp(190px,30vw,320px);object-fit:cover;display:block}
 .blog-website .bw-noimage{min-height:180px;background:#eef2f4;display:grid;place-items:center;color:#526271;font-size:13px}
 .blog-website .bw-copy{padding:24px;min-width:0;overflow-wrap:anywhere}
 .blog-website .bw-category{font-size:11px;text-transform:uppercase;letter-spacing:.12em;font-weight:800;border-left:4px solid var(--blog-accent);padding-left:9px;margin-bottom:14px;color:#465361}
 .blog-website .bw-card h2{font-family:Georgia,serif;font-size:clamp(23px,3vw,34px)}
 .blog-website .bw-action{display:inline-block;padding:11px 16px;background:#182737;color:#fff;border-radius:5px;font-weight:700;font-size:13px}
 .blog-website .bw-article{max-width:760px;margin:auto;overflow-wrap:anywhere}
 .blog-website .bw-article h1{font-family:Georgia,serif;font-size:clamp(30px,5vw,56px)}
 .blog-website .bw-body h2{font-family:Georgia,serif;font-size:clamp(24px,3.2vw,34px);margin:1.25em 0 .5em}
 .blog-website .bw-body h3{font-size:clamp(19px,2.2vw,24px);margin:1.15em 0 .45em}
 .blog-website .bw-article .bw-image{height:auto;max-height:440px;border-radius:8px;margin-bottom:24px}
 .blog-website .bw-body{font-size:17px;line-height:1.8}.blog-website .bw-body p{white-space:pre-line}.blog-website .bw-brand .bw-name{font-family:Georgia,serif;font-size:clamp(26px,5vw,52px);color:#172634}
 .blog-website .bw-footer{border-top:1px solid #e5e7eb;padding:30px;text-align:center;color:#526271;font-size:13px}
 @media(max-width:680px){.blog-website .bw-grid,.blog-website .bw-grid.magazine article:first-child{grid-template-columns:1fr}.blog-website .bw-copy{padding:18px}}
 `;
 const bar=el('div',undefined,'bw-bar');bar.append(el('span','PRIVATE WEBSITE PREVIEW · Not published publicly'),link('← Back to Blog Studio','/dashboard/studio/?workspace=blog'));
 const brand=el('header',undefined,'bw-brand');brand.append(el('div',undefined,'bw-line'),el('h1',state.design.name||'My Travel Journal'),el('p','Travel stories, inspiration & destination guides'));
 const nav=el('div',undefined,'bw-nav');nav.append(link('Home',base),link('Articles',base+'#articles'));
 const main=el('section',undefined,'bw-main');main.id='articles';
 const selected=new URLSearchParams(location.search).get('article');
 const article=articles.find(a=>a.id===selected);
 function image(a){if(!a.image)return el('div','Travel journal','bw-noimage');const img=el('img',undefined,'bw-image');img.src=a.image;img.alt=a.imageAlt||'';return img;}
 function cta(a){if(!a.cta||!a.url)return null;try{const u=new URL(a.url);if(u.protocol!=='https:'||u.username||u.password)return null;const aLink=link(a.cta,u.href,'bw-action');aLink.target='_blank';aLink.rel='noopener noreferrer';return aLink;}catch{return null;}}
 if(article){
  const heading=brand.querySelector('h1');heading.replaceWith(link(heading.textContent,base,'bw-name'));
  const detail=el('article',undefined,'bw-article');
  detail.append(link('← All articles',base),el('div',article.category||'Travel','bw-category'),el('h1',article.title));
  if(article.image)detail.append(image(article));
  const body=el('div',undefined,'bw-body');appendArticleBody(body,article.body);detail.append(body);
  const action=cta(article);if(action){action.addEventListener('click',()=>onOffer?.(article.id));detail.append(action);}
  main.append(detail);
 }else{
  if(selected)main.append(el('p','That article is not available in this private preview.'));
  main.append(el('h2','Latest stories'));
  const grid=el('div',undefined,'bw-grid magazine');
  for(const a of articles){
   const card=el('article',undefined,'bw-card'),copy=el('div',undefined,'bw-copy'),href=base+'&article='+encodeURIComponent(a.id);
   const title=el('h3');title.append(link(a.title,href));
   const excerpt=(a.excerpt||a.body||'').trim();copy.append(el('div',a.category||'Travel','bw-category'),title,el('p',excerpt.length>220?excerpt.slice(0,220).trim()+'…':excerpt),link('Read article →',href,'bw-action'));card.append(image(a),copy);grid.append(card);
  }
  if(!articles.length)main.append(el('p','Your blog is ready for its first story. Publish an article to private preview in Blog Studio to see it here.'));
  else main.append(grid);
 }
 page.append(style,...(publicSite?[]:[bar]),brand,nav,main,el('footer',state.design.name+' · Travel Journal','bw-footer'));
 root.replaceChildren(page);
}
