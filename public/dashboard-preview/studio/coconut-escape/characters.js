// Integer-grid sprites based on the Coconut Escape character concepts.
// Coordinates are relative to the actor center, with the head above the lane.
export const CHARACTER_SIZE = { width: 26, height: 26 };
const OUTLINE = '#120e20';
const WHITE = '#fff3e4';
const GOLD = '#ffda4f';

// Skin, skin shadow, outfit, outfit shadow, and detail colors.
const CAST = {
  man: ['#b66a3e', '#783b2d', '#f54344', '#9b2334', '#20ba83'],
  woman: ['#eda25f', '#ad5339', '#ffd647', '#e47a24', '#2999ff'],
  manager: ['#ffc088', '#bc6e55', '#6257b1', '#392963', '#ff3c42'],
  supervisor: ['#f6ae79', '#bd6950', '#a83ac8', '#552864', '#ffcf58'],
  executive: ['#ffbe87', '#c37e53', '#e73644', '#9f1c38', '#ffdd57'],
  director: ['#f1b98c', '#aa6d69', '#333c81', '#22264f', '#e73849'],
};
const BOSSES = ['manager', 'supervisor', 'executive', 'director'];

// Fill at pixel centers so diagonal edges stay crisp and the atlas has no
// antialiased fringe. Only used when creating a new animation cel.
function painter(c, bodyGrid=false) {
  const mapX=x=>bodyGrid?Math.round(x*.78):x;
  const mapY=y=>bodyGrid?4+Math.round(y*.58):y;
  function rect(color, x, y, width, height) {
    c.fillStyle = color;
    c.fillRect(mapX(x),mapY(y),mapX(x+width)-mapX(x),mapY(y+height)-mapY(y));
  }
  function poly(color, ...points) {
    const rows = points.filter((_, i) => i % 2);
    c.fillStyle = color;
    for (let y = Math.min(...rows); y < Math.max(...rows); y++) {
      const edges = [];
      for (let i = 0; i < points.length; i += 2) {
        const next = (i + 2) % points.length;
        const y1 = points[i + 1], y2 = points[next + 1];
        if ((y1 > y + .5) === (y2 > y + .5)) continue;
        const x1 = points[i], x2 = points[next];
        edges.push(x1 + (x2 - x1) * (y + .5 - y1) / (y2 - y1));
      }
      edges.sort((a, b) => a - b);
      for (let i = 0; i < edges.length; i += 2) {
        const x = Math.ceil(edges[i] - .5);
        rect(color,x,y,Math.ceil(edges[i + 1] - .5)-x,1);
      }
    }
  }
  return { rect, poly };
}

function hairBehind({rect: r, poly: p}, name) {
  if (name === 'woman' || name === 'supervisor' || name === 'executive') {
    const blonde=name==='executive';
    p(OUTLINE, -9,-9, -6,-8, -5,0, -6,6, -10,7, -13,5, -12,3, -12,-2);
    p(blonde?'#cf841f':'#542a24', -9,-8, -6,-7, -6,1, -7,5, -10,6, -12,5, -11,1);
    p(blonde?'#ffce52':'#965137', -10,-3, -8,-3, -9,2, -11,4, -12,4);
  }
  if (name === 'man') {
    p(OUTLINE, -9,0, -5,1, -5,7, -10,8, -12,6, -12,2);
    r('#cf8125',-11,2,5,5);
    r(GOLD,-11,1,5,3);
    r('#7b471e',-10,2,3,1);
  }
}

