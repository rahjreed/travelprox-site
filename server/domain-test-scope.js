// The explicitly authorized temporary exception never includes the apex/wildcard.
export const controlledTestHostname='tpx-test.callistadigital.com';
export const subscriberAuditHostname='tpx-audit.travelprox.com';
export const liveFunnelAuditHostname='tpx-funnel-audit.travelprox.com';
export function subscriberAuditEnabled(env=process.env,now=Date.now()){
 const until=Date.parse(env.TPX_SUBSCRIBER_DOMAIN_AUDIT_UNTIL||'');
 return env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='preview/multi-tenant-foundation'&&
  env.TPX_CUSTOM_DOMAIN_PROJECT_ID==='prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn'&&env.TPX_CUSTOM_DOMAIN_TEAM_ID==='team_4DmeYQFJsRmDgmNg1LLsxfid'&&
  env.TPX_CUSTOM_DOMAIN_GIT_BRANCH==='preview/multi-tenant-foundation'&&Number.isFinite(until)&&until>now&&until<=now+7200000;
}
export function funnelValidationEnabled(env=process.env,now=Date.now()){
 return subscriberAuditEnabled({...env,TPX_SUBSCRIBER_DOMAIN_AUDIT_UNTIL:env.TPX_FUNNEL_VALIDATION_UNTIL},now);
}
export function liveFunnelAuditEnabled(env=process.env,now=Date.now()){
 return subscriberAuditEnabled({...env,TPX_SUBSCRIBER_DOMAIN_AUDIT_UNTIL:env.TPX_LIVE_FUNNEL_AUDIT_UNTIL},now);
}
export function isControlledTestHost(host,env=process.env){
  return host===controlledTestHostname&&env.VERCEL_ENV==='preview'&&
    env.VERCEL_GIT_COMMIT_REF==='preview/multi-tenant-foundation'&&env.TPX_CUSTOM_DOMAIN_TEST_HOSTNAME===host;
}
export function mutationWindow(host,env=process.env,now=Date.now()){
  const until=Date.parse(env.TPX_CUSTOM_DOMAIN_MUTATIONS_UNTIL||'');
  return typeof host==='string'&&host===env.TPX_CUSTOM_DOMAIN_TEST_HOSTNAME&&/^[a-z0-9.-]+$/.test(host)&&
    host!=='notimetoshare.com'&&!host.endsWith('.notimetoshare.com')&&env.VERCEL_ENV==='preview'&&
    env.VERCEL_GIT_COMMIT_REF==='preview/multi-tenant-foundation'&&env.TPX_CUSTOM_DOMAIN_AUTOMATION==='true'&&
    Number.isFinite(until)&&until>now&&until<=now+7200000;
}
