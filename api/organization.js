import {trustedPreviewOrigin} from '../server/admin.js';
import {HttpError} from '../server/http.js';
import {createSeatInvitation,manageOrganizationMember,seatInvitations} from '../server/private-jet.js';
import {endpoint, body} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {provisionOrganization, organizationSummary,organizationTools} from '../server/organizations.js';

export const createHandler = ({identity = authenticate, connect = database} = {}) => endpoint(['GET','POST'], async req => {
  const user = await identity(req);
  const input = req.method === 'POST' ? body(req,['name','seats','action','organizationId','branding','templates','seatId','email','memberUid','operation','role','expectedSeatId','reason','invitationId'],100000) : null;
  const db = await connect();
  if(['invite','member','revoke-invitation'].includes(input?.action)&&!trustedPreviewOrigin(req.headers?.origin))throw new HttpError(403,'organization-origin-denied');
  if(req.query?.action==='invitations')return seatInvitations(db,user.uid,req.query.id);
  if(input?.action==='revoke-invitation')return seatInvitations(db,user.uid,input.organizationId,input);
  if(input?.action==='invite')return createSeatInvitation(db,user.uid,input);
  if(input?.action==='member')return manageOrganizationMember(db,user.uid,input);
  if(input?.action)return organizationTools(db,user.uid,input.organizationId,input);
  if(req.query?.action==='tools')return organizationTools(db,user.uid,req.query.id);
  if(req.query?.action==='roster')return organizationTools(db,user.uid,req.query.id,{action:'roster'});
  return input ? provisionOrganization(db,user,input) : organizationSummary(db,user.uid,req.query?.id);
});
export default createHandler();
