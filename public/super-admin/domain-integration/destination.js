// Never turn a server response into an unrestricted browser redirect.
export function authorizationDestination(value){
  const url=new URL(value);
  if(url.origin!=='https://vercel.com'||url.username||url.password||url.hash||
    url.pathname!=='/roger-reeds-projects/~/integrations/tpx-domain-manager'||
    [...url.searchParams.keys()].length!==1||
    !/^[A-Za-z0-9_-]{43}$/.test(url.searchParams.get('state')||''))throw new Error('Invalid installation destination.');
  return url.href;
}
