const scripts=new Map();

export async function loadPageScripts(head){
  for(const node of head.querySelectorAll('script[data-member-route-script]')){
    const src=new URL(node.getAttribute('src'),location.origin).href;
    if(!scripts.has(src)){
      if([...document.scripts].some(script=>script.src===src))continue;
      scripts.set(src,new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src=src;
        script.onload=resolve;
        script.onerror=()=>{
          scripts.delete(src);
          script.remove();
          reject(Error('Editor scripts could not load.'));
        };
        document.head.append(script);
      }));
    }
    await scripts.get(src);
  }
}

export async function stagePageStyles(head,signal){
  const styles=[];
  const pending=[];
  for(const source of head.querySelectorAll('[data-member-route-style]')){
    const node=document.importNode(source,true);
    const media=node.getAttribute('media');
    node.media='not all';
    styles.push({node,media});
    if(node.tagName==='LINK'){
      pending.push(new Promise((resolve,reject)=>{
        node.onload=resolve;
        node.onerror=()=>reject(Error('Page styles could not load.'));
        signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
      }));
    }
    document.head.append(node);
  }
  const discard=()=>styles.forEach(({node})=>node.remove());
  signal.addEventListener('abort',discard,{once:true});
  try{
    await Promise.all(pending);
    signal.throwIfAborted();
    return ()=>{
      signal.removeEventListener('abort',discard);
      return styles.map(({node,media})=>{
        if(media===null)node.removeAttribute('media');
        else node.media=media;
        return node;
      });
    };
  }catch(error){
    discard();
    throw error;
  }
}
