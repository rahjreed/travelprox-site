const textFields=[
 ['title',140,'Article title'],
 ['category',80,'Category'],
 ['body',20000,'Article text'],
 ['seo',160,'SEO description'],
 ['cta',100,'Travel offer button text'],
 ['url',2048,'Travel offer link'],
 ['imageAlt',160,'Image description']
];

export const blogImageData=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

export function prepareArticleForSave(input){
 const article={...input};
 for(const [field,max,label] of textFields){
  const value=input[field]??'';
  if(typeof value!=='string'||value.length>max)return invalid(field,label+' must be '+max+' characters or fewer.');
  article[field]=field==='body'?value:value.trim();
 }
 if(!article.title)return invalid('title','Add an article title before saving.');
 if(article.url){
  try{
   const bareDomain=/^(?:[^\s./:@?#\\]+\.)+[^\s./:@?#\\]+(?=[:/?#]|$)/u;
   const value=bareDomain.test(article.url)?'https://'+article.url:article.url;
   const url=new URL(value);
   if(!/^https:\/\//i.test(value)||url.username||url.password||url.href.length>2048)throw Error();
   article.url=url.href;
  }catch{return invalid('url','Enter a valid HTTPS travel offer link, such as https://example.com/trips, or leave it blank.');}
 }
 if(typeof article.image!=='string'||article.image.length>180000||(article.image&&!blogImageData.test(article.image))){
  return invalid('image','Choose the featured image again. Supported formats are JPG, PNG, WebP, and AVIF.');
 }
 return {article};
}

function invalid(field,message){return {issue:{field,message,code:'invalid-blog-'+field.replace(/[A-Z]/g,ch=>'-'+ch.toLowerCase())}};}
