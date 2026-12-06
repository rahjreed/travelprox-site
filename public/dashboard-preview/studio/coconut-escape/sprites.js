// Original low-resolution sprites. Everything is painted on an integer pixel grid.
const cream='#fff1c5';
function brush(c) {
  return (x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
}
export function coconut(c,x,y) {
  const r=brush(c); r(x-2,y-2,4,5,'#ae623e');r(x-3,y-1,6,3,'#d59054');
  r(x-2,y-2,3,1,'#ffdb8a');r(x-2,y-1,1,2,'#ffe5ac');r(x+1,y-1,1,1,'#66324a');r(x,y+1,1,1,'#76364a');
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
