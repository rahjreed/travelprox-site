import {POWER_WARNING_TICKS,BOMB_WAVE_TICKS} from './engine.js';
import {COLS,ROWS,TUNNEL} from './maze.js';
import {palm,coconut,drink,fruit} from './sprites.js';
import {CHARACTER_SIZE,person} from './characters.js';
import {postcard} from './scenery.js';
const TILE=16, SIZE=COLS*TILE;
const center=t=>(t+.5)*TILE;
function layer(paint) {
  const image=document.createElement('canvas');image.width=SIZE;image.height=ROWS*TILE;
  paint(image.getContext('2d'));return image;
}
// Destination art palettes: independent of the reusable collision maps.
const MAZE_THEMES = Object.freeze({
  "Aruba": [
    "#244453",
    "#63b8b5",
    "#174f63",
    "#b2f1e3",
    "#2794a6"
  ],
  "Jamaica": [
    "#49333b",
    "#d88a72",
    "#713e44",
    "#ffd3a6",
    "#ae646d"
  ],
  "Bermuda": [
    "#283f38",
    "#9ab76b",
    "#405e44",
    "#def2ac",
    "#4d9880"
  ],
  "Bahama": [
    "#36334d",
    "#a294d2",
    "#4b417a",
    "#e4d7ff",
    "#6b82bd"
  ],
  "Key Largo": [
    "#2c4050",
    "#dfbc79",
    "#7b583d",
    "#ffe7ae",
    "#2d9ba8"
  ],
  "Montego": [
    "#44372f",
    "#ce9c57",
    "#684537",
    "#ffe0a1",
    "#388579"
  ],
  "Kokomo": [
    "#43304a",
    "#d68cb1",
    "#824769",
    "#ffd2ed",
    "#6e92c5"
  ],
  "Florida Keys": [
    "#284344",
    "#75c59b",
    "#2d685a",
    "#caffde",
    "#48acb3"
  ],
  "Sunset Key": [
    "#49363a",
    "#e7a06a",
    "#8c4b47",
    "#ffe1a1",
    "#c4737b"
  ],
  "Coral Cove": [
    "#2e3c50",
    "#e4959f",
    "#884e69",
    "#ffdbcf",
    "#3997b5"
  ],
  "Palm Panic": [
    "#323e2c",
    "#b0ca55",
    "#4c6c32",
    "#efffb1",
    "#639b65"
  ],
  "Resort Run": [
    "#363b4b",
    "#c3c6bb",
    "#536b73",
    "#fff7dc",
    "#5696ad"
  ],
  "Cruise Craze": [
    "#26344e",
    "#81a8d6",
    "#314e88",
    "#d8ecff",
    "#397ea8"
  ],
  "Lagoon Loop": ["#225358", "#80f1db", "#3da9ab", "#80f1db", "#398f9a"],
  "Island Harbour": ["#494364", "#d0b4ed", "#9b85c8", "#d0b4ed", "#398f9a"],
  "Mango Bay": ["#635029", "#ffe295", "#c29c49", "#ffe295", "#398f9a"],
  "Tiki Trails": ["#493426", "#f2a76e", "#a77147", "#f2a76e", "#398f9a"],
  "Golden Palms": ["#535126", "#f4db74", "#bfa547", "#f4db74", "#398f9a"],
  "Paradise Point": ["#314946", "#a7f0c8", "#5aa58d", "#a7f0c8", "#398f9a"],
  "Midnight Marina": [
    "#292e45",
    "#9380ba",
    "#4d3a70",
    "#cbbdf7",
    "#536eb5"
  ]
});
function blend(a,b,t){
  const v=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
  const x=v(a),y=v(b);
  return '#'+x.map((n,i)=>Math.round(n+(y[i]-n)*t).toString(16).padStart(2,'0')).join('');
}
function destinationColors(destination,lit){
  const [floor,base,mosaic,accent,water]=MAZE_THEMES[destination]||MAZE_THEMES.Aruba;
  const stone=lit?blend(base,'#ffffff',.25):base;
  const top=blend(stone,'#ffffff',.35),mid=blend(stone,'#30263a',.22);
  const mortar=blend(stone,'#30263a',.45),shadow=blend(stone,'#191b2c',.65);
  return {sand:[floor,floor,blend(floor,'#ffffff',.025),blend(floor,'#ffffff',.045)],
    sandLight:blend(floor,'#ffffff',.09),sandDark:blend(floor,'#000000',.10),sandSpeck:blend(floor,'#ffffff',.12),
    stone,top,mid,mortar,shadow,trim:lit?blend(accent,'#ffffff',.3):accent,
    tileBlue:mosaic,tileShade:blend(mosaic,accent,.25),
    water:blend(water,'#132b44',.35),wave:water,foam:blend(water,'#ffffff',.5)};
}
function classicWalls(c,lit,layout) {
  const r=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  r(0,0,SIZE,ROWS*TILE,'#16192f');
  const wall=(x,y)=>layout.rows[y]?.[x]==='#';
  for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++) {
    const px=x*TILE,py=y*TILE;
    if(!wall(x,y)) continue;
    r(px,py,TILE,TILE,lit?'#70597c':layout.palette.wall);
    const edge=lit?'#ffe4ad':layout.palette.edge,shade=lit?'#eebc97':layout.palette.shade;
    if(!wall(x,y-1)){r(px,py,TILE,2,edge);r(px,py+2,TILE,1,shade);}
    if(!wall(x-1,y)){r(px,py,2,TILE,shade);r(px+2,py+2,1,TILE-3,'#457878');}
    if(!wall(x+1,y))r(px+TILE-2,py,2,TILE,shade);
    if(!wall(x,y+1)){r(px,py+TILE-3,TILE,1,shade);r(px,py+TILE-2,TILE,2,lit?'#ffbda2':'#71979a');}
    if((x*7+y*13)%5===0){r(px+5,py+7,4,1,'#315864');r(px+7,py+5,1,2,'#315864');}
  }
  for(const [x,y] of [[3,4],[19,4],[10,8],[8,14],[14,14],[4,20],[18,20]]) {
    if(wall(x,y))palm(c,center(x)-2,center(y)+6,.49);
  }
  // A candy-striped awning and neon entrance mark the bosses' resort office.
  r(9*TILE,11*TILE,5*TILE,TILE,'#382940');
  for(let i=0;i<16;i++)r(9*TILE+i*5,11*TILE,5,3,i%2?'#ff997d':'#f3d3a0');
  r(11*TILE+1,10*TILE+7,14,2,'#ff969f');
  for(let side of [0,1]){
    const px=side?SIZE-9:8, sign=side?1:-1, py=center(TUNNEL);
    for(let i=0;i<3;i++){r(px+sign*i,py-3+i,2,2,'#4a878c');r(px+sign*i,py+3-i,2,2,'#4a878c');}
  }
}
function modernWalls(c,lit,layout,destination=layout.name) {
  // Paint only the cached background. Every decorative wall pixel stays
  // inside its original tile, so the visible lanes still match collision.
  const r=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const wall=(x,y)=>layout.rows[y]?.[x]==='#';
  const hash=(x,y)=>((Math.imul(x+17,73856093)^Math.imul(y+31,19349663))>>>0);
  const {sand,sandLight,sandDark,sandSpeck,stone,top,mid,mortar,shadow,trim,tileBlue,tileShade,water,wave,foam}=destinationColors(destination,lit);
  r(0,0,SIZE,ROWS*TILE,sand[0]);
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
    const px=x*TILE,py=y*TILE,h=hash(x,y);
    if(!wall(x,y)){
      // Low-contrast sand marks avoid the central collectible area.
      r(px,py,TILE,TILE,sand[h%4]);
      r(px+2+(h%3),py+2,3,1,sandLight);
      r(px+10,py+12+(h%2),3,1,sandDark);
      if(h%3===0)r(px+2,py+12,1,1,sandSpeck);
      continue;
    }
    const n=wall(x,y-1),s=wall(x,y+1),w=wall(x-1,y),e=wall(x+1,y);
    r(px,py,TILE,TILE,stone);
    // Offset sandstone courses, with chipped highlights and dark joints.
    for(let j=0;j<2;j++){
      const yy=py+j*8;
      r(px,yy+7,TILE,1,mortar);
      const seam=px+((x+y+j)%2?5:11);
      r(seam,yy,1,7,mortar);
      r(seam+1,yy+1,1,5,top);
      r(px+1,yy+1,3,1,top);
      r(px+8+(h%3),yy+5,2,1,mid);
    }
    // Raised cap along the outer contour, and an inset resort mosaic.
    if(!n){r(px,py,TILE,1,shadow);r(px,py+1,TILE,2,top);r(px,py+3,TILE,1,mid);}
    if(!s){
      r(px,py+9,TILE,1,mortar);
      r(px,py+10,TILE,4,tileBlue);
      r(px,py+10,TILE,1,tileShade);
      for(let i=0;i<4;i++){
        const xx=px+i*4;
        r(xx,py+12,2,1,trim);r(xx+2,py+11,1,1,trim);r(xx+3,py+12,1,1,trim);
      }
      r(px,py+14,TILE,1,mid);r(px,py+15,TILE,1,shadow);
    }
    if(!w){r(px,py,1,TILE,shadow);r(px+1,py+1,1,13,top);}
    if(!e){r(px+14,py+1,1,13,mid);r(px+15,py,1,TILE,shadow);}
    // Small recessed tropical planters, drawn well inside selected walls.
    // Keep corner and tunnel outlines readable even on the smallest screen.
    if(h%7===0&&x>0&&x<COLS-1&&y>0&&y<ROWS-1){
      r(px+3,py+4,10,6,'#29493c');
      r(px+4,py+5,3,3,'#3b8052');r(px+8,py+4,3,4,'#50925a');
      r(px+5,py+4,1,2,'#91bb6a');r(px+10,py+6,2,2,'#6aab63');
      r(px+7,py+5,3,3,'#b94464');r(px+6,py+6,5,1,'#f17986');
      r(px+8,py+5,1,3,'#f4a096');r(px+8,py+6,1,1,'#ffda85');
      r(px+3,py+10,10,1,top);
    }
    // A narrow turquoise shoreline is contained in the outside wall cells.
    if(y===0||y===ROWS-1){
      const yy=y===0?py:py+13;
      r(px,yy,TILE,3,water);r(px+(h%4),yy+1,5,1,wave);
      r(px+9,yy+2,4,1,foam);
    }
    if(x===0||x===COLS-1){
      const xx=x===0?px:px+13;
      r(xx,py,3,TILE,water);r(xx+1,py+(h%4),1,5,wave);
      r(xx+2,py+9,1,4,foam);
    }
  }
  // The existing five-tile boss office becomes a little thatched resort hut.
  // Its footprint and gate are identical; actors still render on top.
  const bx=9*TILE,by=11*TILE;
  r(bx,by,5*TILE,TILE,'#513b38');
  r(bx+1,by+1,5*TILE-2,5,'#a87542');
  for(let i=0;i<5*TILE;i+=4){
    r(bx+i,by,3,2,'#e7bb72');r(bx+i,by+2,2,3,'#c18b4c');
    r(bx+i+2,by+4,2,1,'#f0cf87');
  }
  r(bx,by+5,5*TILE,1,'#70452f');
  r(bx+2,by+6,3,10,'#986441');r(bx+5*TILE-5,by+6,3,10,'#986441');
  r(11*TILE+1,10*TILE+7,14,2,'#ff969f');
  // Mark both original wrap entrances without narrowing the traversable lane.
  for(const side of [0,1]){
    const px=side?SIZE-9:8,sign=side?1:-1,py=center(TUNNEL);
    for(let i=0;i<3;i++){
      r(px+sign*i,py-3+i,2,2,'#79c5bd');
      r(px+sign*i,py+3-i,2,2,'#79c5bd');
    }
  }
}
// Visual-only drink aura and a short, real-position sparkle trail. Use simulation
// ticks instead of wall time so pause/save and power expiry remain exact.
export function createDrinkEffects(){
  let samples=[],lastLevel=null,lastAge=-1,lastSample=-1;
  return (c,game,phase)=>{
    const active=game.power>0&&!['title','over','death'].includes(phase);
    if(!active||lastLevel!==game.level||game.age<lastAge){
      samples=[];lastSample=-1;lastLevel=game.level;
    }
    lastAge=game.age;
    if(!active)return;
    const p=game.player,px=center(p.x),py=center(p.y),tick=game.age;
    const prev=samples.at(-1);
    if((!prev||tick-lastSample>=3)&&(!prev||Math.hypot(px-prev.x,py-prev.y)>1)){
      samples.push({x:px,y:py,tick});lastSample=tick;
    }
    samples=samples.filter(s=>tick-s.tick<=24).slice(-8);
    const wrapped=(x,paint)=>{
      paint(x);
      if(x<20)paint(x+SIZE);
      else if(x>SIZE-20)paint(x-SIZE);
    };
    c.save();
    for(const s of samples){
      const age=tick-s.tick;if(age<3)continue;
      const fade=1-age/27;
      const wobble=((s.tick*17)%5)-2;
      wrapped(s.x+ wobble,x=>{
        const y=Math.round(s.y+3+((s.tick*7)%5)-2),xx=Math.round(x);
        c.globalAlpha=fade*.84;
        c.fillStyle=s.tick%2?'#fff3b5':'#8bfff1';
        c.fillRect(xx-2,y,5,1);c.fillRect(xx,y-2,1,5);
        c.fillStyle='#ffffff';c.fillRect(xx,y,1,1);
      });
    }
    c.globalAlpha=1;
    wrapped(px,x=>{
      const radius=19+(Math.floor(tick/6)%2);
      const halo=c.createRadialGradient(x,py-1,3,x,py-1,radius);
      halo.addColorStop(0,'rgba(255,231,148,.55)');
      halo.addColorStop(.55,'rgba(255,202,87,.32)');
      halo.addColorStop(1,'rgba(255,202,87,0)');
      c.fillStyle=halo;c.fillRect(x-radius,py-1-radius,radius*2,radius*2);
      // Four small shimmer pixels orbit outside the sprite, never obscuring it.
      for(let i=0;i<4;i++){
        const a=tick*.09+i*Math.PI/2,xx=Math.round(x+Math.cos(a)*15),yy=Math.round(py-1+Math.sin(a)*14);
        c.fillStyle=i%2?'#fff1ab':'#affff2';
        c.fillRect(xx-1,yy,3,1);c.fillRect(xx,yy-1,1,3);
      }
    });
    c.restore();
  };
}
function perkIcon(c,kind,x,y,tick){
  const colors={teleport:'#c8a2ff',fireball:'#ffad60',freeze:'#97efff',cocoBomb:'#ffca87'};
  c.save();c.fillStyle='#20243d';c.fillRect(x-7,y-7,14,14);
  c.strokeStyle=colors[kind];c.lineWidth=1;c.strokeRect(x-7.5,y-7.5,15,15);
  c.fillStyle=colors[kind];
  if(kind==='teleport'){
    c.fillRect(x-1,y-5,3,4);c.fillRect(x-3,y-1,6,2);c.fillRect(x-2,y+1,3,4);
  }else if(kind==='fireball'){
    c.fillRect(x-4,y-2,8,5);c.fillRect(x-2,y-5,4,8);c.fillStyle='#fff0a0';c.fillRect(x-1,y-1,3,3);
  }else{
    if(kind==='cocoBomb'){
      c.fillStyle='#bc794b';c.fillRect(x-4,y-2,8,7);c.fillRect(x-3,y-3,6,9);
      c.fillStyle='#ffe099';c.fillRect(x+1,y-5,2,3);c.fillRect(x+3,y-6,2,2);
    }else for(const [dx,dy] of [[0,1],[1,0],[1,1],[1,-1]])for(let k=-4;k<=4;k++)c.fillRect(x+dx*k,y+dy*k,1,1);
    c.fillStyle='#fff';c.fillRect(x-1,y-1,3,3);
  }
  c.restore();
}
function drawBombWave(c,canvas,wave){
  const x=center(wave.x),y=center(wave.y);
  const progress=1-wave.ticks/BOMB_WAVE_TICKS;
  const radius=12+progress*Math.hypot(SIZE,SIZE);
  const strength=(1-progress)**2;
  c.save();
  if(!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    // Magnify only the moving band so walls and actors visibly ripple.
    c.save();
    c.beginPath();
    c.arc(x,y,radius+14,0,2*Math.PI);
    c.moveTo(x+Math.max(0,radius-14),y);
    c.arc(x,y,Math.max(0,radius-14),0,2*Math.PI);
    c.clip('evenodd');
    const scale=1+.085*strength;
    c.drawImage(canvas,x*(1-scale),y*(1-scale),SIZE*scale,SIZE*scale);
    c.restore();
  }
  for(let ring=0;ring<3;ring++){
    const ringRadius=radius-ring*18;
    if(ringRadius<=0)continue;
    c.globalAlpha=strength*(.72-ring*.17);
    c.strokeStyle=ring===0?'#ffe0a1':'#ff9661';
    c.lineWidth=5-ring;
    c.beginPath();c.arc(x,y,ringRadius,0,2*Math.PI);c.stroke();
  }
  c.restore();
}
export function createRenderer(canvas) {
  const c=canvas.getContext('2d',{alpha:false});c.imageSmoothingEnabled=false;
  const drinkEffects=createDrinkEffects();
  const beach=layer(postcard);let current=null,currentDestination=null,currentStyle=null,board,lit;
  return (game,style,time)=>{
    if(game.phase==='title'||game.phase==='over'){drinkEffects(c,game,game.phase);c.drawImage(beach,0,0);return;}
    if(current!==game.layout||currentDestination!==game.destination||currentStyle!==game.artStyle){current=game.layout;currentDestination=game.destination;currentStyle=game.artStyle;const paint=currentStyle==='classic'?classicWalls:modernWalls;board=layer(c=>paint(c,false,current,currentDestination));lit=layer(c=>paint(c,true,current,currentDestination));}
    const phase=game.phase==='paused'?game.beforePause:game.phase;
    c.drawImage(phase==='clear' && Math.floor(game.timer/9)%2?lit:board,0,0);
    for(const [key,item] of game.items) {
      const x=center(key%COLS),y=center(Math.floor(key/COLS));
      if(item==='.') coconut(c,x,y);
      else {
        c.fillStyle=Math.floor(time/250)%2?'#5e394d':'#463249';c.fillRect(x-7,y-7,14,14);
        drink(c,x,y-1);
      }
    }
    if(game.fruit){
      const f=game.fruit,x=center(f.x),y=center(f.y);
      c.fillStyle='#423043';c.fillRect(x-8,y-8,16,16);
      c.strokeStyle=f.ticks<=180&&Math.floor(f.ticks/10)%2===0?'#ff896e':'#ffe6a3';c.lineWidth=1;c.strokeRect(x-7.5,y-7.5,15,15);
      fruit(c,x,y,f.kind);
    }
    if(game.perkPickup){const p=game.perkPickup;c.save();c.globalAlpha=Math.min(1,p.ticks/(3*60));perkIcon(c,p.kind,center(p.x),center(p.y),game.age);c.restore();}
    if(game.shot){
      const p=game.shot,x=center(p.x),y=center(p.y),v={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[p.dir];
      c.fillStyle='#ef7648';c.fillRect(x-4-v[0]*4,y-4-v[1]*4,8,8);
      c.fillStyle='#ffb448';c.fillRect(x-4,y-4,8,8);c.fillStyle='#fff2aa';c.fillRect(x-2,y-2,4,4);
    }
    if(game.teleportTicks>0){
      const x=center(game.player.x),y=center(game.player.y);
      c.save();c.globalAlpha=game.teleportTicks/18;c.strokeStyle='#d4b2ff';c.lineWidth=2;
      for(let i=0;i<3;i++){c.beginPath();c.arc(x,y,13+i*4,game.age*.2+i,game.age*.2+i+Math.PI*1.4);c.stroke();}c.restore();
    }
    function drawActor(a,options) {
      const px=center(a.x),py=center(a.y),frame=Math.floor(a.distance*2.6);
      const appearance={...options,dir:a.dir,frame};
      const half=CHARACTER_SIZE.width/2;
      person(c,px,py,appearance);
      if(px<half || px>SIZE-half) person(c,px+(px<half?SIZE:-SIZE),py,appearance);
    }
    drinkEffects(c,game,phase);
    const flash=game.powerExpiring && Math.floor((POWER_WARNING_TICKS-game.power)/12)%2===0;
    for(const b of game.bosses){
      if(game.freezeTicks>0&&b.state==='active'){
        const x=center(b.x),y=center(b.y);c.save();c.fillStyle='rgba(106,219,255,.25)';c.fillRect(x-12,y-13,24,26);c.strokeStyle='#a5efff';c.lineWidth=1;c.strokeRect(x-12.5,y-13.5,25,27);c.restore();
      }
      drawActor(b,{id:b.id,scared:b.scared,flash,returning:b.state==='returning'});
    }
    if(phase!=='death')drawActor(game.player,{style});
    else {
      const p=game.player, age=72-game.timer;
      if(age<28){if(Math.floor(age/5)%2===0)drawActor(p,{style});}
      else for(let i=0;i<8;i++){
        const a=i*Math.PI/4,d=(age-28)*.44;
        c.fillStyle=i%2?'#ffd793':'#ff807b';
        c.fillRect(Math.round(center(p.x)+Math.cos(a)*d),Math.round(center(p.y)+Math.sin(a)*d),3,3);
      }
    }
    if(game.bombWave)drawBombWave(c,canvas,game.bombWave);
    if(game.popup) {
      c.font='10px Cabinet, monospace';c.textAlign='center';c.fillStyle='#fff1b2';
      c.fillText(game.popup.points,center(game.popup.x),center(game.popup.y)-6-(42-game.popup.ticks)/7);
    }
  };
}

