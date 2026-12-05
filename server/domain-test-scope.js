// The explicitly authorized temporary exception never includes the apex/wildcard.
export const controlledTestHostname='tpx-test.callistadigital.com';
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