function body({rect: r, poly: p}, name, colors, stride, scared) {
  const [skin, shadow, outfit, dark, detail] = colors;
  const traveler = name === 'man' || name === 'woman';

  // The two feet cross under the torso, then extend on opposite sides.
  for (const side of [-1, 1]) {
    const foot = (side < 0 ? -3 : 2) + side * stride;
    const y = side * stride === -2 ? 7 : 9;
    const leg = side < 0 ? -3 : 2;
    p(OUTLINE, leg-2,4, leg+2,4, foot+3,y, foot+4,y+2, foot-3,y+2, foot-3,y);
    const trousers=traveler?skin:outfit;
    p(trousers,leg-1,5,leg+1,5,foot+2,y,foot-2,y);
    if(name==='manager')r('#857698',foot-2,y,5,1);
    else r(traveler?WHITE:'#27233f',foot-2,y,5,2);
  }

  p(OUTLINE, -6,0, 5,0, 7,4, 5,7, -5,7, -7,4);
  p(dark, -5,1, 4,1, 6,4, 4,6, -4,6, -6,4);
  p(outfit, -4,0, 4,0, 5,3, 3,5, -5,5, -5,2);
  if (traveler) {
    r(detail,-4,5,8,2);
    r(WHITE,0,1,2,4);
    if (name === 'man') {
      r(WHITE,-4,2,2,1); r(WHITE,-3,1,1,3);
      r(WHITE,3,3,2,1); r(WHITE,4,2,1,3);
    } else {
      r('#fff097',-3,2,3,1); r('#e58227',1,3,4,1);
      r(GOLD,1,4,2,2);
    }
  } else {
    p(WHITE,-3,0, 4,0, 1,4);
    if(name==='manager'||name==='director')p(detail,0,1,2,1,3,4,1,5,-1,4);
    if (name === 'manager') {
      r('#8e7bde',-4,3,1,3); r(GOLD,4,3,2,1);
    }
    if(name==='executive')r(GOLD,-1,5,3,1);
    if(name==='director')r(GOLD,4,3,2,2);
    if (name === 'supervisor') {
      p(OUTLINE,6,0, 11,1, 9,6, 4,5);
      p('#494166',6,1,10,2,8,5,5,5);
      r(GOLD,7,1,2,2);
    }
  }

  const reach = scared ? 1 : stride;
  for (const side of [-1, 1]) {
    const swing=Math.sign(reach);
    const x=name==='manager'?(side<0?-9-reach:6+reach):(side<0?-8-swing:4+swing);
    const y = scared ? 0 : side * reach === 2 ? 2 : 3;
    r(OUTLINE,x,y,4,4); r(shadow,x+1,y+1,3,2); r(skin,x+1,y+1,2,2);
  }
}

