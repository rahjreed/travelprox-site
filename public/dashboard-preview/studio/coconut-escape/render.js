import {POWER_WARNING_TICKS,BOMB_WAVE_TICKS} from './engine.js';
import {COLS,ROWS,TUNNEL} from './maze.js';
import {palm,coconut,cocoBomb,drink,fruit} from './sprites.js';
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
function blendHex(a, b, t) {
  const v = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const x = v(a), y = v(b);
  return '#' + x.map((n, i) => Math.round(n + (y[i] - n) * t).toString(16).padStart(2, '0')).join('');
}

function snesPalette(destination, lit) {
  const [floor, base, mosaic, accent, water] = MAZE_THEMES[destination] || MAZE_THEMES.Aruba;
  const stone = lit ? blendHex(base, '#fff6d8', 0.25) : base;
  const top = blendHex(stone, '#fff8e0', 0.42);
  const mid = blendHex(stone, '#1a2333', 0.22);
  const mortar = blendHex(stone, '#121826', 0.48);
  const shadow = blendHex(stone, '#0a0f18', 0.7);
  const sandBase = blendHex('#d7b174', floor, 0.3);
  return {
    sand: [sandBase, blendHex(sandBase, '#fff2cf', 0.06), blendHex(sandBase, '#8c6230', 0.06), blendHex(sandBase, '#fff6db', 0.1)],
    sandLight: blendHex(sandBase, '#fff6d6', 0.22),
    sandDark: blendHex(sandBase, '#3d2814', 0.24),
    shell: blendHex(sandBase, '#fff4e0', 0.45),
    pebble: blendHex(sandBase, '#5c4b3a', 0.36),
    stone, top, mid, mortar, shadow,
    trim: lit ? blendHex(accent, '#ffffff', 0.35) : accent,
    tileBlue: mosaic, tileShade: blendHex(mosaic, accent, 0.28),
    bambooHi: lit ? '#ffe6a3' : '#e0ba6c',
    waterDeep: blendHex(water, '#072a3b', 0.45),
    waterMid: water,
    waterFoam: blendHex(water, '#e8ffff', 0.65),
  };
}

function buildWallUnionPath(c, layout, pad, dy = 0, radius = 4.2) {
  const wall = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS && layout.rows[y]?.[x] === '#';
  c.beginPath();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!wall(x, y)) continue;
      const n = wall(x, y - 1), s = wall(x, y + 1), w = wall(x - 1, y), e = wall(x + 1, y);
      const px = x * TILE + (w ? 0 : pad);
      const py = y * TILE + (n ? 0 : pad) + dy;
      const pw = TILE - (w ? 0 : pad) - (e ? 0 : pad);
      const ph = TILE - (n ? 0 : pad) - (s ? 0 : pad);
      const tl = (!n && !w) ? radius : 0;
      const tr = (!n && !e) ? radius : 0;
      const br = (!s && !e) ? radius : 0;
      const bl = (!s && !w) ? radius : 0;
      if (c.roundRect) {
        c.roundRect(px, py, pw, ph, [tl, tr, br, bl]);
      } else {
        c.moveTo(px + tl, py);
        c.lineTo(px + pw - tr, py);
        if (tr) c.quadraticCurveTo(px + pw, py, px + pw, py + tr);
        c.lineTo(px + pw, py + ph - br);
        if (br) c.quadraticCurveTo(px + pw, py + ph, px + pw - br, py + ph);
        c.lineTo(px + bl, py + ph);
        if (bl) c.quadraticCurveTo(px, py + ph, px, py + ph - bl);
        c.lineTo(px, py + tl);
        if (tl) c.quadraticCurveTo(px, py, px + tl, py);
        c.closePath();
      }
    }
  }
}

