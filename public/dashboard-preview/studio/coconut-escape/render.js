import {POWER_WARNING_TICKS} from './engine.js';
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
function walls(c,lit,layout) {
  // Paint only the cached background. Every decorative wall pixel stays
  // inside its original tile, so the visible lanes still match collision.
  const r=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const wall=(x,y)=>layout.rows[y]?.[x]==='#';
  const hash=(x,y)=>((Math.imul(x+17,73856093)^Math.imul(y+31,19349663))>>>0);
  const sand=['#805b45','#805b45','#825d46','#845e47'];
  const stone=lit?'#f0c992':'#c99b6e';
  const top=lit?'#ffeac2':'#f0cda0';
  const mid=lit?'#d8a77a':'#b47d55';
  const mortar=lit?'#a77156':'#8b563f';
  const shadow=lit?'#92574e':'#633e35';
  const trim=lit?'#ffbda2':layout.palette.edge;
  const tileBlue=lit?'#966580':layout.palette.wall;
  const tileShade=lit?'#c38b85':layout.palette.shade;
  r(0,0,SIZE,ROWS*TILE,sand[0]);
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
    const px=x*TILE,py=y*TILE,h=hash(x,y);
    if(!wall(x,y)){
      // Low-contrast sand marks avoid the central collectible area.
      r(px,py,TILE,TILE,sand[h%4]);
      r(px+2+(h%3),py+2,3,1,'#89634a');
      r(px+10,py+12+(h%2),3,1,'#79543f');
      if(h%3===0)r(px+2,py+12,1,1,'#91694e');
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
      r(px,yy,TILE,3,'#226a82');r(px+(h%4),yy+1,5,1,'#54b7b9');
      r(px+9,yy+2,4,1,'#9ddbd2');
    }
    if(x===0||x===COLS-1){
      const xx=x===0?px:px+13;
      r(xx,py,3,TILE,'#226a82');r(xx+1,py+(h%4),1,5,'#54b7b9');
      r(xx+2,py+9,1,4,'#9ddbd2');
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
export function createRenderer(canvas) {
  const c=canvas.getContext('2d',{alpha:false});c.imageSmoothingEnabled=false;
  const beach=layer(postcard);let current=null,board,lit;
  return (game,style,time)=>{
    if(game.phase==='title'||game.phase==='over'){c.drawImage(beach,0,0);return;}
    if(current!==game.layout){current=game.layout;board=layer(c=>walls(c,false,current));lit=layer(c=>walls(c,true,current));}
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
    function drawActor(a,options) {
      const px=center(a.x),py=center(a.y),frame=Math.floor(a.distance*2.6);
      const appearance={...options,dir:a.dir,frame};
      const half=CHARACTER_SIZE.width/2;
      person(c,px,py,appearance);
      if(px<half || px>SIZE-half) person(c,px+(px<half?SIZE:-SIZE),py,appearance);
    }
    const flash=game.powerExpiring && Math.floor((POWER_WARNING_TICKS-game.power)/12)%2===0;
    for(const b of game.bosses) drawActor(b,{id:b.id,scared:b.scared,flash,returning:b.state==='returning'});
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
    if(game.popup) {
      c.font='10px Cabinet, monospace';c.textAlign='center';c.fillStyle='#fff1b2';
      c.fillText(game.popup.points,center(game.popup.x),center(game.popup.y)-6-(42-game.popup.ticks)/7);
    }
  };
}
