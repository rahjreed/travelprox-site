import {endpoint, body} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {provisionIndividual, accountSummary} from '../server/accounts.js';

export const createHandler = ({identity = authenticate, connect = database} = {}) => endpoint(['GET','POST'], async req => {
  const user = await identity(req);
  if (req.method === 'POST') body(req, []);
  const db = await connect();
  if (req.method === 'POST') return provisionIndividual(db,user);
  return accountSummary(db,user.uid);
});
export default createHandler();
