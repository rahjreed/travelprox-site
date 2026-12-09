const liveStatuses=['active','trialing'];

export function recoveryState(grant,record,now=Date.now()){
  if(grant?.source==='subscription'){
    const status=record?.subscriptionStatus||grant.subscriptionStatus;
    if(['canceled','incomplete_expired'].includes(status))return 'returning';
    if(['past_due','unpaid','incomplete'].includes(status))return 'payment';
    if(grant.status!=='active'||Date.parse(grant.validUntil)<=now)return 'expired';
  }
  if(['complimentary','promotion','affiliate','organization'].includes(grant?.source)&&
    (grant.status!=='active'||grant.lifetime!==true&&Date.parse(grant.validUntil)<=now))return 'expired';
  return null;
}

export function canResumeCancellation(grant,record,now=Date.now()){
  return liveStatuses.includes(record?.subscriptionStatus)&&record.cancelAtPeriodEnd===true&&
    !record.scheduleId&&!record.paymentPending&&record.paymentSetup?.status!=='applying'&&
    !['executing','submitted'].includes(record.nativeOperation?.status)&&
    grant.status==='active'&&Date.parse(grant.validUntil)>now&&
    Date.parse(record.cancelAt||record.currentPeriodEnd)>now;
}
