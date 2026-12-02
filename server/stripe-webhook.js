import {HttpError} from './http.js';
export async function rawRequest(req,max=262144){
  if(typeof req[Symbol.asyncIterator]==='function'){
    const chunks=[];let size=0;
    for await(const chunk of req){const value=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=value.length;if(size>max)throw new HttpError(413,'body-too-large');chunks.push(value);}
    return Buffer.concat(chunks);
  }
  if(Buffer.isBuffer(req.body)&&req.body.length<=max)return req.body;
  throw new HttpError(400,'raw-body-required');
}
export function verifiedStripeEvent(raw,signature,settings,stripe){
  if(!settings.syncEnabled||!settings.webhookSecret?.startsWith('whsec_')||!stripe)throw new HttpError(503,'test-webhook-not-configured');
  if(!Buffer.isBuffer(raw)||typeof signature!=='string'||signature.length>4096)throw new HttpError(400,'invalid-stripe-signature');
  try{return stripe.webhooks.constructEvent(raw,signature,settings.webhookSecret,300);}catch{throw new HttpError(400,'invalid-stripe-signature');}
}
