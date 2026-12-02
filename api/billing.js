import {endpoint,body,HttpError} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {billingConfig,billingSummary,createCheckout,billingOrigin} from '../server/billing.js';
import {stripeClient} from '../server/stripe.js';

export const createHandler=({identity=authenticate,connect=database,configuration=billingConfig,client=stripeClient}={})=>endpoint(['GET','POST'],async req=>{
  const user=await identity(req),config=configuration();
  if(req.method==='POST'&&req.headers.origin!==billingOrigin)throw new HttpError(403,'billing-origin-denied');
  const input=req.method==='POST'?body(req,['plan']):null;
  const db=await connect(),stripe=client(config);
  return req.method==='GET'?billingSummary(db,user.uid,{config,stripe}):createCheckout(db,user.uid,input,{config,stripe});
});
export default createHandler();