function drawCelHibiscus(c, cx, cy, petalMain, petalHi, leafDark, leafHi) {
  c.save();
  // Soft rounded leaves with crisp ink outline
  const INK = '#1a1426';
  for (const [ox, oy, ang] of [[-4.5, 1.5, -0.5], [4.5, 1.8, 0.5], [0, 3.2, 0]]) {
    c.save();
    c.translate(cx + ox, cy + oy);
    c.rotate(ang);
    c.fillStyle = INK;
    c.beginPath(); c.ellipse(0, 0, 4.4, 2.7, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = leafDark;
    c.beginPath(); c.ellipse(0, 0, 3.4, 1.9, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = leafHi;
    c.beginPath(); c.ellipse(-0.6, -0.5, 2.1, 1.0, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  // 5-petal cel-shaded hibiscus blossom
  c.fillStyle = INK;
  c.beginPath(); c.arc(cx, cy - 0.5, 3.9, 0, Math.PI * 2); c.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - 0.4;
    c.fillStyle = petalMain;
    c.beginPath(); c.arc(cx + Math.cos(a) * 1.55, cy - 0.5 + Math.sin(a) * 1.55, 1.65, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = petalHi;
  c.beginPath(); c.arc(cx - 0.6, cy - 1.4, 1.3, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffe96b';
  c.beginPath(); c.arc(cx, cy - 0.5, 1.05, 0, Math.PI * 2); c.fill();
  c.restore();
}

function renderCelMazeBoard(c, layout, opts) {
  const {
    lit = false,
    ink = '#1a1426',
    wallTop,
    wallMid,
    wallShade,
    wallRim,
    wallAccent,
    waterDeep,
    waterMid,
    waterHi,
    floorBase,
    floorAlt,
    floorBand,
    floorAccent,
    isResort = false,
    golfTurf = null,
    masonry = true,
    mortarColor = 'rgba(72, 64, 52, 0.24)',
    brickHiColor = 'rgba(255, 253, 240, 0.42)',
    brickShadeColor = 'rgba(130, 120, 102, 0.16)',
    gateGlow = '#ffdf7a',
    gateBeam = '#ff8fa3',
  } = opts;

  const H = ROWS * TILE;
  const isWall = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS && layout.rows[y]?.[x] === '#';
  const isSandTile = (x, y) =>
    x <= 2 || x >= COLS - 3 || y <= 2 || y >= ROWS - 3 ||
    (x >= 7 && x <= 15 && y >= 8 && y <= 14);

  // ── 1. Clean Cel-Shaded Floor / Fairway / Coastal Sand ─────────────────────
  if (isResort) {
    // Tile-aligned cel-shaded checkerboard grass turf matching sunlit resort reference
    const lightTurf = lit ? '#9add54' : '#85cb42';
    const lightSheen = lit ? 'rgba(232, 255, 168, 0.34)' : 'rgba(220, 252, 150, 0.26)';
    const darkTurf = lit ? '#58ad3c' : '#499932';
    const darkSheen = lit ? 'rgba(148, 224, 100, 0.22)' : 'rgba(130, 210, 86, 0.16)';
    const darkEdge = 'rgba(28, 72, 24, 0.14)';
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const px = x * TILE, py = y * TILE;
        const isLight = (x + y) % 2 === 0;
        c.fillStyle = isLight ? lightTurf : darkTurf;
        c.fillRect(px, py, TILE, TILE);
        // Soft cel-shaded sunlit top sheen inside each square
        c.fillStyle = isLight ? lightSheen : darkSheen;
        c.fillRect(px + 1, py + 1, TILE - 2, 4);
        // Subtle grounded bottom edge tint for crisp checkerboard separation
        c.fillStyle = darkEdge;
        c.fillRect(px, py + TILE - 1.5, TILE, 1.5);
        // Subtle organic mowed-blade highlight ticks (clean, no harsh pixel noise)
        const h = (x * 29 + y * 53) & 255;
        if (h % 5 === 0) {
          c.fillStyle = isLight ? 'rgba(240, 255, 185, 0.28)' : 'rgba(160, 232, 110, 0.2)';
          c.fillRect(px + 3 + (h % 8), py + 6 + ((h >> 2) % 6), 3, 1.5);
        }
      }
    }
    // Smooth warm sunlit sand border & corral courtyard (rounded cel-shaded edges)
    c.fillStyle = '#efd89e';
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!isSandTile(x, y)) continue;
        const px = x * TILE, py = y * TILE;
        c.beginPath();
        if (c.roundRect) c.roundRect(px - 1, py - 1, TILE + 2, TILE + 2, 4);
        else c.rect(px - 1, py - 1, TILE + 2, TILE + 2);
        c.fill();
      }
    }
    // Soft stepped cel-shaded sand highlight ring around center corral
    c.fillStyle = 'rgba(255, 246, 214, 0.48)';
    c.beginPath();
    if (c.roundRect) c.roundRect(7.4 * TILE, 8.4 * TILE, 8.2 * TILE, 6.2 * TILE, 14);
    else c.rect(7.4 * TILE, 8.4 * TILE, 8.2 * TILE, 6.2 * TILE);
    c.fill();
  } else if (golfTurf) {
    // Classic Aruba Golf Course cel-shaded fairway grass (checkerboard & putting green!)
    const isChecker = golfTurf === 'checkerboard';
    const gLight = lit ? '#469866' : '#3a8659';
    const gDark = lit ? '#377c54' : '#2d6b48';
    const gSheen = 'rgba(164, 238, 178, 0.22)';
    const gShade = 'rgba(14, 42, 28, 0.18)';
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const px = x * TILE, py = y * TILE;
        const alt = isChecker ? ((x + y) % 2 === 0) : (x % 2 === 0);
        c.fillStyle = alt ? gLight : gDark;
        c.fillRect(px, py, TILE, TILE);
        // Soft cel-shaded mowed top sheen
        c.fillStyle = alt ? gSheen : 'rgba(120, 200, 148, 0.12)';
        c.fillRect(px + 1, py + 1, TILE - 2, 3.5);
        c.fillStyle = gShade;
        c.fillRect(px, py + TILE - 1.2, TILE, 1.2);
        const h = (x * 31 + y * 47) & 255;
        if (h % 6 === 0) {
          c.fillStyle = 'rgba(196, 250, 206, 0.20)';
          c.fillRect(px + 3 + (h % 8), py + 6 + ((h >> 2) % 6), 2.5, 1.3);
        }
      }
    }
    // Subtle sunlit putting-green apron sand accent inside center corral
    c.fillStyle = 'rgba(232, 212, 166, 0.34)';
    c.beginPath();
    if (c.roundRect) c.roundRect(8.6 * TILE, 10.6 * TILE, 5.8 * TILE, 2.2 * TILE, 8);
    else c.rect(8.6 * TILE, 10.6 * TILE, 5.8 * TILE, 2.2 * TILE);
    c.fill();
  } else {
    c.fillStyle = floorBase;
    c.fillRect(0, 0, SIZE, H);
    // Soft organic cel-shaded coastal contour bands
    c.fillStyle = floorAlt;
    c.beginPath();
    c.ellipse(SIZE * 0.28, H * 0.26, SIZE * 0.34, H * 0.18, -0.25, 0, Math.PI * 2);
    c.ellipse(SIZE * 0.74, H * 0.74, SIZE * 0.32, H * 0.20, 0.22, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = floorBand;
    c.beginPath();
    c.ellipse(SIZE * 0.5, H * 0.52, SIZE * 0.30, H * 0.19, 0.08, 0, Math.PI * 2);
    c.fill();
    // Subtle rounded sand pebbles/shells so sprites stay ultra-crisp
    c.fillStyle = floorAccent;
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (isWall(x, y)) continue;
        const h = (x * 41 + y * 67) & 255;
        if (h % 13 === 0) {
          c.beginPath();
          c.ellipse(x * TILE + 5 + (h % 7), y * TILE + 6 + ((h >> 3) % 5), 2.1, 1.15, (h % 3) * 0.4, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }

  // ── 2. Turquoise Lagoon Water Framing the Perimeter ────────────────────────
  c.fillStyle = waterDeep;
  c.fillRect(0, 0, SIZE, 5);
  c.fillRect(0, H - 5, SIZE, 5);
  // Leave the full-width wrap lanes visibly open at both ends.
  for (const x of [0, SIZE - 5]) {
    c.fillRect(x, 0, 5, TUNNEL * TILE);
    c.fillRect(x, (TUNNEL + 1) * TILE, 5, H - (TUNNEL + 1) * TILE);
  }
  c.fillStyle = waterMid;
  c.fillRect(0, 1, SIZE, 3);
  c.fillRect(0, H - 4, SIZE, 3);
  for (const x of [1, SIZE - 4]) {
    c.fillRect(x, 0, 3, TUNNEL * TILE);
    c.fillRect(x, (TUNNEL + 1) * TILE, 3, H - (TUNNEL + 1) * TILE);
  }
  c.fillStyle = waterHi;
  c.fillRect(2, 1.5, SIZE - 4, 1.2);
  c.fillRect(2, H - 2.8, SIZE - 4, 1.2);

  // ── 3. Sculpted Cel-Shaded Wall Islands (Zero-Seam Union Passes!) ──────────
  // Constrain decorative wall art to the authoritative collision tiles.
  // This keeps the raised bevel, shadows and foliage out of traversable lanes.
  c.save();
  c.beginPath();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (isWall(x, y)) c.rect(x * TILE, y * TILE, TILE, TILE);
    }
  }
  c.clip();
  // Pass A: Soft grounded drop shadow inside the wall footprint
  c.save();
  c.fillStyle = 'rgba(14, 22, 36, 0.28)';
  buildWallUnionPath(c, layout, 0.5, 3.2, 5.2);
  c.fill();
  c.restore();

  // Pass B: Bold dark ink outer silhouette (fuses touching tiles into cohesive islands)
  c.save();
  c.fillStyle = ink;
  buildWallUnionPath(c, layout, 0.2, 0, 5.0);
  c.fill();
  c.restore();

  // Pass C: Deep cool-tinted lower shadow base (sculpted 3D lip!)
  c.save();
  c.fillStyle = wallShade;
  buildWallUnionPath(c, layout, 1.5, 0, 4.0);
  c.fill();
  c.restore();

  // Pass D: Rich midtone sculpted face (shifted slightly up so shadow lip shows below!)
  c.save();
  c.fillStyle = wallMid;
  buildWallUnionPath(c, layout, 1.8, -1.6, 3.7);
  c.fill();
  c.restore();

  // Pass E: Bright sunlit top highlight bevel & warm specular rim on exposed north edges
  c.save();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!isWall(x, y)) continue;
      const n = isWall(x, y - 1), s = isWall(x, y + 1), w = isWall(x - 1, y), e = isWall(x + 1, y);
      const px = x * TILE, py = y * TILE;
      if (!n) {
        const lx = px + (w ? 0 : 2.5);
        const rx = px + TILE - (e ? 0 : 2.5);
        c.fillStyle = wallTop;
        c.beginPath();
        if (c.roundRect) c.roundRect(lx, py + 1.5, Math.max(0, rx - lx), 4.6, [w ? 0 : 2.5, e ? 0 : 2.5, 0, 0]);
        else c.rect(lx, py + 1.5, Math.max(0, rx - lx), 4.6);
        c.fill();
        c.fillStyle = wallRim;
        c.fillRect(lx + 1, py + 2.0, Math.max(0, rx - lx - 2), 1.2);
      }
      // Crisp stacked cel-shaded beach stone / limestone brick courses inside unified islands
      if (masonry) {
        const lx = px + (w ? 0 : 2.2);
        const rx = px + TILE - (e ? 0 : 2.2);
        const bw = Math.max(0, rx - lx);
        // Course 1 (upper stone brick row) & Course 2 (lower stone brick row)
        const ty = py + (n ? 0 : 5.6);
        const by = py + 8.0;
        const bot = py + TILE - (s ? 0 : 2.2);
        // Soft horizontal mortar seam
        if (by > ty + 1 && by < bot - 1) {
          c.fillStyle = mortarColor;
          c.fillRect(lx, by, bw, 1.0);
          // Warm cel-shaded top bevel highlight below mortar seam
          c.fillStyle = brickHiColor;
          c.fillRect(lx, by + 1.0, bw, 1.2);
          // Soft bottom brick shade just above mortar seam
          c.fillStyle = brickShadeColor;
          c.fillRect(lx, by - 1.2, bw, 1.2);
        }
        // Staggered vertical stone joints (clean masonry bond)
        const jTop = px + ((y % 2 === 0) ? 7.5 : 3.5);
        const jBot = px + ((y % 2 === 0) ? 12.0 : 9.5);
        c.fillStyle = mortarColor;
        if (jTop > lx + 1.5 && jTop < rx - 1.5 && by > ty + 1) {
          c.fillRect(jTop, ty, 1.0, by - ty);
        }
        if (jBot > lx + 1.5 && jBot < rx - 1.5 && bot > by + 1) {
          c.fillRect(jBot, by + 1.0, 1.0, bot - (by + 1.0));
        }
      } else if (n && s && (y % 2 === 0)) {
        c.fillStyle = 'rgba(20, 16, 32, 0.14)';
        c.fillRect(px + (w ? 0 : 3), py + 8, TILE - (w ? 0 : 3) - (e ? 0 : 3), 1);
      }
      // Subtle rounded gold/bamboo capstone accents on outer exposed corners
      if (!n && !w) {
        c.fillStyle = wallAccent;
        c.beginPath(); c.arc(px + 4.2, py + 3.8, 1.85, 0, Math.PI * 2); c.fill();
      }
      if (!n && !e) {
        c.fillStyle = wallAccent;
        c.beginPath(); c.arc(px + TILE - 4.2, py + 3.8, 1.85, 0, Math.PI * 2); c.fill();
      }
    }
  }
  c.restore();

  // ── 4. Tropical Cel-Shaded Foliage & Hibiscus Blossoms ─────────────────────
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (!isWall(x, y)) continue;
      const h = (x * 37 + y * 53) & 255;
      if (h % (isResort ? 9 : 11) === 0 && isWall(x, y)) {
        const isPink = h % 2 === 0;
        drawCelHibiscus(
          c,
          x * TILE + TILE * 0.5,
          y * TILE + TILE * 0.44,
          isPink ? '#ff4f8c' : '#ff7b36',
          isPink ? '#ff9bc0' : '#ffba7d',
          '#247a43',
          '#55c962'
        );
      }
    }
  }

  // Stylized miniature palm trees on iconic landmark walls
  for (const [x, y] of [[3, 4], [19, 4], [10, 8], [8, 14], [14, 14], [4, 20], [18, 20]]) {
    if (isWall(x, y)) palm(c, center(x) - 2, center(y) + 6, 0.48);
  }

  c.restore();

  // ── 5. Cel-Shaded Tiki Boss Corral Shack & Entry Gate ──────────────────────
  const bx = 9 * TILE, by = 11 * TILE;
  c.save();
  // Soft corral floor glow
  c.fillStyle = isResort ? 'rgba(246, 224, 166, 0.92)' : 'rgba(22, 34, 48, 0.45)';
  c.beginPath();
  if (c.roundRect) c.roundRect(bx + 1, by + 1, 5 * TILE - 2, TILE - 2, 4);
  else c.rect(bx + 1, by + 1, 5 * TILE - 2, TILE - 2);
  c.fill();
  // Sculpted wooden crossbar / thatch roof lip
  c.fillStyle = ink;
  c.beginPath();
  if (c.roundRect) c.roundRect(bx - 1, by - 1, 5 * TILE + 2, 7, 3.5);
  else c.rect(bx - 1, by - 1, 5 * TILE + 2, 7);
  c.fill();
  c.fillStyle = isResort ? '#b07537' : '#a96c35';
  c.fillRect(bx + 1, by + 1, 5 * TILE - 2, 4);
  c.fillStyle = isResort ? '#f3ca78' : '#e8bb66';
  c.fillRect(bx + 1, by + 1, 5 * TILE - 2, 1.8);
  // Corner timber posts with warm rounded tops
  for (const ox of [0, 5 * TILE - 5]) {
    c.fillStyle = ink;
    c.beginPath();
    if (c.roundRect) c.roundRect(bx + ox, by - 2, 5, 16, 2.5);
    else c.rect(bx + ox, by - 2, 5, 16);
    c.fill();
    c.fillStyle = '#9e6231';
    c.fillRect(bx + ox + 1, by - 1, 3, 14);
    c.fillStyle = '#f2c772';
    c.fillRect(bx + ox + 1, by - 1, 2, 3);
  }
  // Glowing entry gate beam
  c.fillStyle = ink;
  c.beginPath();
  if (c.roundRect) c.roundRect(11 * TILE, 10 * TILE + 6, 16, 4.5, 2.2);
  else c.rect(11 * TILE, 10 * TILE + 6, 16, 4.5);
  c.fill();
  c.fillStyle = gateBeam;
  c.fillRect(11 * TILE + 1, 10 * TILE + 7, 14, 2.5);
  c.fillStyle = gateGlow;
  c.fillRect(11 * TILE + 2, 10 * TILE + 7.2, 12, 1.1);
  c.restore();

  // ── 6. Tunnel Directional Chevrons ─────────────────────────────────────────
  for (const side of [0, 1]) {
    const px = side ? SIZE - 9 : 8, sign = side ? 1 : -1, py = center(TUNNEL);
    c.save();
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(px + sign * 4, py);
    c.lineTo(px - sign * 2, py - 4.5);
    c.lineTo(px - sign * 2, py + 4.5);
    c.closePath();
    c.fill();
    c.fillStyle = '#7ef7eb';
    c.beginPath();
    c.moveTo(px + sign * 2.5, py);
    c.lineTo(px - sign * 1.2, py - 2.8);
    c.lineTo(px - sign * 1.2, py + 2.8);
    c.closePath();
    c.fill();
    c.restore();
  }
}

