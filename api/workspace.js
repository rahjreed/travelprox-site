import {endpoint} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {effectiveEntitlements} from '../server/accounts.js';

export const createHandler = ({identity = authenticate, connect = database} = {}) => endpoint(['GET'], async req => {
  const user = await identity(req);
  const db = await connect();
  const entitlements = await db.runTransaction(tx => effectiveEntitlements(tx,user.uid,req.query?.id));
  return {workspaceId:req.query.id, entitlements};
});
export default createHandler();
