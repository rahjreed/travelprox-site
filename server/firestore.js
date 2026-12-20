import {previewAccessToken} from './gcp-preview.js';

export const root = 'projects/travel-pro-x-dev/databases/(default)/documents';
const base = 'https://firestore.googleapis.com/v1/';
export function encode(value) {
  if (value === null) return {nullValue:null};
  if (typeof value === 'string') return {stringValue:value};
  if (typeof value === 'boolean') return {booleanValue:value};
  if (typeof value === 'number' && Number.isSafeInteger(value)) return {integerValue:String(value)};
  if (Array.isArray(value)) return {arrayValue:{values:value.map(encode)}};
  if (value && typeof value === 'object') return {mapValue:{fields:Object.fromEntries(Object.entries(value).map(([k,v]) => [k,encode(v)]))}};
  throw new Error('invalid-document-value');
}
export function decode(value) {
  if ('nullValue' in value) return null;
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([k,v]) => [k,decode(v)]));
  throw new Error('unsupported-document-value');
}
export class Firestore {
  constructor(token, request = fetch) { this.token = token; this.request = request; }
  async call(path, {method = 'GET', body, missing = false} = {}) {
    const response = await this.request(base + path, {method, headers:{Authorization:'Bearer ' + this.token,'Content-Type':'application/json'}, ...(body ? {body:JSON.stringify(body)} : {}), signal:AbortSignal.timeout(15000)});
    if (missing && response.status === 404) return null;
    if (!response.ok) { const error = new Error('firestore:' + response.status); error.retry = response.status === 409; throw error; }
    return response.status === 204 ? null : response.json();
  }
  async get(path, transaction) {
    const doc = await this.call(root + '/' + path + (transaction ? '?transaction=' + encodeURIComponent(transaction) : ''), {missing:true});
    return doc ? decode({mapValue:{fields:doc.fields}}) : null;
  }
  async getMany(paths,transaction){
    const rows=await this.call(root+':batchGet',{method:'POST',body:{documents:paths.map(p=>root+'/'+p),transaction}});
    const docs=new Map(rows.map(row=>[row.found?.name||row.missing,row.found?decode({mapValue:{fields:row.found.fields||{}}}):null]));
    if(paths.some(p=>!docs.has(root+'/'+p)))throw new Error('firestore-batch-incomplete');
    return paths.map(p=>docs.get(root+'/'+p));
  }
  async list(collection, {limit = 25, after = '', fields, equals, transaction} = {}) {
    const parts=collection.split('/'),collectionId=parts.pop(),parent=parts.length?root+'/'+parts.join('/'):root;
    const query = {from:[{collectionId}],orderBy:[{field:{fieldPath:'__name__'},direction:'ASCENDING'}],limit};
    if (after) query.startAt = {values:[{referenceValue:root + '/' + collection + '/' + after}],before:false};
    if (equals) query.where={fieldFilter:{field:{fieldPath:equals.field},op:'EQUAL',value:encode(equals.value)}};
    if (fields) query.select = {fields:fields.map(fieldPath => ({fieldPath}))};
    const rows = await this.call(parent + ':runQuery',{method:'POST',body:{structuredQuery:query,...(transaction ? {transaction} : {})}});
    return rows.filter(row => row.document).map(({document}) => ({id:document.name.split('/').pop(),data:decode({mapValue:{fields:document.fields || {}}})}));
  }
  async runTransaction(action,{readOnly=false,batchReads=readOnly}={}) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const {transaction} = await this.call(root + ':beginTransaction', {method:'POST',body:{options:readOnly?{readOnly:{}}:{readWrite:{}}}});
      const writes = [];
      const reads = new Map(); // Per attempt/snapshot only; never shared between requests.
      let writing = false;
      const pending=new Map();let scheduled=false;
      const batched=path=>new Promise((resolve,reject)=>{pending.set(path,{resolve,reject});if(scheduled)return;scheduled=true;queueMicrotask(async()=>{scheduled=false;const group=[...pending];pending.clear();try{for(let offset=0;offset<group.length;offset+=100){const part=group.slice(offset,offset+100),values=await this.getMany(part.map(([p])=>p),transaction);part.forEach(([,promise],i)=>promise.resolve(values[i]));}}catch(error){group.forEach(([,promise])=>promise.reject(error));}});});
      const tx = {
        get: path => { if (writing) throw new Error('reads-before-writes'); if(!reads.has(path))reads.set(path,batchReads?batched(path):this.get(path,transaction));return reads.get(path).then(value=>structuredClone(value)); },
        list: (collection, options) => { if (writing) throw new Error('reads-before-writes'); return this.list(collection,{...options,transaction}); },
        set: (path, data, create = false) => { if(readOnly)throw new Error('read-only-transaction');writing = true; writes.push({update:{name:root + '/' + path,fields:encode(data).mapValue.fields}, ...(create ? {currentDocument:{exists:false}} : {})}); },
        delete: path => { if(readOnly)throw new Error('read-only-transaction');writing = true; writes.push({delete:root + '/' + path}); }
      };
      try {
        const result = await action(tx);
        if(readOnly)await this.call(root + ':rollback',{method:'POST',body:{transaction}});
        else await this.call(root + ':commit', {method:'POST',body:{transaction,writes}});
        return result;
      } catch (error) {
        await this.call(root + ':rollback', {method:'POST',body:{transaction}}).catch(() => {});
        if (!error.retry || attempt === 4) throw error;
        await new Promise(resolve => setTimeout(resolve, 25 * 2 ** attempt));
      }
    }
  }
}
export async function database() { return new Firestore(await previewAccessToken()); }

export const readSnapshot=(db,fn)=>db.runTransaction(fn,{readOnly:true});
