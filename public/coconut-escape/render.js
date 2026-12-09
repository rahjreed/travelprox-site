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
