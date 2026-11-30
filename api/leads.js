import {endpoint, body} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {privateLead} from '../server/leads.js';

export const createHandler = ({identity = authenticate, connect = database} = {}) => endpoint(['GET','POST'], async req => {
  const user = await identity(req);
  const input = req.method === 'POST' ? body(req,['workspaceId','name','email','notes']) : {workspaceId:req.query?.workspaceId,id:req.query?.id};
  return privateLead(await connect(),user.uid,input,req.method === 'POST');
});
export default createHandler();
