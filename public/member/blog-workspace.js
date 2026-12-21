import {request} from './client.js';
import {studioPalette} from './page-content.js';

export async function mountBlogWorkspace(main,url){
  const header=main.querySelector(':scope>header');
  const root=document.createElement('section');root.id='blog-studio';
  root.innerHTML='<a class="textlink" href="/dashboard/studio/">← Back to Create</a><h1>Blog Studio <span class="tag">PRO</span></h1><p>Your travel publishing headquarters.</p><section class="panel"><strong>Blog Studio access</strong></section><div class="grid" id="blog-tools"></div><section class="panel" id="blog-view" hidden></section>';
  main.replaceChildren(...[header,root].filter(Boolean));
  const tools=root.querySelector('#blog-tools'),view=root.querySelector('#blog-view');
  const {connectBlogStudio}=await import('./subscriber-blog.js');
  const screens=[
    ['New Article','Write your next story','M4 3h12l4 4v14H4z M8 12h8 M8 16h8',`<div class="blog-article-editor">
      <div class="blog-article-meta">
        <label>Article title <input name="title" maxlength="140"></label>
        <label>Category <input name="category" maxlength="80"></label>
      </div>
      <div class="blog-article-writing">
        <label>Article <textarea name="body" rows="16" maxlength="20000"></textarea></label>
      </div>
      <div class="blog-article-extras">
        <fieldset>
          <legend>Featured image</legend>
          <label>Upload image <input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></label>
          <label>Image description <input name="imageAlt" maxlength="160"></label>
        </fieldset>
        <fieldset>
          <legend>Search and travel offer</legend>
          <label>SEO description <textarea name="seo" rows="3" maxlength="160"></textarea></label>
          <label>Travel offer button text <input name="cta" maxlength="100"></label>
          <label>Travel offer URL <input name="url" type="text" inputmode="url" maxlength="2048"></label>
        </fieldset>
      </div>
      <div class="blog-article-actions">
        <button type="button" data-save-article disabled>Save draft</button>
        <button type="button" class="blog-editor-secondary" data-preview-article disabled>Publish to private preview</button>
      </div>
      <p class="blog-article-status" role="status"></p>
    </div>`],
    ['My Articles','Drafts and published posts','M4 4h13v17H4z M8 2h12v16 M7 9h7 M7 13h7','<p>No articles yet. Your drafts and published stories will appear here once storage is connected.</p>'],
    ['Blog Settings','Edit your About section and article signature',studioPalette,'<fieldset><legend>Blog details</legend><label>Blog name <input name="name" maxlength="100" value="My Travel Journal"></label><label>About section title <select name="aboutHeading"><option>About Me</option><option>About Us</option></select></label><label>Biography <textarea name="aboutBio" rows="6" maxlength="1600" aria-describedby="blog-about-hint"></textarea></label><p id="blog-about-hint">Introduce yourself or your team. Leave the biography and photo blank to hide the About section.</p><label>About photo <input name="profilePhoto" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></label><label>About photo description <input name="profilePhotoAlt" maxlength="160"></label><label>Article signature <textarea name="signature" rows="3" maxlength="400" aria-describedby="blog-signature-hint"></textarea></label><p id="blog-signature-hint">Your photo and sign-off appear at the end of each article. Saving updates your published journal.</p></fieldset><button type="button" disabled>Save settings</button>'],
    ['Publishing Calendar','Schedule articles to go live','M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18',''],
    ['Blog Inquiries','Read trip requests from your blog','M3 5h18v14H3z M3 6l9 7 9-7',''],
    ['Blog Analytics','See article views and offer clicks','M3 3v18h18 M6 16l5-6 4 3 6-8',''],
    ['View My Blog','See your public website','M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2c-6 6-6 14 0 20 6-6 6-14 0-20','<p>Sample public blog appearance — not published.</p><h2>My Travel Journal</h2><p>Travel inspiration, destination guides and vacation tips.</p><article><h3>Explore your next adventure</h3><p>Your published articles will appear here.</p></article>']
  ];
  const panels=new Map();
  for(const [name,desc,icon,html] of screens){
    const button=document.createElement('button');button.type='button';button.className='tile tool';button.style.textAlign='left';
    button.innerHTML='<span class="symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icon+'"/></svg></span><h3>'+name+'</h3><p>'+desc+'</p><span class="tag">Explore →</span>';
    const panel=document.createElement('div');panel.innerHTML='<h2 tabindex="-1">'+name+'</h2>'+html;panels.set(name,panel);
    button.setAttribute('aria-pressed','false');
    button.onclick=()=>{
      view.replaceChildren(panel);view.hidden=false;
      for(const b of tools.children)b.setAttribute('aria-pressed',String(b===button));
      const heading=panel.querySelector('h2');
      if(name==='New Article'){
        view.classList.add('blog-editor-view');
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:'start'});
      }else{
        view.classList.remove('blog-editor-view');
        heading.focus();
        view.scrollIntoView({block:'nearest'});
      }
    };
    tools.append(button);
  }
  return connectBlogStudio({root,tools,view,panels,request,url});
}