function hair({rect: r, poly: p}, name) {
  switch (name) {
    case 'man':
      p(OUTLINE,-9,-8, -9,-10, -7,-10, -7,-12, -3,-12, -3,-13, 2,-13, 2,-12, 6,-12, 6,-10, 9,-10, 9,-6, 6,-6, 5,-8, 0,-8, -3,-4, -6,-3, -8,-5);
      p('#44252e',-8,-8, -7,-10, -4,-11, 2,-12, 6,-11, 8,-8, 4,-8, 1,-9, -3,-7, -5,-4, -7,-5);
      r('#976556',-6,-10,2,1); r('#86534a',-8,-8,2,1); r('#86534a',-4,-8,2,1);
      break;
    case 'woman':
      p(OUTLINE,-10,-6, -10,-9, -7,-12, -1,-13, 5,-12, 9,-9, 10,-5, 8,-4, 7,-7, 3,-8, 0,-7, -2,-5, -5,-3);
      p('#602834',-9,-7, -9,-9, -6,-11, -1,-12, 5,-11, 8,-9, 9,-6, 7,-7, 3,-9, 0,-8, -5,-4);
      p('#a65b3c',-8,-9, -5,-11, 0,-12, 3,-11, -3,-10, -6,-8);
      r('#ff4496',-7,-10,3,6); r('#ff4496',-9,-8,7,2); r(GOLD,-6,-8,1,2);
      r('#42db92',-9,-6,2,2); r(WHITE,-10,-4,2,1); r('#fa4b5d',-9,-3,1,1);
      break;
    case 'manager':
      p(OUTLINE,-9,-7, -7,-9, -4,-9, -4,-6, -6,-4, -8,-4);
      p('#4d3860',-8,-7, -6,-8, -4,-8, -5,-6, -7,-5);
      r('#b6a0d8',-7,-8,2,1);
      r('#ffe2a9',-1,-11,4,1);
      break;
    case 'supervisor':
      p(OUTLINE,-12,-7, -10,-8, -8,-11, -4,-13, 3,-13, 7,-11, 8,-8, 10,-7, 11,-3, 9,-2, 7,-7, 5,-8, 1,-9, -4,-4, -8,-4, -11,-5);
      p('#603023',-11,-7, -8,-8, -6,-11, -2,-12, 3,-12, 7,-10, 7,-8, 10,-6, 10,-3, 8,-6, 5,-9, 1,-10, -4,-5, -9,-5);
      p('#9f5836',-11,-7, -9,-7, -7,-9, -6,-11, -2,-12, 3,-12, 5,-11, 0,-11, -5,-7, -8,-6);
      r('#cf895c',-4,-12,6,1);
      break;
    case 'executive':
      p(OUTLINE,-10,-6, -9,-9, -5,-11, 0,-12, 5,-13, 8,-12, 10,-10, 9,-7, 5,-7, 2,-8, -3,-7, -6,-4, -9,-4);
      p('#d98520',-9,-6, -8,-9, -4,-10, 1,-11, 5,-12, 8,-11, 9,-10, 8,-8, 4,-8, 2,-9, -3,-8, -7,-5);
      p('#ffcb37',-9,-7, -7,-9, -2,-11, 5,-13, 8,-12, 9,-10, 7,-9, 6,-11, 4,-11, 5,-9, 2,-10, -4,-8, -7,-6);
      r('#fff1a0',3,-12,3,1);
      break;
    case 'director':
      p(OUTLINE,-12,-5, -9,-7, -7,-10, -3,-13, 3,-13, 6,-11, 8,-12, 11,-9, 12,-5, 10,-3, 8,-7, 5,-8, 4,-10, 1,-9, -3,-5, -6,-2, -10,-3);
      p('#8f8ad3',-11,-5, -8,-7, -6,-10, -2,-12, 3,-12, 6,-10, 8,-11, 10,-9, 11,-5, 9,-6, 7,-9, 5,-8, 3,-11, 1,-10, -3,-6, -7,-3, -9,-4);
      p('#c8c6ff',-11,-5, -8,-7, -6,-10, -2,-12, 3,-12, 4,-11, -1,-11, -5,-7, -8,-5);
      break;
  }
  if (name === 'man' || name === 'woman') {
    r(WHITE,-3,-11,6,4); r(WHITE,4,-10,5,4); r(WHITE,2,-10,3,1);
    const lens = name === 'man' ? '#267fff' : '#372e64';
    r(lens,-2,-10,4,2); r(lens,5,-9,3,2);
    r('#a6d9ff',-2,-10,1,1); r('#a6d9ff',5,-9,1,1);
  }
}

