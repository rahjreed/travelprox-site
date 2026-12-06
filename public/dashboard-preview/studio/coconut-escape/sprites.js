// Original low-resolution sprites. Everything is painted on an integer pixel grid.
export const bossColors=['#ff695f','#f49adb','#69cfff','#e8bb57'];
const ink='#1e1837',cream='#fff1c5';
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

export function person(c,x,y,{id=-1,style='man',dir='down',frame=0,scared=false,flash=false,returning=false}={}) {
  c.save();c.translate(Math.round(x),Math.round(y));
  if(dir==='left') c.scale(-1,1);
  const r=brush(c), side=dir==='right'||dir==='left', back=dir==='up', female=style==='woman' && id<0;
  const boss=id>=0,accent=scared?(flash?cream:'#8699ff'):boss?bossColors[id]:female?'#ff836d':'#59d3c4';
  const skin=scared?'#b8e5ff':(female||id===2?'#cb8863':id===3?'#b57357':'#efba89');
  const hair=scared?'#415e9d':female?'#643446':id===3?'#92869c':'#4a2d41';
  const phase=frame%4, stride=[-2,0,2,0][phase], bob=phase%2;
  if(returning) {
    r(-4,-2,8,6,ink);r(-3,-1,6,4,'#e8a259');r(-2,-4,4,2,cream);r(0,0,1,1,cream);c.restore();return;
  }
  r(-5,7,10,2,'#101627');c.translate(0,-bob);
  // The far limbs swing in opposition to the near limbs.
  const legs=side?[[1,-stride],[-1,stride]]:[[-2,stride],[2,-stride]];
  for(const [base,swing] of legs) {
    const foot=side?base+swing:base, lift=side?Math.abs(swing)/2:Math.max(0,swing);
    r(base-1,3,3,3,boss?'#263654':'#514160');r(foot-1,5-lift,2,2,boss?'#344968':skin);
    r(foot-1,7-lift,side?4:3,2,boss?'#909db0':cream);
  }
  r(-4,-2,8,6,ink);r(-3,-2,6,5,accent);r(-3,3,6,1,boss?'#344361':'#575273');
  if(boss) {
    r(-3,-1,6,4,scared?'#4b5899':'#31435d');r(side?1:-1,-2,side?2:3,2,cream);
    if(!back) r(side?2:0,0,1,3,accent);
  } else {
    r(-3,-2,6,1,'#fff0b8');r(-2,0,1,1,'#ffe6ac');r(1,1,2,1,'#ffe6ac');
  }
  for(const [arm,swing] of (side?[[2,-stride],[-2,stride]]:[[-4,stride],[3,-stride]])) {
    const ax=arm+(side?swing:0), ay=-1+(side?0:Math.sign(swing));
    r(ax,ay,2,2,boss?accent:skin);r(ax,ay+2,2,2,skin);
  }
  r(-3,-8,6,6,hair); r(-4,-7,8,4,hair);
  if(!back) {
    r(side?-1:-3,-6,side?5:6,4,skin);r(side?3:-2,-5,side?2:1,1,ink);
    if(!side)r(1,-5,1,1,ink);
    if(boss && id%2===0 && !scared)r(side?1:-3,-6,side?4:6,2,'#17253b');
    if(scared)r(side?2:-1,-3,2,2,'#4f4c83');
  }
  if(!boss && !female) {
    r(-3,-10,6,3,'#f1c87d');r(-4,-8,8,1,'#ae695a');r(-5,-7,side?11:10,1,'#ffde91');
  } else if(female || id===1) {
    r(-4,-6,2,5,hair);r(side?-5:2,-5,2,4,hair);r(-3,-8,6,1,accent);r(-4,-7,2,2,cream);
  } else {r(-3,-9,5,2,hair);r(-2,-9,3,1,scared?'#a4c4ff':'#b39793');}
  c.restore();
}
