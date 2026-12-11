import {endpoint,body,HttpError} from '../server/http.js';
import {authorizeTiming,runTiming} from '../server/billing-timing.js';
import {billingConfig} from '../server/billing.js';
import {stripeClient} from '../server/stripe.js';
import {database} from '../server/firestore.js';

export const createTimingHandler=({environment=()=>process.env,connect=database,client=stripeClient}={})=>endpoint(['POST'],async req=>{
  const env=environment();authorizeTiming(req,env);
  const input=body(req,['action']);
  const config=billingConfig(env);
  try{return await runTiming(await connect(),client(config),config,input);}
  catch(error){
    if(error.statusCode===403)throw new HttpError(503,'timing-stripe-permission-required');
    throw error;
  }
});
export default createTimingHandler();
