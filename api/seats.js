import {endpoint, body} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {assignSeat} from '../server/organizations.js';

export const createHandler = ({identity = authenticate, connect = database} = {}) => endpoint(['POST'], async req => {
  const user = await identity(req);
  const input = body(req,['organizationId','seatId','uid']);
  return assignSeat(await connect(),user.uid,input);
});
export default createHandler();
