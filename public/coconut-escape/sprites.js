// Original low-resolution sprites. Everything is painted on an integer pixel grid.
const cream='#fff1c5';
function brush(c) {
  return (x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
}
export function coconut(c,x,y) {
  const r=brush(c); r(x-2,y-2,4,5,'#ae623e');r(x-3,y-1,6,3,'#d59054');
  r(x-2,y-2,3,1,'#ffdb8a');r(x-2,y-1,1,2,'#ffe5ac');r(x+1,y-1,1,1,'#66324a');r(x,y+1,1,1,'#76364a');
}
export function cocoBomb(c,x,y) {
  const r=brush(c);
  // Round shell with a shaded edge, rough fibers and three coconut eyes.
  r(x-5,y-1,9,7,'#673820');
  r(x-6,y+1,11,4,'#673820');
  r(x-4,y-2,7,9,'#673820');
  r(x-5,y+1,9,4,'#b87543');
  r(x-4,y-1,7,3,'#ca8c53');
  r(x-3,y-1,3,1,'#f0bf81');
  r(x-4,y+1,1,2,'#e4a66a');
  r(x-2,y+5,5,1,'#94532e');
  r(x+3,y+2,1,2,'#94532e');
  r(x-2,y+2,1,1,'#5c301f');
  r(x,y+1,1,1,'#5c301f');
  r(x+1,y+3,1,1,'#5c301f');
  // The stepped fuse ends in a gold cross with a white-hot center.
  r(x-1,y-4,2,3,'#e1bd83');
  r(x,y-5,3,2,'#e1bd83');
  r(x+2,y-6,3,1,'#ffd269');
  r(x+2,y-5,5,1,'#ffb344');
  r(x+4,y-7,1,5,'#ffb344');
  r(x+4,y-5,1,1,'#fffbe0');
}
export function drink(c,x,y) {
  const r=brush(c);r(x-3,y,7,2,cream);r(x-2,y+2,5,2,'#ffa655');r(x-1,y+4,3,1,'#ff796c');
  r(x,y+5,1,2,cream);r(x-2,y+7,5,1,cream);r(x+1,y-4,1,4,cream);
  r(x-3,y-4,9,1,'#ff5c9d');r(x-1,y-5,5,1,'#ffb3bb');r(x,y-6,2,1,cream);r(x+3,y-2,1,2,'#75f2cc');
}
export function palm(c,x,y,s=1,dark=false,flip=false) {
  c.save();c.translate(x,y);c.scale(flip?-s:s,s);
  const r=brush(c),leaf=dark?'#123137':'#187568',light=dark?'#1e4549':'#46c68a';
  for(let i=0;i<12;i++) {
    const offset=Math.round(4*Math.sin(i/9));
    r(offset,-i*2,3,3,dark?'#342c47':'#ab6747');r(offset,-i*2,1,2,dark?'#61465a':'#efad62');
  }
  const fronds=[[-1,-1,10,-6],[-1,0,12,3],[-1,1,8,8],[1,-1,9,-7],[1,0,13,1],[1,1,9,8]];
  for(const [sign,,len,end] of fronds) for(let i=0;i<=len;i++) {
    const a=i/len, px=4+sign*i, py=-23+Math.round(end*a-4*Math.sin(a*Math.PI));
    r(px,py,2,i<len-2?3:2,leaf);r(px,py,1,1,light);if(i%3===1)r(px,py+2,1,2,leaf);
  }
  r(3,-22,3,2,dark?'#865865':'#ed9d4c');c.restore();
}

export function fruit(c,x,y,kind='cherries'){
  c.save();c.translate(Math.round(x),Math.round(y));const r=brush(c);
  const body=(color,light,shade)=>{r(-4,-4,8,9,color);r(-5,-2,10,5,color);r(-3,5,6,1,shade);r(-3,-3,2,3,light);r(3,0,2,4,shade);};
  const leaf=()=>{r(-1,-6,5,2,'#65d38a');r(0,-7,2,2,'#2f9768');};
  if(kind==='cherries'){
    r(-1,-6,2,2,'#81d994');r(-2,-4,1,4,'#65b47a');r(1,-5,2,2,'#65b47a');r(3,-3,1,4,'#65b47a');
    for(const dx of [-3,3]){r(dx-2,0,5,5,'#e63855');r(dx-3,1,7,3,'#ef4961');r(dx-2,0,2,2,'#ffb1aa');r(dx+1,3,2,2,'#9b2448');}
  }else if(kind==='strawberry'){
    r(-5,-4,10,4,'#ec375b');r(-4,0,8,3,'#ec375b');r(-2,3,4,3,'#bb284f');r(-4,-6,8,2,'#5cc77e');r(-1,-7,2,2,'#8ce49a');
    for(const [a,b]of [[-3,-2],[0,-2],[3,-1],[-2,1],[1,3]])r(a,b,1,1,'#ffe6a3');
  }else if(kind==='peach'){body('#ffa276','#ffdfae','#d86168');r(0,-2,1,6,'#e78075');leaf();}
  else if(kind==='pineapple'){body('#eab846','#ffe49b','#a7703d');for(let j=-3;j<5;j+=3)for(let i=-3;i<5;i+=3)r(i,j,1,1,'#aa783e');r(-3,-7,2,4,'#479c71');r(0,-8,2,5,'#78d187');r(3,-7,2,4,'#479c71');}
  else if(kind==='mango'){body('#f6ae43','#ffe397','#df6947');r(-4,2,2,3,'#d87945');leaf();}
  else if(kind==='watermelon'){r(-6,-3,12,3,'#ff6378');r(-5,0,10,3,'#f94b62');r(-4,3,8,2,'#ffe6b4');r(-3,5,6,1,'#59c17d');r(-5,3,2,2,'#59c17d');r(3,3,2,2,'#59c17d');for(const [a,b]of [[-3,-1],[0,1],[3,-1]])r(a,b,1,2,'#522c48');}
  else if(kind==='grapes'){for(const [a,b]of [[-3,-3],[2,-3],[-4,1],[0,1],[4,1],[-2,5],[2,5]]){r(a-2,b-2,4,4,'#9c65db');r(a-1,b-2,2,1,'#d6b1ff');}leaf();}
  else {body('#e9509e','#ffc0e0','#a92e75');for(const [a,b]of [[-5,-4],[4,-4],[-5,2],[4,2],[0,-6]])r(a,b,2,2,'#80d58c');}
  c.restore();
}

