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

function articleCard(article,base,featured=false){
 const card=el('article',undefined,'bw-card'+(featured?' bw-featured':''));
 const url=base+'&article='+encodeURIComponent(article.id);
 if(article.image){
  const cover=link('',url,'bw-card-cover');
  cover.setAttribute('aria-label','Read '+article.title);
  cover.append(photo(article,featured));card.append(cover);
 }
 const copy=el('div',undefined,'bw-card-copy');
 const heading=el('h3');heading.append(link(article.title,url));
 copy.append(el('p',article.category||'Travel','bw-kicker'),heading);
 const excerpt=teaser(article);
 if(excerpt)copy.append(el('p',excerpt,'bw-card-excerpt'));
 copy.append(link('Read the article →',url,'bw-text-link'));
 card.append(copy);
 return card;
}

function articlePage(article,base,onOffer){
 const detail=el('article',undefined,'bw-detail');
 const hero=el('header',undefined,'bw-article-hero'+(article.image?' bw-has-photo':''));
 const intro=articleIntro(article.body);
 const words=(article.body||'').trim().split(/\s+/).filter(Boolean).length;
 const readTime=Math.max(1,Math.ceil(words/215))+' min read';
 const meta=el('div',undefined,'bw-meta');
 meta.append(el('span',article.category||'Travel','bw-kicker'),el('span',readTime));
 hero.append(meta,el('h1',article.title));
 if(intro.intro)hero.append(el('p',intro.intro,'bw-deck'));
 detail.append(link('← All articles',base+'#articles','bw-back'),hero);
 if(article.image){
  const figure=el('figure',undefined,'bw-hero-photo');
  figure.append(photo(article,true));detail.append(figure);
 }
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
  offer.append(el('h2','Ready to plan your trip?'),action);
  reading.append(offer);
 }
 if(reading.children.length)detail.append(reading);
 return detail;
}

function footer(){
 const section=el('footer',undefined,'bw-footer');
 const copy=el('div');
 copy.append(el('p','Travel Pro X','bw-footer-brand'),el('p','Create your own travel blog. Try Blog Studio free for 30 days.'));
 section.append(copy,link('Explore Blog Studio →','https://travelprox.com/','bw-button bw-button-light'));
 return section;
}

export function renderBlogWebsite(root,state,{base='/dashboard/studio/?workspace=blog&view=website',publicSite=false,onOffer}={}){
 const articles=publicSite?state.articles:state.articles.filter(article=>article.status==='preview-published');
 const selected=new URLSearchParams(location.search).get('article');
 const article=articles.find(item=>item.id===selected);
 const page=el('div',undefined,'blog-website');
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
 if(article){
  main.append(articlePage(article,base,onOffer));
 }else{
  const welcome=el('header',undefined,'bw-welcome');
  welcome.append(el('h1',name));
  if(selected)welcome.append(el('p',publicSite?'This article is unavailable.':'This article is unavailable in the private preview.'));
  main.append(welcome);
  const stories=el('section',undefined,'bw-stories');
  stories.id='articles';
  stories.append(el('h2','Latest stories'));
  if(articles.length){
   const [latest,...more]=articles;
   stories.append(articleCard(latest,base,true));
   if(more.length){
    const grid=el('div',undefined,'bw-grid');
    grid.append(...more.map(item=>articleCard(item,base)));
    stories.append(grid);
   }
  }else{
   stories.append(el('p','No articles have been published yet.','bw-empty'));
  }
  main.append(stories);
 }
 page.append(main,footer());
 root.replaceChildren(page);
}
