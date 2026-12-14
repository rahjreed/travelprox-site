import {answerPairs} from './answer-rows.js';
import {randomUUID} from 'node:crypto';
import {effectiveEntitlements} from './accounts.js';
import {HttpError} from './http.js';

export async function privateLead(db, uid, input, write = false) {
  if (write && (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 150 || typeof input.email !== 'string' || input.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email) || (input.notes !== undefined && (typeof input.notes !== 'string' || input.notes.length > 2000)))) throw new HttpError(400,'invalid-lead');
  if (!write && (typeof input.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(input.id))) throw new HttpError(400,'invalid-lead');
  const id = write ? randomUUID() : input.id;
  return db.runTransaction(async tx => {
    const entitlement = await effectiveEntitlements(tx,uid,input.workspaceId);
    if (!entitlement.active || entitlement.funnels < 1) throw new HttpError(403,'membership-required');
    const path = 'workspaces/' + input.workspaceId + '/members/' + uid + '/leads/' + id;
    if (!write) {
      const lead = await tx.get(path);
      if (!lead) throw new HttpError(404,'lead-not-found');
      return {id,...lead,...(lead.responses?{responses:answerPairs(lead.responses)}:{})};
    }
    const lead = {ownerUid:uid,name:input.name.trim(),email:input.email.trim(),notes:input.notes || '',createdAt:new Date().toISOString()};
    tx.set(path,lead,true);
    return {id,...lead};
  });
}
