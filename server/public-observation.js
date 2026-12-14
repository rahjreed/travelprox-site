// Operation counts include transaction retries, not document contents or paths.
export function observePublicStore(db,metrics){
  return {
    get:(...args)=>{metrics.reads++;return db.get(...args);},list:(...args)=>{metrics.queries++;return db.list(...args);},
    runTransaction:(fn,options)=>{
      let attempts=0;
      return db.runTransaction(tx=>{
        metrics.transactions++;if(attempts++)metrics.retries++;
        return fn({
          get:(...args)=>{metrics.reads++;return tx.get(...args);},
          list:(...args)=>{metrics.queries++;return tx.list(...args);},
          set:(...args)=>{metrics.writeAttempts++;return tx.set(...args);},
          delete:(...args)=>{metrics.writeAttempts++;return tx.delete(...args);}
        });
      },options);
    }
  };
}

export function publicObservation(req,status,data,elapsed,metrics){
  let input=req.body;
  if(typeof input==='string'&&Buffer.byteLength(input)<=16000){try{input=JSON.parse(input);}catch{input=null;}}
  const action=req.method==='GET'?'read':['view','submit','initialize','close'].includes(input?.action)?input.action:'invalid';
  const error=typeof data?.error==='string'&&/^[a-z-]{1,80}$/.test(data.error)?data.error:null;
  if(req.query?.workload==='rc4')return {event:'tpx.public-visitor-load',fixture:true,action,status,error,durationMs:Math.max(0,Math.round(elapsed)),...metrics,...(data?.probe?{user:data.probe.user,round:data.probe.round}:{})};
  return {event:'tpx.public-write',fixture:req.query?.workload==='rc3',action,status,error,durationMs:Math.max(0,Math.round(elapsed)),...metrics};
}
