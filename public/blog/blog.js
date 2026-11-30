const $ = id => document.getElementById(id);
const element = (tag,text,cls) => { const node=document.createElement(tag); if(text!==undefined)node.textContent=text; if(cls)node.className=cls; return node; };
const date = value => new Date(value).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});
let next='',busy=false;
async function load(reset=false) {
  if(busy)return; busy=true; $('morePosts').disabled=true; $('retryBlog').hidden=true;
  const slug=new URLSearchParams(location.search).get('post');
  try {
    const query=slug ? '?slug='+encodeURIComponent(slug) : next&&!reset ? '?after='+encodeURIComponent(next) : '';
    const response=await fetch('/api/blog'+query,{cache:'no-store'});
    if(!response.ok)throw new Error(response.status===404?'This article is unavailable.':'The journal could not be loaded. Please try again.');
    const data=await response.json(); $('blogStatus').textContent=''; $('blogStatus').dataset.error='false';
    if(slug) {
      const post=data.post,article=$('article'); article.replaceChildren(); article.hidden=false; $('journalHero').hidden=true;
      const back=element('a','All articles'); back.href='/blog/'; article.append(back,element('p',post.category,'category'),element('h1',post.title),element('p',post.author+' · '+date(post.publishedAt),'meta'),element('p',post.excerpt));
      const content=element('div',undefined,'content');
      for(const paragraph of post.body.split(/\n\s*\n/))content.append(paragraph.startsWith('## ')?element('h2',paragraph.slice(3)):element('p',paragraph));
      article.append(content); document.title=post.title+' | Travel Pro X';
      return;
    }
    if(reset)$('postList').replaceChildren();
    for(const post of data.posts) {
      const card=element('article',undefined,'card'),title=element('h2'),link=element('a',post.title); link.href='/blog/?post='+encodeURIComponent(post.slug); title.append(link);
      card.append(element('p',post.category,'category'),title,element('p',post.excerpt),element('p',post.author+' · '+date(post.publishedAt),'meta')); $('postList').append(card);
    }
    next=data.next||''; $('morePosts').hidden=!next; $('emptyBlog').hidden=$('postList').childElementCount>0;
  } catch(error) { $('blogStatus').textContent=error.message; $('blogStatus').dataset.error='true'; $('retryBlog').hidden=false; }
  finally {busy=false;$('morePosts').disabled=false;}
}
$('morePosts').onclick=()=>load(); $('retryBlog').onclick=()=>load(true); load();
