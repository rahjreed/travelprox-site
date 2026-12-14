// Retained campaigns never reserve marketing capacity after Arcade entitlement loss.
export async function arcadeSlotsUsed(tx,ctx){const slots=await tx.get(ctx.path+'/state/arcadeSlots');if(!slots?.ids?.length)return 0;if(!ctx.entitlements.arcadePlus){const admin=await tx.get('platformAdmins/'+ctx.profile.uid);if(!admin?.active||admin.role!=='super-admin')return 0;}return slots.ids.length;}
