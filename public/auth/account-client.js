// Same-origin requests; tokens are never logged or written to application storage.
export async function provisionAndRead(user) {
  const token = await user.getIdToken(true);
  const headers = {Authorization:'Bearer ' + token,'Content-Type':'application/json'};
  const created = await fetch('/api/account',{method:'POST',headers,body:'{}'});
  if (!created.ok) throw new Error((await created.json()).error || 'service-unavailable');
  const response = await fetch('/api/account',{headers});
  if (!response.ok) throw new Error((await response.json()).error || 'service-unavailable');
  return response.json();
}
