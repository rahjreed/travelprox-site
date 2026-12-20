const maxSize=15*1024*1024;

export async function prepareBlogImage(file,{maxSide=1600,encodedLimit=170000}={}){
 if(file.size>maxSize)throw Error('Choose an image under 15 MB.');
 if(!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)&&!(file.type===''&&/\.(jpe?g|png|webp|avif)$/i.test(file.name)))throw Error('Choose a JPG, PNG, WebP, or AVIF image.');
 const source=URL.createObjectURL(file);
 try{
  const image=new Image();
  image.src=source;
  try{await image.decode();}catch{throw Error('This image could not be opened. Try a JPG or PNG.');}
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('2d');
  if(!image.naturalWidth||!image.naturalHeight||!context)throw Error('Image resizing is unavailable in this browser.');
  let size=Math.min(1,maxSide/Math.max(image.naturalWidth,image.naturalHeight));
  for(let step=0;step<8;step++){
   canvas.width=Math.max(1,Math.round(image.naturalWidth*size));
   canvas.height=Math.max(1,Math.round(image.naturalHeight*size));
   context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
   context.drawImage(image,0,0,canvas.width,canvas.height);
   for(const quality of [0.84,0.72,0.58]){
    const value=canvas.toDataURL('image/jpeg',quality);
    if(value.startsWith('data:image/jpeg;base64,')&&value.length<=encodedLimit)return value;
   }
   size*=0.75;
  }
  throw Error('This photo could not be resized. Try a smaller copy.');
 }finally{URL.revokeObjectURL(source);}
}
