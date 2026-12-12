export const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;

// These are the exact disposable shapes created by Prepare. A successful foreign
// save/update would change revision, content or notes and must fail this check.
export function fixtureIntact(funnel,lead,ref,uid){
 const meta=funnel.selected,draft=funnel.draft;
 return !!meta&&meta.id===ref.funnel&&meta.ownerUid===uid&&meta.workspaceId===ref.workspace&&meta.name==='LR3B Disposable Isolation Draft'&&meta.slug==='lr3b-isolation-probe'&&meta.root===false&&meta.status==='draft'&&meta.revision===0&&meta.createdAt===meta.updatedAt&&
  !!draft&&draft.website===null&&draft.quiz===null&&draft.revision===0&&draft.updatedAt===meta.createdAt&&
  lead.id===ref.lead&&lead.ownerUid===uid&&lead.name==='LR3B Disposable Isolation Lead'&&lead.email==='lr3b-isolation@example.invalid'&&lead.notes==='Disposable isolation baseline; no subscriber content.'&&lead.revision===undefined&&lead.updatedAt===undefined;
}