function paintSnesBoard(c, lit, layout, world, destination) {
  const pal = snesPalette(destination, lit);
  const isGolf = world && world.style === 'golf';
  const floorBase = blendHex(pal.sand[0], '#1e2c3a', world?.style === 'classic' ? 0.18 : 0.10);
  renderCelMazeBoard(c, layout, {
    lit,
    ink: '#1a1426',
    // Aruba Golf Course gets iconic sun-bleached white/cream beach stone walls; other worlds keep themed masonry!
    wallTop: isGolf ? (lit ? '#fffef6' : '#f8f5ea') : blendHex(pal.top, '#fff9e6', 0.25),
    wallMid: isGolf ? (lit ? '#f2ede0' : '#e6e0d0') : pal.stone,
    wallShade: isGolf ? (lit ? '#c9c2b2' : '#bab2a0') : blendHex(pal.mid, '#142038', 0.36),
    wallRim: isGolf ? 'rgba(255, 255, 248, 0.9)' : 'rgba(255, 250, 224, 0.72)',
    wallAccent: isGolf ? (lit ? '#ffe896' : '#e6cb74') : pal.trim,
    masonry: true,
    mortarColor: isGolf ? 'rgba(105, 98, 84, 0.30)' : 'rgba(24, 20, 34, 0.26)',
    brickHiColor: isGolf ? 'rgba(255, 255, 250, 0.60)' : 'rgba(255, 250, 232, 0.34)',
    brickShadeColor: isGolf ? 'rgba(138, 130, 114, 0.20)' : 'rgba(18, 22, 36, 0.18)',
    waterDeep: pal.waterDeep,
    waterMid: pal.waterMid,
    waterHi: pal.waterFoam,
    floorBase,
    floorAlt: blendHex(floorBase, '#fff4d4', 0.08),
    floorBand: blendHex(floorBase, pal.tileBlue, 0.06),
    floorAccent: blendHex(floorBase, '#3d2c1a', 0.18),
    isResort: false,
    golfTurf: isGolf ? (world.turf || 'checkerboard') : null,
    gateGlow: '#ffe5ec',
    gateBeam: '#ff8599',
  });
}

