(()=>{'use strict';
const $=id=>document.getElementById(id),canvas=$('escapeCanvas'),ctx=canvas.getContext('2d'),size=15,tile=32;
const layout=[
'###############',
'#o....#....#.o#',
'#.##..#..##...#',
'#.............#',
'#.###.###.###.#',
'#.....#.#.....#',
'###.#.....#.###',
'#...#.   .#...#',
'###.#.....#.###',
'#.....#.#.....#',
'#.###.###.###.#',
'#.............#',
'#...##..#..##.#',
'#o.#....#....o#',
'###############'
];
const dirs={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]},opposite={up:'down',down:'up',left:'right',right:'left'},keyMap={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',s:'down',a:'left',d:'right'};
let character='man',score=0,best=0,level=1,lives=3,grid=[],player,bosses=[],remaining=0,power=0,grace=0,mode='idle',sound=false,audio=null,accum=0,last=0,combo=0;
try{best=Math.max(0,Number(localStorage.getItem('tpx-coconut-best-v1'))||0)}catch{}
const bossHomes=[{x:6,y:7},{x:7,y:7},{x:8,y:7}];
function open(x,y){return y>=0&&y<size&&x>=0&&x<size&&layout[y][x]!=='#'}
function resetActors(){player={x:7,y:11,dir:null,want:null};bosses=bossHomes.map((p,i)=>({...p,home:{...p},dir:null,delay:i*4,color:['#fa7272','#a78bfa','#f8a76b'][i],name:['Manager','Director','Executive'][i]}));power=0;grace=8;combo=0}
function setup(){grid=layout.map(row=>row.split(''));remaining=grid.flat().filter(c=>c==='.'||c==='o').length;resetActors();accum=0;update();draw()}
function update(){if(score>best){best=score;try{localStorage.setItem('tpx-coconut-best-v1',String(best))}catch{}}$('escapeScore').textContent=score;$('escapeBest').textContent=best;$('escapeLevel').textContent=level;$('escapeLives').textContent=lives;$('escapePower').value=Math.max(0,power*interval()/1000);$('escapeStatus').textContent=power>0?'🍹 Island power! Chase the bosses.':grace>0&&mode==='running'?'Ready — bosses cannot catch you yet.':'Coconuts remaining: '+remaining;$('escapePause').disabled=!['running','paused'].includes(mode);$('escapePause').textContent=mode==='paused'?'Resume':'Pause'}
function interval(){return Math.max(90,185-(level-1)*12)}
function beep(freq,duration=.06){if(!sound)return;try{audio ||= new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')void audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.value=freq;g.gain.setValueAtTime(.045,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration)}catch{}}
function overlay(title,message,button){$('escapeTitle').textContent=title;$('escapeMessage').textContent=message;$('escapeStart').textContent=button;$('escapeOverlay').hidden=false}
function start(){if(mode==='paused'){mode='running';$('escapeOverlay').hidden=true;accum=0;update();return}if(mode==='level'){level++;setup()}else if(mode==='lost'){resetActors();accum=0}else{score=0;level=1;lives=3;setup()}mode='running';$('escapeOverlay').hidden=true;accum=0;update()}
function pause(){if(mode==='running'){mode='paused';overlay('Island break','Your game is paused.','Resume');update()}else if(mode==='paused')start()}
function moveDir(dir){if(mode!=='running')return;player.want=dir}
function canMove(actor,dir){if(!dir)return false;const [dx,dy]=dirs[dir];return open(actor.x+dx,actor.y+dy)}
function advance(actor,dir){const [dx,dy]=dirs[dir];actor.x+=dx;actor.y+=dy;actor.dir=dir}
function distance(ax,ay,bx,by){const seen=new Set([ax+','+ay]),queue=[[ax,ay,0]];for(let i=0;i<queue.length;i++){const [x,y,d]=queue[i];if(x===bx&&y===by)return d;for(const [dx,dy] of Object.values(dirs)){const xx=x+dx,yy=y+dy,k=xx+','+yy;if(open(xx,yy)&&!seen.has(k)){seen.add(k);queue.push([xx,yy,d+1])}}}return 999}
function bossMove(b,i){if(b.delay>0){b.delay--;return}let choices=Object.keys(dirs).filter(d=>canMove(b,d));if(choices.length>1)choices=choices.filter(d=>d!==opposite[b.dir]);if(!choices.length)return;const chase=(i===0||Math.random()<.65);let dir;if(!chase&&!power)dir=choices[Math.floor(Math.random()*choices.length)];else{let target={x:player.x,y:player.y};if(i===1&&player.dir&&!power){const [dx,dy]=dirs[player.dir];if(open(target.x+dx*2,target.y+dy*2))target={x:target.x+dx*2,y:target.y+dy*2}}choices.sort((a,c)=>{const [ax,ay]=dirs[a],[cx,cy]=dirs[c];const d1=distance(b.x+ax,b.y+ay,target.x,target.y),d2=distance(b.x+cx,b.y+cy,target.x,target.y);return power?d2-d1:d1-d2});dir=choices[0]}advance(b,dir)}
function collide(b){if(grace>0)return false;if(power>0){score+=200*(++combo);Object.assign(b,b.home,{dir:null,delay:10});beep(680,.15);return false}lives--;mode=lives>0?'lost':'over';overlay(lives>0?'Caught by a boss!':'Vacation over!',lives>0?lives+' lives left. You keep your coconuts and score.':'Final score: '+score,lives>0?'Try again':'Play again');beep(120,.22);update();return true}
function tick(){if(mode!=='running')return;const prev={x:player.x,y:player.y};if(canMove(player,player.want))player.dir=player.want;if(canMove(player,player.dir))advance(player,player.dir);
const item=grid[player.y][player.x];if(item==='.'||item==='o'){grid[player.y][player.x]=' ';remaining--;score+=item==='o'?50:10;if(item==='o'){power=Math.ceil(8000/interval());combo=0;beep(520,.12)}else beep(290)}
if(grace>0)grace--;for(const b of bosses)if(b.x===player.x&&b.y===player.y&&collide(b))return;
bosses.forEach((b,i)=>{if(mode==='running'&&(level>2||i===0||Math.random()<.8))bossMove(b,i)});for(const b of bosses)if(b.x===player.x&&b.y===player.y&&collide(b))return;
if(power>0)power--;if(!remaining){score+=500;mode='level';overlay('Island escaped!','Level '+level+' cleared. The next island gets faster.','Next level');beep(880,.2)}update()}
function circle(x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()}
function draw(){ctx.fillStyle='#102c31';ctx.fillRect(0,0,480,480);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const px=x*tile,py=y*tile,c=layout[y][x];if(c==='#'){ctx.fillStyle='#29564a';ctx.fillRect(px,py,tile,tile);ctx.fillStyle='#38735b';ctx.fillRect(px+3,py+3,tile-6,tile-6);ctx.strokeStyle='#4b926b';ctx.lineWidth=1;ctx.strokeRect(px+4,py+4,tile-8,tile-8)}else{ctx.fillStyle=(x+y)%2?'#18383a':'#163438';ctx.fillRect(px,py,tile,tile);const item=grid[y]?.[x];if(item==='.'){circle(px+16,py+16,5,'#a96b3b');circle(px+15,py+15,3,'#dfae68');circle(px+17,py+14,1,'#533524')}if(item==='o'){circle(px+16,py+16,12,'#fed45c33');ctx.font='23px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🍹',px+16,py+17)}}}
for(const b of bosses){const x=b.x*tile+16,y=b.y*tile+16;ctx.globalAlpha=b.delay>0?.6:1;circle(x,y,13,power?'#46c9d4':b.color);ctx.fillStyle='#213044';ctx.fillRect(x-10,y-1,20,11);ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(x-4,y-2);ctx.lineTo(x+4,y-2);ctx.lineTo(x,y+7);ctx.fill();circle(x,y-5,7,'#e9b58a');ctx.fillStyle='#152636';ctx.fillRect(x-7,y-10,14,4);ctx.fillRect(x-5,y-6,4,3);ctx.fillRect(x+1,y-6,4,3);ctx.globalAlpha=1}
const x=player.x*tile+16,y=player.y*tile+16;if(power>0){circle(x,y,15,'#fbbf24');circle(x,y,12,'#1b4146')}else if(grace>0)circle(x,y,14,'#8ee2bf');ctx.font='26px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(character==='man'?'👨🏽‍🌾':'👩🏽‍🌾',x,y+1)}
function loop(now){if(!last)last=now;const delta=Math.min(250,now-last);last=now;if(mode==='running'){accum+=delta;while(accum>=interval()&&mode==='running'){accum-=interval();tick()}draw()}requestAnimationFrame(loop)}
document.querySelectorAll('[data-character]').forEach(b=>b.onclick=()=>{character=b.dataset.character;document.querySelectorAll('[data-character]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));draw()});$('escapeStart').onclick=start;$('escapePause').onclick=pause;$('escapeRestart').onclick=()=>{score=0;level=1;lives=3;mode='idle';setup();overlay('Ready to escape?','Your island adventure awaits.','Start game')};$('escapeSound').onclick=()=>{sound=!sound;$('escapeSound').textContent=sound?'Sound on':'Sound off';$('escapeSound').setAttribute('aria-pressed',String(sound));beep(440)};document.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>moveDir(b.dataset.dir));document.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;const dir=keyMap[e.key]||keyMap[e.key.toLowerCase()];if(dir&&mode==='running'){e.preventDefault();moveDir(dir)}else if(e.code==='Space'&&['running','paused'].includes(mode)&&!['BUTTON','INPUT','A'].includes(document.activeElement?.tagName)){e.preventDefault();pause()}});let touch=null;canvas.addEventListener('pointerdown',e=>{touch={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointerup',e=>{if(!touch)return;const dx=e.clientX-touch.x,dy=e.clientY-touch.y;touch=null;if(Math.max(Math.abs(dx),Math.abs(dy))<12)return;moveDir(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up')});canvas.addEventListener('pointercancel',()=>touch=null);document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='running')pause()});setup();requestAnimationFrame(loop);
})();