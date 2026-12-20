import {request} from './client.js';
import {studioPalette} from './page-content.js';

export async function mountBlogWorkspace(main,url){
  const header=main.querySelector(':scope>header');
  const root=document.createElement('section');root.id='blog-studio';
  root.innerHTML='<a class="textlink" href="/dashboard/studio/">← Back to Create</a><h1>Blog Studio <span class="tag">PRO</span></h1><p>Your travel publishing headquarters.</p><section class="panel"><strong>30 days free · Blog Studio</strong><p>Activate your one-time blog trial, then choose whether to continue for $19.97/month. Complimentary testing access remains available; public publishing is not connected yet.</p></section><div class="grid" id="blog-tools"></div><section class="panel" id="blog-view" hidden></section>';
  main.replaceChildren(...[header,root].filter(Boolean));
  const tools=root.querySelector('#blog-tools'),view=root.querySelector('#blog-view');
  const {connectBlogStudio}=await import('./subscriber-blog.js');
  const screens=[
    ['New Article','Write your next story','M4 3h12l4 4v14H4z M8 12h8 M8 16h8','<label>Article title <input maxlength="140"></label><label>Category <input></label><label>Article <textarea rows="8"></textarea></label><label>Featured image <input type="file" accept="image/*"></label><label>SEO description <textarea maxlength="160"></textarea></label><label>Travel offer button text <input></label><label>Travel offer URL <input type="url"></label><button type="button" disabled>Save draft</button> <button type="button" disabled>Publish article</button>'],
    ['My Articles','Drafts and published posts','M4 4h13v17H4z M8 2h12v16 M7 9h7 M7 13h7','<p>No articles yet. Your drafts and published stories will appear here once storage is connected.</p>'],
    ['Blog Settings','Personalize your blog name',studioPalette,'<label>Blog name <input maxlength="100" value="My Travel Journal"></label><p>Every TPX blog uses the same professional magazine layout and color palette. For a custom design, explore Go Beyond.</p><button type="button" disabled>Save settings</button>'],
    ['Publishing Calendar','Schedule your content','M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18','<p>No scheduled articles yet.</p><label>Publication date <input type="datetime-local"></label><button type="button" disabled>Schedule article</button>'],
    ['Blog Analytics','Track readership','M3 3v18h18 M6 16l5-6 4 3 6-8','<p>Analytics are not connected in this preview.</p><p>Article views · — &nbsp; Leads · — &nbsp; Clicks · —</p>'],
    ['View My Blog','See your public website','M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2c-6 6-6 14 0 20 6-6 6-14 0-20','<p>Sample public blog appearance — not published.</p><h2>My Travel Journal</h2><p>Travel inspiration, destination guides and vacation tips.</p><article><h3>Explore your next adventure</h3><p>Your published articles will appear here.</p></article>']
  ];
  const panels=new Map();
  for(const [name,desc,icon,html] of screens){
    const button=document.createElement('button');button.type='button';button.className='tile tool';button.style.textAlign='left';
    button.innerHTML='<span class="symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icon+'"/></svg></span><h3>'+name+'</h3><p>'+desc+'</p><span class="tag">Explore →</span>';
    const panel=document.createElement('div');panel.innerHTML='<h2 tabindex="-1">'+name+'</h2>'+html;panels.set(name,panel);
    button.setAttribute('aria-pressed','false');
    button.onclick=()=>{view.replaceChildren(panel);view.hidden=false;for(const b of tools.children)b.setAttribute('aria-pressed',String(b===button));panel.querySelector('h2').focus();view.scrollIntoView({block:'nearest'});};
    tools.append(button);
  }
  return connectBlogStudio({root,tools,view,panels,request,url});
}
