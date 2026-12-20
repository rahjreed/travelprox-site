import {appendArticleBody} from './blog-article-body.js';
import {journalStyles} from './subscriber-journal-style.js';

const el=(tag,text,cls)=>{
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 if(cls)node.className=cls;
 return node;
};

function link(text,href,cls){
 const node=el('a',text,cls);
 node.href=href;
 return node;
}

function photo(article,priority=false){
 const img=el('img',undefined,'bw-photo');
 img.src=article.image;
 img.alt=article.imageAlt||'';
 img.decoding='async';
 if(priority)img.fetchPriority='high';
 else img.loading='lazy';
 return img;
}

function articleIntro(body=''){
 const [first,...rest]=body.trim().split(/\n\s*\n/);
 return first&&!/^#{1,6}\s/.test(first)&&first.length<=520
  ?{intro:first,body:rest.join('\n\n')}
  :{intro:'',body};
}

function teaser(article){
 const copy=(article.excerpt||articleIntro(article.body).intro||article.seo||'').trim();
 return copy.length<=215?copy:copy.slice(0,212).trimEnd().replace(/\s+\S*$/,'')+'…';
}

function cta(article){
 if(!article.cta||!article.url)return null;
 try{
  const url=new URL(article.url);
  if(url.protocol!=='https:'||url.username||url.password)return null;
  const button=link(article.cta+' ↗',url.href,'bw-button');
  button.target='_blank';button.rel='noopener noreferrer';
  return button;
 }catch{return null;}
}

function coverImage(article,container,priority=false){
 if(!article.image)return;
 const image=photo(article,priority);
 image.addEventListener('error',()=>image.remove(),{once:true});
 container.append(image);
}

function readingTime(article){
 const words=(article.body||'').trim().split(/\s+/).filter(Boolean).length;
 return Math.max(1,Math.ceil(words/215))+' min read';
}

function articleCard(article,base,featured=false){
 const card=el('article',undefined,'bw-card'+(featured?' bw-featured':''));
 const url=base+'&article='+encodeURIComponent(article.id);
 if(featured||article.image){
  const cover=el('div',undefined,'bw-card-cover');
  coverImage(article,cover,featured);
  card.append(cover);
 }
 const copy=el('div',undefined,'bw-card-copy');
 const heading=el(featured?'h1':'h3');heading.append(link(article.title,url));
 const category=article.category||'Travel';
 copy.append(el('p',featured?'Featured story · '+category:category,'bw-kicker'),heading);
 const excerpt=teaser(article);
 if(excerpt)copy.append(el('p',excerpt,'bw-card-excerpt'));
 if(featured)copy.append(el('p',readingTime(article),'bw-card-time'));
 copy.append(link('Read the article →',url,featured?'bw-button':'bw-text-link'));
 card.append(copy);
 return card;
}

function articlePage(article,base,name,onOffer){
 const detail=el('article',undefined,'bw-detail');
 const hero=el('header',undefined,'bw-article-hero');
 const intro=articleIntro(article.body);
 const meta=el('div',undefined,'bw-meta');
 if(typeof article.author==='string'&&article.author.trim())meta.append(el('span','By '+article.author.trim()));
 meta.append(el('span',readingTime(article)));
 hero.append(link('← All articles',base+'#articles','bw-back'),el('p',article.category||'Travel','bw-kicker'),el('h1',article.title));
 if(intro.intro)hero.append(el('p',intro.intro,'bw-deck'));
 hero.append(meta);
 detail.append(hero);
 const figure=el('figure',undefined,'bw-hero-photo'+(article.image?'':' bw-cover-short'));
 coverImage(article,figure,true);
 detail.append(figure);
 const reading=el('div',undefined,'bw-reading');
 if(intro.body.trim()){
  const body=el('div',undefined,'bw-body');
  appendArticleBody(body,intro.body);
  reading.append(body);
 }
 const action=cta(article);
 if(action){
  action.addEventListener('click',()=>onOffer?.(article.id));
  const offer=el('aside',undefined,'bw-offer');
  offer.append(el('p',name,'bw-kicker'),el('h2','Ready to plan your trip?'),action);
  reading.append(offer);
 }
 if(reading.children.length)detail.append(reading);
 return detail;
}

function footer(name){
 const section=el('footer',undefined,'bw-footer');
 const copy=el('div');
 copy.append(el('p',name,'bw-footer-brand'));
 section.append(copy,link('Try Blog Studio free for 30 days →','https://travelprox.com/','bw-footer-link'));
 return section;
}

export function renderBlogWebsite(root,state,{base='/dashboard/studio/?workspace=blog&view=website',publicSite=false,onOffer}={}){
 const articles=publicSite?state.articles:state.articles.filter(article=>article.status==='preview-published');
 const selected=new URLSearchParams(location.search).get('article');
 const article=articles.find(item=>item.id===selected);
 const page=el('div',undefined,'blog-website');
 const skip=link('Skip to content','#bw-journal-content','bw-skip');
 page.append(skip);
 const style=el('style');style.textContent=journalStyles;
 page.append(style);
 if(!publicSite){
  const bar=el('div',undefined,'bw-preview');
  bar.append(el('span','Private website preview'),link('← Back to Blog Studio','/dashboard/studio/?workspace=blog'));
  page.append(bar);
 }

 const masthead=el('header',undefined,'bw-masthead');
 const name=state.design.name||'My Travel Journal';
 masthead.append(link(name,base,'bw-brand-name'));
 const nav=el('nav',undefined,'bw-nav');
 nav.setAttribute('aria-label','Journal navigation');
 nav.append(link('Home',base),link('Articles',base+'#articles'));
 masthead.append(nav);page.append(masthead);

 const main=el('section',undefined,'bw-main');
 main.id='bw-journal-content';main.tabIndex=-1;
 if(article){
  main.append(articlePage(article,base,name,onOffer));
 }else{
  const [latest,...more]=articles;
  const stories=el('section',undefined,'bw-stories');
  stories.id='articles';
  if(selected)stories.append(el('p',publicSite?'This article is unavailable.':'This article is unavailable in the private preview.','bw-notice'));
  if(latest){
   stories.append(articleCard(latest,base,true));
   if(more.length){
    stories.append(el('h2','More stories','bw-section-heading'));
    const grid=el('div',undefined,'bw-grid');
    grid.append(...more.map(item=>articleCard(item,base)));
    stories.append(grid);
   }
  }else{
   stories.append(el('h1',name),el('p','No articles have been published yet.','bw-empty'));
  }
  main.append(stories);
 }
 page.append(main,footer(name));
 root.replaceChildren(page);
}
