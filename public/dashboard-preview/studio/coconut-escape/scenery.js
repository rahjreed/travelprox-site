import {palm} from './sprites.js';

// A hand-built tropical vacation postcard, in a 368-pixel square.
export function postcard(c) {
  let seed=127;
  const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const sky=['#211b46','#2f2452','#432958','#65365f','#854269','#b15370','#d56470','#ef7c73','#ff9c7c','#ffc086'];
  const bands=[0,36,62,91,123,143,162,179,192,203,216];
  sky.forEach((color,i)=>rect(0,bands[i],368,bands[i+1]-bands[i],color));
  for(let i=0;i<64;i++) {
    const x=random(368),y=random(132);rect(x,y,random(3)+1,1,y>65?'#b97586':'#b397bc');
    if(i%11===0){rect(x-1,y,4,1,'#ffdcaa');rect(x+1,y-2,1,5,'#ffdcaa');}
  }
  // Horizontal cuts turn the disc into a bank of light at the waterline.
  for(let y=106;y<216;y++) {
    const w=Math.round(Math.sqrt(Math.max(0,55**2-(y-161)**2)));
    if(y>168 && (y%9<2 || (y>190 && y%5<2)))continue;
    rect(181-w,y,w*2,1,y<138?'#fff2b0':y<166?'#ffdf89':'#ffc06c');
  }
  for(const [x,y,w] of [[-4,122,50],[275,108,26],[17,156,74],[245,149,67],[119,178,45],[298,178,64]]) {
    rect(x,y,w,2,'#ffab96');rect(x+7,y-2,w/2,2,'#f68e8c');rect(x+16,y+4,w+10,1,'#ffc799');
  }
  // Distant stepped mountains and terraced resort buildings.
  for(let x=0;x<368;x+=2) {
    const h=Math.max(0,23-Math.abs(x-33)*.37,11-Math.abs(x-74)*.31,17-Math.abs(x-291)*.46,32-Math.abs(x-349)*.44);
    rect(x,215-Math.floor(h),2,Math.ceil(h)+2,'#8d5375');
    const ridge=Math.max(0,12-Math.abs(x-15)*.22,16-Math.abs(x-309)*.31);
    rect(x,215-Math.floor(ridge),2,Math.ceil(ridge)+1,'#67466c');
  }
  for(const [x,y,w,h] of [[27,188,14,26],[42,195,12,20],[54,181,21,34],[61,175,9,8],[78,199,14,16],[282,194,17,21]]) {
    rect(x,y,w,h,'#614e70');rect(x-1,y,w+2,2,'#e99887');rect(x,y+2,2,h-2,'#a16e80');
    for(let wy=y+5;wy<y+h-2;wy+=5)for(let wx=x+4;wx<x+w-1;wx+=4)rect(wx,wy,2,2,'#edbb90');
  }
  rect(0,215,368,105,'#3c8191');rect(0,216,368,13,'#9db3a2');
  rect(0,229,368,19,'#669e9e');rect(0,248,368,18,'#448c99');rect(0,266,368,55,'#367b90');
  for(let i=0;i<670;i++) {
    const x=random(368),y=216+random(101),mid=Math.abs(x-181)<12+(y-215)*.78;
    rect(x,y,random(y>250?13:7)+1,1,mid?['#ffd592','#e6bc93','#f6ad86'][i%3]:['#78b5b0','#5297a0','#98bdb1'][i%3]);
  }
  // Sailboats.
  for(const [x,y,s] of [[96,241,1],[244,236,.62]]) {
    c.save();c.translate(x,y);c.scale(s,s);
    rect(-13,0,26,2,'#573e57');rect(-10,2,18,2,'#734462');rect(0,-26,1,26,'#64495c');
    for(let i=0;i<23;i++){rect(2,i-24,1+Math.floor(i*.43),1,'#ffe5aa');if(i>6)rect(-Math.floor(i*.44),i-24,Math.floor(i*.44)-1,1,'#e67f70');}
    c.restore();
  }
  // Small prop plane above the sunset.
  c.save();c.translate(282,128);
  rect(-13,-1,25,3,'#ffdfaa');rect(-9,-3,8,2,'#e6b4aa');rect(-14,-5,3,5,'#faac97');
  rect(-3,2,9,2,'#723f64');rect(-4,4,4,2,'#723f64');rect(1,-4,6,2,'#ffdb9f');rect(12,-3,1,7,'#ffcda3');c.restore();
  for(let x=0;x<368;x+=2) {
    const y=278+Math.round(15*Math.sin(x/87)-x*.045);
    rect(x,y,2,368-y,'#f4bc89');rect(x,y-2,2,2,'#fbe4af');
    const dune=304+Math.round(9*Math.sin(x/56));
    rect(x,dune,2,368-dune,'#dc9380');
  }
  for(let i=0;i<340;i++) {
    const x=random(368),y=296+random(72);rect(x,y,1+random(4),1,i%3?'#f0b48a':'#c98577');
  }
  // Raised beach hut, awning and ladder on the far right.
  rect(282,257,3,24,'#624963');rect(303,257,3,22,'#624963');rect(278,243,31,18,'#e0a278');
  rect(277,258,34,4,'#825c69');rect(282,246,10,9,'#4b6474');rect(296,246,9,9,'#4b6474');
  for(let y=0;y<9;y++)rect(274+y,243-y,39-y*2,1,y%3?'#b96368':'#f19578');
  rect(280,237,28,1,'#f9b28a');for(let y=261;y<278;y+=3)rect(293,y,9,1,'#8a696a');
  for(const [x,y,s] of [[35,295,1],[234,279,.6]]) {
    c.save();c.translate(x,y);c.scale(s,s);rect(0,-21,2,21,'#70425a');
    for(let i=0;i<9;i++) {rect(-16+i*1.5,-17-i,33-i*3,1,'#f28776');rect(-5+i*.5,-17-i,9-i,1,'#ffe3a0');}
    rect(-9,1,20,2,'#ae7d75');c.restore();
  }
  palm(c,-5,300,3.8,false);palm(c,374,276,4.7,true,true);
  palm(c,350,274,2.4,true,true);palm(c,4,259,1.9,true);
  // Foreground island silhouette and spiky sea grass frame the cabinet controls.
  for(let x=0;x<368;x+=2) {
    const y=348+Math.round(8*Math.sin(x/46)-Math.pow(Math.abs(x-180)/180,3)*16);
    rect(x,y,2,368-y,'#40324e');
    if(random(3)===0)rect(x,y-random(6),2,8,'#40324e');
  }
}
