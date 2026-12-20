export function appendArticleBody(host,body=''){
 for(const block of body.replace(/\r\n/g,'\n').split(/\n\s*\n/)){
  const lines=block.split('\n');
  let paragraphs=[];
  function flush(){
   if(!paragraphs.length)return;
   const p=document.createElement('p');
   p.textContent=paragraphs.join('\n');
   host.append(p);
   paragraphs=[];
  }
  for(const line of lines){
   const heading=/^(#{2,3})\s+(.+)$/.exec(line.trim());
   if(!heading){if(line.trim())paragraphs.push(line);continue;}
   flush();
   const element=document.createElement(heading[1]==='##'?'h2':'h3');
   element.textContent=heading[2];
   host.append(element);
  }
  flush();
 }
}