function face(brush, name, colors, scared, dir) {
  const {rect: r, poly: p} = brush;
  const [skin, shadow] = colors;
  const manager = name === 'manager';
  const traveler = name === 'man' || name === 'woman';
  p(OUTLINE,-8,-8, -4,-12, 4,-12, 9,-9, 10,-6, 10,0, 8,3, 2,4, -4,3, -7,1, -10,0, -10,-4, -8,-5);
  p(skin,-7,-7, -3,-11, 4,-11, 8,-9, 9,-6, 9,0, 7,2, 2,3, -3,2, -7,0, -9,-1, -9,-3, -7,-4);
  p(shadow,-9,-3, -6,-3, -5,0, -2,1, 2,3, -3,2, -7,0, -9,-1);
  r(skin,-8,-2,2,2);
  hair(brush,name);

  if(name==='woman'||name==='supervisor'||name==='executive')r(GOLD,-7,0,2,2);

  const eyeShift = dir === 'down' ? -1 : 0;
  const pupilY = dir === 'up' ? -5 : -4;
  if (scared) {
    r(OUTLINE,-3,-6,5,5); r(OUTLINE,4,-6,5,5);
    r(WHITE,-2,-5,3,3); r(WHITE,5,-5,3,3);
    r('#251b46',-1,pupilY,1,2); r('#251b46',6,pupilY,1,2);
    p(OUTLINE,0,1, 2,-1, 5,-1, 7,1, 6,2, 1,2);
    r('#ff7fa5',2,1,3,1);
    r('#64edff',-11,-7,2,2); r('#b7f8ff',-12,-4,2,1);
  } else if (name === 'director') {
    p(OUTLINE,-6,-8, 1,-8, 3,-7, 9,-7, 9,-3, 5,-2, 3,-4, 2,-5, 0,-3, -3,-3);
    p('#28235b',-4,-7, 1,-7, 2,-6, 0,-4, -2,-4);
    r('#372d6e',5,-6,3,3); r('#cab9fa',-3,-7,1,2); r('#cab9fa',5,-6,1,2);
    p(OUTLINE,0,-1, 8,-1, 6,2, 2,2); r(WHITE,2,0,5,1);
  } else {
    if(name==='supervisor'){
      // Thin cat-eye rims surround the same open eyes used by Victoria.
      r('#ed78f7',-6,-7,8,1);r('#ed78f7',4,-7,6,1);
      r('#ce55e8',-5,-6,1,5);r('#ce55e8',1,-6,1,5);
      r('#ce55e8',4,-6,1,5);r('#ce55e8',9,-6,1,5);
      r('#ce55e8',-4,-1,5,1);r('#ce55e8',5,-1,4,1);
      r('#b041d0',2,-5,2,1);
    }
    r(WHITE,-3,-5,4,4); r(WHITE,5,-5,4,3);
    r('#24192a',-1+eyeShift,pupilY,2,3); r('#24192a',7+eyeShift,pupilY,1,2);
    if (manager) {
      p(OUTLINE,-4,-8, 2,-5, 1,-4, -4,-6);
      p(OUTLINE,4,-5, 9,-8, 9,-6, 5,-4);
      p(OUTLINE,-4,1, -2,-2, 3,-3, 7,-2, 9,1, 5,0, 2,-1);
      r('#ae513e',2,1,4,1);
    } else if (traveler) {
      r('#48242c',-3,-6,4,1); r('#48242c',5,-6,3,1);
      p('#59242e',0,-1, 7,-1, 6,1, 4,3, 2,2);
      r('#ff827b',3,1,2,1);
    } else {
      r('#452743',-3,-6,4,1); r('#452743',5,-6,4,1);
      r('#68405a',3,0,4,1);
      if(name==='supervisor')r('#b74872',4,1,2,1);
      if(name==='executive'){
        r('#302348',-3,-11,5,2);r('#302348',4,-11,5,2);r('#302348',2,-11,2,1);
        r('#eee0ff',-2,-11,2,1);r('#eee0ff',5,-11,2,1);
        r('#c53654',3,1,4,1);
      }
    }
  }
}

const frames = new Map();
function cel(name, dir, frame, scared, flash) {
  const key = [name,dir,frame,scared,flash].join('/');
  if (frames.has(key)) return frames.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = CHARACTER_SIZE.width;
  canvas.height = CHARACTER_SIZE.height;
  const c = canvas.getContext('2d');
  c.translate(canvas.width / 2, 14);
  const brush = painter(c);
  const [skin, shadow, outfit, dark, detail] = CAST[name];
  const colors = scared
    ? [skin, shadow, flash?'#ede3ff':'#5167d1', flash?'#7667ae':'#2b337f', '#a6edff']
    : [skin, shadow, outfit, dark, detail];
  const stride = [0,2,0,-2][frame];
  c.translate(0, stride ? 0 : -1);
  const bodyBrush=painter(c,true);
  hairBehind(name==='man'?bodyBrush:brush,name);
  // Frank keeps his original body and face silhouette.
  body(name==='manager'?brush:bodyBrush,name,colors,stride,scared);
  face(brush,name,colors,scared,dir);
  frames.set(key,canvas);
  return canvas;
}

