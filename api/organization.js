import {endpoint, body} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {provisionOrganization, organizationSummary} from '../server/organizations.js';

export const createHandler = ({identity = authenticate, connect = database} = {}) => endpoint(['GET','POST'], async req => {
  const user = await identity(req);
  const input = req.method === 'POST' ? body(req,['name','seats']) : null;
  const db = await connect();
  return input ? provisionOrganization(db,user,input) : organizationSummary(db,user.uid,req.query?.id);
});
export default createHandler();
