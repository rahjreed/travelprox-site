import {trustedPreviewOrigin} from '../server/admin.js';
import {HttpError} from '../server/http.js';
import {redeemSeatInvitation} from '../server/private-jet.js';
import {redeemInvitation} from '../server/owner-command.js';
import {endpoint, body} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {provisionIndividual, accountSummary} from '../server/accounts.js';

export const createHandler = ({identity = authenticate, connect = database} = {}) => endpoint(['GET','POST'], async req => {
  const user = await identity(req);
  if(req.method==='POST'){
    const input=body(req,['action','invitation']);
    if(input.action&&!trustedPreviewOrigin(req.headers?.origin))throw new HttpError(403,'invitation-origin-denied');
    if(input.action==='redeem-seat-invitation')return redeemSeatInvitation(await connect(),user,input.invitation);
    if(input.action==='redeem-invitation')return redeemInvitation(await connect(),user,input.invitation);
    if(Object.keys(input).length)throw new HttpError(400,'unexpected-field');
  }
  const db = await connect();
  if (req.method === 'POST') return provisionIndividual(db,user);
  return accountSummary(db,user.uid);
});
export default createHandler();
