// Each tile is a lane centre. The two open ends of the jetty share an edge.
export const MAZE = [
  '#######################',
  '#o....#.........#....o#',
  '#.###.#.###.###.#.###.#',
  '#.#.....#.....#.....#.#',
  '#.#.###.#.###.#.###.#.#',
  '#.....#.........#.....#',
  '###.#.###.###.###.#.###',
  '#...#.....###.....#...#',
  '#.#####.#######.#####.#',
  '#.....#.... ....#.....#',
  '#####.#.###=###.#.#####',
  '     ...#HHHHH#...     ',
  '#####.#.#######.#.#####',
  '#.....#.........#.....#',
  '#.###.###.###.###.###.#',
  '#...#.....###.....#...#',
  '###.#.###.###.###.#.###',
  '#.....#.... ....#.....#',
  '#.###.#.###.###.#.###.#',
  '#o..#.....#.#.....#..o#',
  '#.#.###.#.#.#.#.###.#.#',
  '#.......#.....#.......#',
  '#######################',
];

export const COLS = MAZE[0].length;
export const ROWS = MAZE.length;
export const TUNNEL = 11;
export const BASE = {x:11, y:11};
export const GATE = {x:11, y:9};
export const SPAWN = {x:11, y:17};
export const VECTORS = {up:[0,-1], left:[-1,0], down:[0,1], right:[1,0]};
export const ORDER = Object.keys(VECTORS);
export const OPPOSITE = {up:'down', down:'up', left:'right', right:'left'};
export const wrap = x => ((x % COLS) + COLS) % COLS;
export function neighbor(tile, dir, house = false, rows = MAZE) {
  const [dx,dy] = VECTORS[dir];
  const y = tile.y + dy;
  const x = y === TUNNEL && dy === 0 ? wrap(tile.x + dx) : tile.x + dx;
  const cell = rows[y]?.[x];
  if (!cell || cell === '#' || (!house && (cell === 'H' || cell === '='))) return null;
  return {x,y};
}
export function tileOf(a) { return {x:wrap(Math.round(a.x)), y:Math.round(a.y)}; }
export const index = ({x,y}) => y * COLS + x;
export const squared = (a,b) => (a.x-b.x)**2 + (a.y-b.y)**2;

// A captured boss always finds the dock, even when it is across the tunnel.
export function distancesFrom(target, rows = MAZE) {
  const queue = [target], distance = new Map([[index(target),0]]);
  for (let i=0; i<queue.length; i++) {
    const tile = queue[i];
    for (const dir of ORDER) {
      const next = neighbor(tile,dir,true,rows);
      if (!next || distance.has(index(next))) continue;
      queue.push(next);
      distance.set(index(next),distance.get(index(tile))+1);
    }
  }
  return distance;
}

export const DESTINATIONS=Object.freeze(['Aruba','Jamaica','Bermuda','Bahama','Key Largo','Montego','Kokomo','Florida Keys','Sunset Key','Coral Cove','Palm Panic','Resort Run','Cruise Craze','Midnight Marina']);
export const LEVELS=Object.freeze([MAZE,["#######################","#o....#.........#....o#","#.###.#.#######.#.###.#","#.....................#","#.###################.#","#.....#.........#.....#","###.#.#.#######.#.#.###","#...#.....###.....#...#","#.#######.###.#######.#","#.......... ..........#","#####.#.###=###.#.#####","     ...#HHHHH#...     ","#####.#.#######.#.#####","#...#.#.........#.#...#","#.#.#.#.#.###.#.#.#.#.#","#.....#...###...#.....#","###.#.#.#######.#.#.###","#...#.#.... ....#.#...#","#.###.#####.#####.###.#","#o#.................#o#","#.#.###.#.#.#.#.###.#.#","#.......#.....#.......#","#######################"],["#######################","#o....#.........#....o#","#.#.#.#.###.###.#.#.#.#","#...#.#.#.....#.#.#...#","###.#.#.#.#.#.#.#.#.###","#...#...#.....#...#...#","#.###.###.###.###.###.#","#.........###.........#","#.###.###########.###.#","#.....#.... ....#.....#","#####.#.###=###.#.#####","     ...#HHHHH#...     ","#.###.#.#######.#.###.#","#.....#.........#.....#","#.###.###########.###.#","#.........###.........#","#####.###.###.###.#####","#...#.#.... ....#.#...#","#.#.#.#.#.###.#.#.#.#.#","#o#.#...#.....#...#.#o#","#.#.###.#.###.#.###.#.#","#.......#.....#.......#","#######################"],["#######################","#o....#.........#....o#","#.#.#.#.#.###.#.#.#.#.#","#.#.#...#.....#...#.#.#","#.#.###.###.###.###.#.#","#.#.....#.....#.....#.#","#.#######.###.#######.#","#.........###.........#","#.###################.#","#.......... ..........#","###.#.#.###=###.#.#.###","     ...#HHHHH#...     ","#.#.###.#######.###.#.#","#.#...#.#.....#.#...#.#","#.###.#.#.###.#.#.###.#","#.....#...###...#.....#","###.###############.###","#.....#.... ....#.....#","#.###.#.###.###.#.###.#","#o..#...#.....#...#..o#","#.#.###.#.###.#.###.#.#","#.......#.....#.......#","#######################"]].map((rows,i)=>Object.freeze({name:DESTINATIONS[i],rows:Object.freeze(rows),palette:[{"wall":"#204654","edge":"#69cbbb","shade":"#378982"},{"wall":"#58394d","edge":"#f5a2a4","shade":"#a96580"},{"wall":"#334a35","edge":"#a0d579","shade":"#638f59"},{"wall":"#34345b","edge":"#a3a4f4","shade":"#6465a9"}][i]})));
