import {request} from './client.js';

export async function mountAnalytics(main,url,navigate){
  const selected=url.searchParams.get('funnelId')||'',query=selected?'&funnelId='+encodeURIComponent(selected):'';
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const format=value=>new Intl.NumberFormat().format(Number(value)||0);
  const [data,funnels]=await Promise.all([
    request('/api/member?action=analytics'+query),
    request('/api/member?action=funnels')
  ]);
  const header=main.querySelector('header');
  main.replaceChildren(...[header].filter(Boolean));
  const heading=el('section',undefined,'dx2-performance-heading'),title=el('div');title.append(el('div','MARKETING INTELLIGENCE','eyebrow'),el('h1','My Performance'),el('p','Understand the activity recorded across your marketing destinations.'));
  const label=el('label','Destination'),filter=el('select');filter.ariaLabel='Filter analytics by funnel';filter.append(Object.assign(el('option','All funnels and legacy activity'),{value:''}));for(const f of funnels.items)filter.append(Object.assign(el('option',f.name),{value:f.id}));filter.value=selected;filter.onchange=()=>navigate('/dashboard/business/analytics/'+(filter.value?'?funnelId='+encodeURIComponent(filter.value):''));label.append(filter);heading.append(title,label);main.append(heading);
  const metrics=el('div',undefined,'dx2-metrics');for(const [name,value]of [['Recorded page views',data.views],['Quiz submissions',data.submissions],['Consented leads',data.leads]]){const box=el('section',undefined,'dx2-metric');box.append(el('strong',format(value)),el('span',name));metrics.append(box);}main.append(metrics);
  const section=el('section',undefined,'panel');section.append(el('h2','Traffic sources'),el('p','Recorded events by source, including repeat visits.'));
  const sources=Object.values(data.sources||{}),scroll=el('div',undefined,'dx2-table-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Traffic source reporting');const table=el('table',undefined,'dx2-data-table'),thead=el('thead'),tr=el('tr');for(const text of ['Source','Views','Submissions','Leads']){const th=el('th',text);th.scope='col';tr.append(th);}thead.append(tr);table.append(thead);const tbody=el('tbody');
  const maximum=Math.max(1,...sources.map(row=>Number(row.views)||0));for(const source of sources){const row=el('tr'),name=el('td',source.name),meter=el('span',undefined,'dx2-source-meter'),fill=el('i');fill.style.width=Math.min(100,(Number(source.views)||0)/maximum*100)+'%';meter.ariaHidden='true';meter.append(fill);name.append(meter);row.append(name,...[source.views,source.submissions,source.leads].map(value=>el('td',format(value))));tbody.append(row);}if(!sources.length){const row=el('tr'),cell=el('td','No recorded sources yet. Share a published destination to start collecting activity.');cell.colSpan=4;row.append(cell);tbody.append(row);}table.append(tbody);scroll.append(table);section.append(scroll);
  const note=el('p','These are recorded events, not unique visitors or revenue. Bots, blocking and repeated visits can affect counts.','notice');section.append(note);main.append(section);
  const responses=el('section',undefined,'panel');responses.append(el('h2','Quiz response reporting'),el('p','Review the recommendations and answers behind your conversations.'));const status=el('p','','notice');status.role='status';const list=el('div'),more=el('button','Load more responses');more.type='button';responses.append(list,more,status);main.append(responses);let cursor='';
  async function loadResponses(){more.disabled=true;status.textContent='Loading responses…';try{const page=await request('/api/member?action=responses'+query+(cursor?'&after='+encodeURIComponent(cursor):''));for(const row of page.responses){const detail=el('details',undefined,'dx2-response'),summary=el('summary',(row.quiz||'Quiz')+' · '+(row.result?.title||'Result')+' · '+new Date(row.createdAt).toLocaleString());detail.append(summary);for(const [question,answer]of row.answers||[])detail.append(el('p',question+' — '+answer));list.append(detail);}cursor=page.next;more.hidden=!cursor;status.textContent=list.childElementCount?'':'No quiz responses recorded yet.';}catch(error){status.textContent=error.message;}finally{more.disabled=false;}}
  more.onclick=loadResponses;void loadResponses();
}
