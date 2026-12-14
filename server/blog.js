import {HttpError} from './http.js';
import {requireBlogEditor} from './blog-access.js';
import {audit} from './admin.js';

export const validSlug = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 90 && !['index','admin','api'].includes(value);
const text = (value,min,max) => typeof value === 'string' && value.trim().length >= min && value.length <= max;
export function publicPost(post, includeBody = true) {
  return {slug:post.slug,title:post.title,excerpt:post.excerpt,author:post.author,category:post.category,publishedAt:post.publishedAt,...(includeBody ? {body:post.body} : {})};
}
export async function readBlog(db, slug, after = '') {
  if (slug) {
    if (!validSlug(slug)) throw new HttpError(400,'invalid-slug');
    const post = await db.get('blogPublished/' + slug);
    if (!post) throw new HttpError(404,'post-not-found');
    return {post:publicPost(post)};
  }
  if (after && !validSlug(after)) throw new HttpError(400,'invalid-cursor');
  const rows = await db.list('blogPublished',{limit:13,after,fields:['slug','title','excerpt','author','category','publishedAt']});
  const posts = rows.slice(0,12).map(row => publicPost(row.data,false));
  return {posts,next:rows.length > 12 ? rows[11].id : null};
}
export async function readDraft(db, uid, slug) {
  if (!validSlug(slug)) throw new HttpError(400,'invalid-slug');
  return db.runTransaction(async tx => {
    await requireBlogEditor(tx,uid);
    const post = await tx.get('blogDrafts/' + slug);
    if (!post) throw new HttpError(404,'post-not-found');
    return {post};
  });
}
export async function saveDraft(db,uid,input) {
  if (!validSlug(input.slug) || !text(input.title,3,140) || !text(input.excerpt,10,300) || !text(input.body,20,16000) || !text(input.author,2,100) || !text(input.category,2,60) || !Number.isSafeInteger(input.revision) || input.revision < 0) throw new HttpError(400,'invalid-post');
  return db.runTransaction(async tx => {
    await requireBlogEditor(tx,uid);
    const path = 'blogDrafts/' + input.slug, current = await tx.get(path);
    if ((current?.revision || 0) !== input.revision) throw new HttpError(409,'post-conflict');
    const now = new Date().toISOString();
    const post = {slug:input.slug,title:input.title.trim(),excerpt:input.excerpt.trim(),body:input.body.trim(),author:input.author.trim(),category:input.category.trim(),status:'draft',isPublic:current?.isPublic === true,revision:input.revision + 1,createdAt:current?.createdAt || now,updatedAt:now,publishedAt:current?.publishedAt || null};
    tx.set(path,post,!current);
    audit(tx,uid,'blog-draft-saved',input.slug,{revision:post.revision});
    return {post};
  });
}
export async function publishDraft(db,uid,{slug,revision,publish}) {
  if (!validSlug(slug) || !Number.isSafeInteger(revision) || typeof publish !== 'boolean') throw new HttpError(400,'invalid-post');
  return db.runTransaction(async tx => {
    await requireBlogEditor(tx,uid);
    const path = 'blogDrafts/' + slug,current = await tx.get(path);
    if (!current) throw new HttpError(404,'post-not-found');
    if (current.revision !== revision) throw new HttpError(409,'post-conflict');
    const now = new Date().toISOString();
    const post = {...current,status:publish ? 'published' : 'draft',isPublic:publish,revision:revision + 1,updatedAt:now,publishedAt:publish ? current.publishedAt || now : current.publishedAt};
    tx.set(path,post);
    if (publish) tx.set('blogPublished/' + slug,publicPost(post));
    else tx.delete('blogPublished/' + slug);
    audit(tx,uid,publish ? 'blog-published' : 'blog-unpublished',slug,{revision:post.revision});
    return {post};
  });
}