function paintSunlitResortBoard(c, lit, layout) {
  renderCelMazeBoard(c, layout, {
    lit,
    ink: '#1a1426',
    wallTop: lit ? '#fffdf0' : '#fff7e0',
    wallMid: lit ? '#f8eed0' : '#efe3c6',
    wallShade: lit ? '#d5c199' : '#c6b189',
    wallRim: 'rgba(255, 255, 240, 0.85)',
    wallAccent: lit ? '#ffe066' : '#f0be4d',
    masonry: true,
    mortarColor: 'rgba(110, 96, 76, 0.28)',
    brickHiColor: 'rgba(255, 255, 248, 0.62)',
    brickShadeColor: 'rgba(148, 132, 106, 0.20)',
    waterDeep: '#0f8da3',
    waterMid: '#24c4d4',
    waterHi: '#b8f8ff',
    floorBase: '#56c25b',
    floorAlt: '#67d46c',
    floorBand: '#f0d89e',
    floorAccent: '#ccb070',
    isResort: true,
    gateGlow: '#fff4a8',
    gateBeam: '#ffd24d',
  });
}

// Miles's standalone world/mode schedule is not part of TPX's game state.
function paintCelBoard(c, lit, layout, destination, artStyle) {
  if (destination === 'Resort Run') return paintSunlitResortBoard(c, lit, layout);
  const world = destination === 'Aruba'
    ? {style: 'golf', turf: artStyle === 'classic' ? 'checkerboard' : 'putting green'}
    : {style: artStyle};
  return paintSnesBoard(c, lit, layout, world, destination);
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
function blackHole(c,x,y,radius,tick){
  c.save();
  c.fillStyle='#100824';
  c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill();
  c.strokeStyle='#aa69ff';c.lineWidth=1.5;c.stroke();
  c.strokeStyle='#f2cfff';
  c.beginPath();c.arc(x,y,radius-2,tick*.09,tick*.09+Math.PI);c.stroke();
  c.restore();
}
function perkIcon(c,kind,x,y,tick){
  const colors={teleport:'#c8a2ff',fireball:'#bd95ff',freeze:'#97efff',cocoBomb:'#ffca87'};
  c.save();c.fillStyle='#20243d';c.fillRect(x-7,y-7,14,14);
  c.strokeStyle=colors[kind];c.lineWidth=1;c.strokeRect(x-7.5,y-7.5,15,15);
  c.fillStyle=colors[kind];
  if(kind==='teleport'){
    c.fillRect(x-1,y-5,3,4);c.fillRect(x-3,y-1,6,2);c.fillRect(x-2,y+1,3,4);
  }else if(kind==='fireball'){
    blackHole(c,x,y,5,tick);
  }else if(kind==='cocoBomb'){
    cocoBomb(c,x,y);
  }else{
    for(const [dx,dy] of [[0,1],[1,0],[1,1],[1,-1]])for(let k=-4;k<=4;k++)c.fillRect(x+dx*k,y+dy*k,1,1);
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
    if(current!==game.layout||currentDestination!==game.destination||currentStyle!==game.artStyle){current=game.layout;currentDestination=game.destination;currentStyle=game.artStyle;board=layer(c=>paintCelBoard(c,false,current,currentDestination,currentStyle));lit=layer(c=>paintCelBoard(c,true,current,currentDestination,currentStyle));}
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
    if(game.trap){
      const {x,y}=game.trap;
      blackHole(c,center(x),center(y),7,game.age);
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