// Small, original carved spirit masks inside individual boss-colored orbs.
// The 13px orb core is considerably smaller than the normal 26px actor art.
const SPIRIT_COLORS=[
  ['#c4baff','#7967e0','#2a205e'], // Frank: violet
  ['#ffa0ee','#ce4bbb','#511744'], // Nina: pink
  ['#ffb28e','#ef664e','#57242c'], // Victoria: coral
  ['#84f4ff','#339edd','#163a53'], // Grant: blue
];
function spiritCel(id,frame){
  const pulse=((frame%4)+4)%4,key='spirit/'+id+'/'+pulse;
  if(frames.has(key))return frames.get(key);
  const canvas=document.createElement('canvas');canvas.width=20;canvas.height=20;
  const c=canvas.getContext('2d');c.translate(10,10);
  const {rect:r,poly:p}=painter(c);
  const [light,ring,core]=SPIRIT_COLORS[id]??SPIRIT_COLORS[0];
  // Concentric stepped halos create a pixel-art glow without a costly filter.
  c.globalAlpha=[.14,.22,.28,.20][pulse];
  p(light,-4,-9,4,-9,9,-4,9,4,4,9,-4,9,-9,4,-9,-4);
  c.globalAlpha=[.32,.42,.47,.37][pulse];
  p(light,-4,-7,4,-7,7,-4,7,4,4,7,-4,7,-7,4,-7,-4);
  c.globalAlpha=1;
  p(ring,-3,-6,3,-6,6,-3,6,3,3,6,-3,6,-6,3,-6,-3);
  p(core,-3,-5,3,-5,5,-3,5,3,3,5,-3,5,-5,3,-5,-3);
  r(light,-1,-6,2,1);r(light,-6,-1,1,2);r(light,5,0,1,1);
  // Carved wood face: angular forehead, inset eyes, cheek grooves and frown.
  p(OUTLINE,-3,-5,3,-5,4,-3,4,3,2,5,-2,5,-4,3,-4,-3);
  p('#b96f37',-3,-4,3,-4,3,3,2,4,-2,4,-3,3);
  r('#f1ba70',-2,-4,4,1);r('#d89951',-3,-3,6,5);
  r(light,-1,-4,2,1);
  r(OUTLINE,-3,-2,2,2);r(OUTLINE,1,-2,2,2);
  r('#ffd693',-1,-1,2,2);r('#96512e',-1,1,2,1);
  // A downturned mouth (raised center and lower corners) reads at maze scale.
  r(OUTLINE,-2,2,4,1);r(OUTLINE,-3,3,1,1);r(OUTLINE,2,3,1,1);
  r('#f0b36b',-1,4,2,1);
  frames.set(key,canvas);return canvas;
}

export function person(c, x, y, {id=-1, style='man', dir='down', frame=0, scared=false, flash=false, returning=false, floatPhase=0}={}) {
  const cx = Math.round(x), cy = Math.round(y);
  if (returning) {
    const spirit=spiritCel(id,frame);
    // A cosmetic wobble perpendicular to the flight direction; the engine
    // position, route, and collision geometry are never moved.
    const wave=Math.sin(floatPhase),sway=wave*1.25,vertical=dir==='up'||dir==='down';
    c.save();c.imageSmoothingEnabled=false;
    c.translate(cx+(vertical?sway:0),cy+(vertical?0:sway));
    c.rotate(wave*.11);
    c.drawImage(spirit,-10,-10);
    c.restore();return;
  }
  const direction = dir === 'up' || dir === 'down' ? dir : 'side';
  const sprite = cel(BOSSES[id] ?? style,direction,frame%4,scared,scared && !!flash);
  c.save();
  c.translate(cx,cy);
  c.imageSmoothingEnabled = false;
  if (dir === 'left') c.scale(-1,1);
  c.drawImage(sprite,-sprite.width/2,-14);
  c.restore();
}

