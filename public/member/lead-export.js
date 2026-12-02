// Provider-neutral export; contact permission and marketing consent stay distinct.
export function leadCsv(rows){
  const keys=['name','email','quiz','result','source','marketingConsent','consentAt','createdAt'];
  const cell=value=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';
  return [keys.join(','),...rows.filter(row=>row.contactConsent||row.consent?.includes('Email')).map(row=>keys.map(key=>cell(row[key])).join(','))].join('\r\n');
}
