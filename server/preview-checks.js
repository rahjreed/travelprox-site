import {randomUUID} from 'node:crypto';
import {Firestore,root} from './firestore.js';
import {provisionIndividual,accountSummary,effectiveEntitlements} from './accounts.js';
import {provisionOrganization,assignSeat} from './organizations.js';
import {privateLead} from './leads.js';
import {adminSession,manageGrant} from './admin.js';
import {saveDraft,publishDraft,readBlog} from './blog.js';
import {saveMemberState,publishAsset,listLeads} from './member.js';
import {readPublication,recordMarketing} from './public-marketing.js';

// Called only by the secret-protected preview diagnostic. Random synthetic records are always removed.
export async function checkProvisioning(token) {
  const store = new Firestore(token), touched = new Set();
  const db = {runTransaction: action => store.runTransaction(tx => action({...tx,set:(path,value,create) => { touched.add(path); tx.set(path,value,create); }}))};
  const identities = ['owner','member','outsider'].map(name => ({uid:'probe-' + name + '-' + randomUUID(),email:name + '@example.invalid',name:'Diagnostic'}));
  const ensure = (condition, code) => { if (!condition) throw new Error(code); };
  const deny = async action => {
    try { await action(); } catch(error) { if (error.status === 403) return; throw error; }
    throw new Error('isolation-failed');
  };
  try {
    const [first,second] = await Promise.all([provisionIndividual(db,identities[0]),provisionIndividual(db,identities[0])]);
    ensure(first.workspaceId === second.workspaceId && Number(first.created) + Number(second.created) === 1,'idempotency-failed');
    const member = await provisionIndividual(db,identities[1]);
    await provisionIndividual(db,identities[2]);
    ensure(!(await accountSummary(db,identities[0].uid)).entitlements.active,'signup-access-failed');
    await deny(() => adminSession(db,identities[0]));
    await db.runTransaction(async tx => tx.set('platformAdmins/' + identities[0].uid,{active:true,role:'super-admin'},true));
    ensure((await adminSession(db,identities[0])).role === 'super-admin','admin-role-failed');
    await manageGrant(db,identities[0].uid,{workspaceId:member.workspaceId,operation:'grant',plan:'economy',source:'complimentary',reason:'Temporary isolated diagnostic grant',expectedRevision:0,validUntil:new Date(Date.now()+60000).toISOString()});
    ensure((await accountSummary(db,identities[1].uid)).entitlements.active,'manual-grant-failed');
    await manageGrant(db,identities[0].uid,{workspaceId:member.workspaceId,operation:'revoke',reason:'End temporary diagnostic grant',expectedRevision:1});
    ensure(!(await accountSummary(db,identities[1].uid)).entitlements.active,'manual-revocation-failed');
    const slug='diagnostic-' + randomUUID();
    let {post}=await saveDraft(db,identities[0].uid,{slug,title:'Temporary preview diagnostic article',excerpt:'This isolated test article is automatically removed.',body:'Temporary automated preview verification. No customer content is used.',author:'System check',category:'Diagnostic',revision:0});
    ensure((await store.get('blogPublished/' + slug)) === null,'draft-privacy-failed');
    ({post}=await publishDraft(db,identities[0].uid,{slug,revision:post.revision,publish:true}));
    ensure((await readBlog(store,slug)).post.title === post.title,'blog-publication-failed');
    await publishDraft(db,identities[0].uid,{slug,revision:post.revision,publish:false});
    ensure((await store.get('blogPublished/' + slug)) === null,'blog-unpublication-failed');
    await deny(() => db.runTransaction(tx => effectiveEntitlements(tx,identities[1].uid,first.workspaceId)));
    const organization = await provisionOrganization(db,identities[0],{name:'Diagnostic organization',seats:50});
    const orgPath = 'organizations/' + organization.organizationId;
    await deny(() => assignSeat(db,identities[0].uid,{organizationId:organization.organizationId,seatId:'1',uid:identities[0].uid}));
    // This synthetic organization is the only grant activated by the diagnostic.
    await db.runTransaction(async tx => {
      const org = await tx.get(orgPath);
      tx.set(orgPath,{...org,subscription:{status:'active',plan:'economy',seatCapacity:50,validUntil:new Date(Date.now()+60000).toISOString()}});
    });
    const assignment = {organizationId:organization.organizationId,seatId:'1',uid:identities[0].uid};
    await assignSeat(db,identities[0].uid,assignment);
    const lead = await privateLead(db,identities[0].uid,{workspaceId:first.workspaceId,name:'Diagnostic lead',email:'lead@example.invalid'},true);
    ensure((await privateLead(db,identities[0].uid,{workspaceId:first.workspaceId,id:lead.id})).email === 'lead@example.invalid','lead-readback-failed');
    await deny(() => privateLead(db,identities[1].uid,{workspaceId:first.workspaceId,id:lead.id}));
    await deny(() => assignSeat(db,identities[2].uid,{...assignment,uid:identities[2].uid}));
    await assignSeat(db,identities[0].uid,{...assignment,uid:identities[1].uid});
    ensure(!(await accountSummary(db,identities[0].uid)).entitlements.active,'revocation-failed');
    ensure((await accountSummary(db,identities[1].uid)).entitlements.active,'seat-access-failed');
    await deny(() => privateLead(db,identities[0].uid,{workspaceId:member.workspaceId,id:lead.id}));
    const third=await provisionIndividual(db,identities[2]);
    await manageGrant(db,identities[0].uid,{workspaceId:third.workspaceId,operation:'grant',plan:'first',source:'complimentary',lifetime:true,validUntil:null,reason:'Synthetic lifetime member verification',expectedRevision:0});
    ensure((await accountSummary(db,identities[2].uid)).entitlements.lifetime,'lifetime-grant-failed');
    const quiz={id:'probe-quiz',type:'travel',title:'Diagnostic quiz',brand:'Diagnostic',intro:'Temporary test',cta:'Temporary test',questions:[{text:'Test choice',options:[{text:'One',result:0},{text:'Two',result:1}]}],results:[{title:'One',description:'First test result'},{title:'Two',description:'Second test result'}]};
    await saveMemberState(db,identities[2].uid,{resource:'quizzes',data:[quiz],revision:0});
    const publication=await publishAsset(db,identities[2].uid,{type:'quiz',quizId:quiz.id,publish:true});
    ensure((await readPublication(store,publication.id)).type==='quiz','quiz-publication-failed');
    const submission={action:'submit',id:publication.id,eventId:'probe-'+randomUUID(),source:'diagnostic',answers:[1],name:'Synthetic contact',email:'contact@example.invalid',contactConsent:true,marketingConsent:false};
    await recordMarketing(db,submission);await recordMarketing(db,submission);
    ensure((await listLeads(db,identities[2].uid)).leads.length===1,'submission-idempotency-failed');
    await publishAsset(db,identities[2].uid,{type:'quiz',quizId:quiz.id,publish:false});
    return {concurrentProvisioning:true,pendingOnSignup:true,tenantIsolation:true,privateLeadWriteRead:true,seatReassignment:true,seatRevocation:true,superAdminGuard:true,manualGrants:true,blogDraftPrivacy:true,blogPublishUnpublish:true,lifetimeMembership:true,persistentQuizPublication:true,idempotentConsentedLeads:true};
  } finally {
    if (touched.size) await store.call(root + ':commit',{method:'POST',body:{writes:[...touched].map(path => ({delete:root + '/' + path}))}});
  }
}
