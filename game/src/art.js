// art.js — every painted pixel of Embergrid: terrain tiles and unit
// silhouettes, drawn with canvas paths. No image files; each class reads by
// shape alone (shield, bow, pointed hat, halo, horns, spider legs, crown).

import { tileNoise } from './rng.js';

const GROUND = {
  '.': ['#4d3a2a', '#553f2d'],
  f: ['#33402c', '#39472f'],
  r: ['#4a4038', '#52463c'],
  h: ['#6b5233', '#755a38'],
  w: ['#2e3d3a', '#334540'],
  e: ['#3a2721', '#422b23'],
  s: ['#44503e', '#4b5743'],
};

export function drawTerrainTile(ctx, code, gx, gy, tile, time) {
  const x = gx * tile;
  const y = gy * tile;
  const [a, b] = GROUND[code] ?? GROUND['.'];
  ctx.fillStyle = (gx + gy) % 2 === 0 ? a : b;
  ctx.fillRect(x, y, tile, tile);
  // Deterministic ash speckle so the field feels hand-scattered, never noisy.
  for (let i = 0; i < 7; i++) {
    const sx = x + 6 + tileNoise(gx, gy, i * 3 + 1) * (tile - 12);
    const sy = y + 6 + tileNoise(gx, gy, i * 3 + 2) * (tile - 12);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,190,120,0.16)' : 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1 + tileNoise(gx, gy, i) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (code === 'f') drawPines(ctx, x, y, tile, gx, gy);
  else if (code === 'r') drawRuins(ctx, x, y, tile, gx, gy);
  else if (code === 'h') drawHill(ctx, x, y, tile);
  else if (code === 'w') drawMarsh(ctx, x, y, tile, gx, gy, time);
  else if (code === 'e') drawEmberVent(ctx, x, y, tile, gx, gy, time);
  else if (code === 's') drawShrine(ctx, x, y, tile, time);
  else drawAshTufts(ctx, x, y, tile, gx, gy);
  ctx.strokeStyle = 'rgba(20,12,8,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
}

function drawAshTufts(ctx, x, y, tile, gx, gy) {
  ctx.strokeStyle = 'rgba(214,178,110,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    if (tileNoise(gx, gy, 40 + i) < 0.45) continue;
    const bx = x + 12 + tileNoise(gx, gy, 50 + i) * (tile - 24);
    const by = y + tile - 10 - tileNoise(gx, gy, 60 + i) * 14;
    for (const lean of [-4, 0, 4]) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + lean, by - 7, bx + lean * 1.7, by - 12);
      ctx.stroke();
    }
  }
}

function drawPines(ctx, x, y, tile, gx, gy) {
  const trees = [[0.3, 0.62, 1], [0.66, 0.5, 0.82], [0.5, 0.78, 0.66]];
  for (let i = 0; i < trees.length; i++) {
    const [fx, fy, s] = trees[i];
    const cx = x + tile * fx + (tileNoise(gx, gy, i) - 0.5) * 6;
    const base = y + tile * fy + 12 * s;
    ctx.fillStyle = '#3a2718';
    ctx.fillRect(cx - 2.5 * s, base - 9 * s, 5 * s, 10 * s);
    for (let tier = 0; tier < 3; tier++) {
      const w = (26 - tier * 6) * s;
      const ty = base - 8 * s - tier * 11 * s;
      ctx.fillStyle = ['#1f4632', '#27603f', '#2f7350'][tier];
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, ty);
      ctx.lineTo(cx + w / 2, ty);
      ctx.lineTo(cx, ty - 17 * s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,150,70,0.85)';
    ctx.beginPath();
    ctx.arc(cx, base - 42 * s, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRuins(ctx, x, y, tile, gx, gy) {
  const jitter = (tileNoise(gx, gy, 9) - 0.5) * 6;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + tile / 2, y + tile - 9, tile * 0.4, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  const blocks = [
    [0.08, 0.42, 0.4, 0.5], [0.46, 0.3, 0.42, 0.62], [0.2, 0.12, 0.34, 0.3], [0.58, 0.08, 0.3, 0.24],
  ];
  blocks.forEach(([fx, fy, fw, fh], i) => {
    const bx = x + tile * fx + jitter * (i % 2 ? 1 : -1);
    const by = y + tile * fy;
    const bw = tile * fw;
    const bh = tile * fh;
    ctx.fillStyle = ['#7d7268', '#8a7d70', '#6e6257', '#948576'][i];
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = 'rgba(255,240,214,0.28)';
    ctx.fillRect(bx, by, bw, 4);
    ctx.strokeStyle = 'rgba(30,22,16,0.65)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.beginPath();
    ctx.moveTo(bx + bw * 0.3, by + 4);
    ctx.lineTo(bx + bw * 0.45, by + bh * 0.5);
    ctx.lineTo(bx + bw * 0.32, by + bh - 4);
    ctx.stroke();
  });
}

function drawHill(ctx, x, y, tile) {
  ctx.fillStyle = '#86663e';
  ctx.beginPath();
  ctx.ellipse(x + tile / 2, y + tile * 0.72, tile * 0.44, tile * 0.3, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,224,160,0.75)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 2; i++) {
    const cy = y + tile * (0.52 + i * 0.17);
    const w = tile * (0.2 - i * 0.045);
    ctx.beginPath();
    ctx.moveTo(x + tile / 2 - w, cy + 6);
    ctx.lineTo(x + tile / 2, cy - 5);
    ctx.lineTo(x + tile / 2 + w, cy + 6);
    ctx.stroke();
  }
  // A little summit pennant: this tile is worth fighting over.
  ctx.strokeStyle = '#3a2718';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + tile / 2, y + tile * 0.42);
  ctx.lineTo(x + tile / 2, y + tile * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath();
  ctx.moveTo(x + tile / 2, y + tile * 0.14);
  ctx.lineTo(x + tile / 2 + 15, y + tile * 0.2);
  ctx.lineTo(x + tile / 2, y + tile * 0.27);
  ctx.closePath();
  ctx.fill();
}

function drawMarsh(ctx, x, y, tile, gx, gy, time) {
  for (let i = 0; i < 3; i++) {
    const cx = x + tile * (0.28 + tileNoise(gx, gy, i * 7) * 0.44);
    const cy = y + tile * (0.3 + tileNoise(gx, gy, i * 7 + 1) * 0.42);
    const r = tile * (0.16 + tileNoise(gx, gy, i * 7 + 2) * 0.1);
    ctx.fillStyle = 'rgba(84,160,160,0.5)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,240,230,0.55)';
    ctx.lineWidth = 1.6;
    const ripple = 0.55 + 0.25 * Math.sin(time / 700 + i * 2 + gx);
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * ripple, r * 0.55 * ripple, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(140,190,120,0.8)';
  ctx.lineWidth = 2;
  for (const fx of [0.16, 0.84]) {
    ctx.beginPath();
    ctx.moveTo(x + tile * fx, y + tile * 0.86);
    ctx.quadraticCurveTo(x + tile * fx + 3, y + tile * 0.6, x + tile * fx - 2, y + tile * 0.44);
    ctx.stroke();
  }
}

function drawEmberVent(ctx, x, y, tile, gx, gy, time) {
  const cx = x + tile / 2;
  const cy = y + tile / 2;
  const pulse = 0.75 + 0.25 * Math.sin(time / 260 + gx * 1.7 + gy);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 0.52);
  glow.addColorStop(0, `rgba(255,170,60,${0.75 * pulse})`);
  glow.addColorStop(0.45, 'rgba(240,90,30,0.42)');
  glow.addColorStop(1, 'rgba(240,90,30,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, tile, tile);
  ctx.strokeStyle = '#ffb35c';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + tileNoise(gx, gy, i) * 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * tile * 0.2, cy + Math.sin(angle) * tile * 0.2);
    ctx.lineTo(cx + Math.cos(angle + 0.5) * tile * 0.38, cy + Math.sin(angle + 0.5) * tile * 0.38);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe3a3';
  ctx.beginPath();
  ctx.arc(cx, cy, 5.5 * pulse + 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawShrine(ctx, x, y, tile, time) {
  const cx = x + tile / 2;
  const cy = y + tile / 2;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 0.5);
  glow.addColorStop(0, 'rgba(120,230,255,0.4)');
  glow.addColorStop(1, 'rgba(120,230,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, tile, tile);
  ctx.strokeStyle = 'rgba(200,235,255,0.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy + tile * 0.24, tile * 0.34, tile * 0.13, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (const dx of [-0.3, 0.3]) {
    ctx.fillStyle = '#8a7d70';
    ctx.fillRect(cx + tile * dx - 4, cy - tile * 0.12, 8, tile * 0.36);
    ctx.fillStyle = '#a89a8a';
    ctx.fillRect(cx + tile * dx - 6, cy - tile * 0.18, 12, 6);
  }
  const bob = Math.sin(time / 480) * 2.5;
  ctx.fillStyle = '#aee9ff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - tile * 0.34 + bob);
  ctx.lineTo(cx + 9, cy - tile * 0.1 + bob);
  ctx.lineTo(cx, cy + tile * 0.08 + bob);
  ctx.lineTo(cx - 9, cy - tile * 0.1 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - tile * 0.34 + bob);
  ctx.lineTo(cx + 4, cy - tile * 0.1 + bob);
  ctx.lineTo(cx, cy + tile * 0.02 + bob);
  ctx.lineTo(cx - 4, cy - tile * 0.1 + bob);
  ctx.closePath();
  ctx.fill();
}

// --- Units -------------------------------------------------------------------
// Drawn around (cx, cy) = tile centre; heroes face east, foes face west.
export function drawUnit(ctx, unit, cx, cy, tile, time, { active = false, dimmed = false } = {}) {
  const scale = (unit.boss ? 1.28 : 1) * (tile / 68);
  const bob = Math.sin(time / 420 + unit.id * 1.9) * 1.6;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale((unit.side === 'hero' ? 1 : -1) * scale, scale);
  if (dimmed) ctx.globalAlpha = 0.55;
  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 25 - bob, 21, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? '#4cc9f0' : '#ff3860';
  ctx.lineWidth = active ? 4 : 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 25 - bob, active ? 25 : 22, active ? 9 : 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  const flash = performance.now() - unit.flash < 160;
  const painters = {
    vanguard: paintVanguard, ranger: paintRanger, adept: paintAdept, mender: paintMender,
    husk: paintHusk, spitter: paintSpitter, skitter: paintSkitter, acolyte: paintAcolyte,
    warden: paintWarden,
  };
  (painters[unit.cls] ?? paintHusk)(ctx, time, unit);
  if (flash) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(-34, -44, 68, 76);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  drawUnitBadges(ctx, unit, cx, cy, tile, active);
}

function drawUnitBadges(ctx, unit, cx, cy, tile, active) {
  const w = tile * 0.78;
  const x = cx - w / 2;
  const y = cy - tile * 0.52;
  ctx.fillStyle = 'rgba(10,6,4,0.82)';
  roundRect(ctx, x - 1.5, y - 1.5, w + 3, 11, 5);
  ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.side === 'hero' ? (frac > 0.35 ? '#52e88a' : '#ffb35c') : '#ff5d7e';
  if (frac > 0) {
    roundRect(ctx, x, y, Math.max(7, w * frac), 8, 4);
    ctx.fill();
  }
  ctx.fillStyle = '#fff7ea';
  ctx.font = '900 10px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${unit.hp}`, cx, y + 4.5);
  const badges = [];
  if (unit.stunned) badges.push(['✦', '#ffd166']);
  if (unit.poison > 0) badges.push(['☣', '#b8e356']);
  if (unit.overwatch) badges.push(['◎', '#ffd166']);
  if (unit.guarding) badges.push(['⛨', '#8ecbff']);
  badges.forEach(([glyph, color], i) => {
    const bx = cx + tile * 0.34;
    const by = cy - tile * 0.3 + i * 17;
    ctx.fillStyle = 'rgba(10,6,4,0.85)';
    ctx.beginPath();
    ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.font = '900 12px Trebuchet MS, sans-serif';
    ctx.fillText(glyph, bx, by + 0.5);
  });
  if (active && unit.side === 'hero') {
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(cx - 9 + i * 18, cy + tile * 0.46, 6, 0, Math.PI * 2);
      ctx.fillStyle = i < unit.ap ? '#ffd166' : 'rgba(255,209,102,0.25)';
      ctx.fill();
      ctx.strokeStyle = '#6b3410';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function robe(ctx, color, dark, width = 17, top = -8, bottom = 24) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-width * 0.55, top);
  ctx.lineTo(width * 0.55, top);
  ctx.lineTo(width, bottom);
  ctx.lineTo(-width, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(0, top);
  ctx.lineTo(width * 0.55, top);
  ctx.lineTo(width, bottom);
  ctx.lineTo(0, bottom);
  ctx.closePath();
  ctx.fill();
}

function head(ctx, skin, y = -17, r = 9) {
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.arc(3.5, y - 1, 1.7, 0, Math.PI * 2);
  ctx.fill();
}

function paintVanguard(ctx) {
  robe(ctx, '#3d6e9e', '#2e557c', 16, -6, 24);
  ctx.fillStyle = '#c8d6e5';
  ctx.fillRect(-13, -10, 26, 17); // breastplate
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-13, -2, 26, 3.5);
  head(ctx, '#e8b48c');
  ctx.fillStyle = '#9fb6cc'; // helm + plume
  ctx.beginPath();
  ctx.arc(0, -19, 10.5, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-10.5, -20, 21, 4);
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath();
  ctx.moveTo(-3, -29);
  ctx.quadraticCurveTo(8, -36, 13, -28);
  ctx.quadraticCurveTo(4, -27, -3, -25);
  ctx.closePath();
  ctx.fill();
  // Tower shield, front and unmistakable.
  ctx.fillStyle = '#2e557c';
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, -12);
  ctx.lineTo(27, -12);
  ctx.lineTo(27, 12);
  ctx.quadraticCurveTo(27, 24, 18, 28);
  ctx.quadraticCurveTo(9, 24, 9, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(18, -6);
  ctx.lineTo(21, 4);
  ctx.lineTo(18, 16);
  ctx.lineTo(15, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e8eef5'; // sword raised behind
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-13, -6);
  ctx.lineTo(-24, -26);
  ctx.stroke();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-18, -12);
  ctx.lineTo(-10, -16);
  ctx.stroke();
}

function paintRanger(ctx) {
  robe(ctx, '#2f7350', '#23573c', 15, -6, 24);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-11, 2, 22, 5); // belt
  head(ctx, '#d99e73');
  ctx.fillStyle = '#27603f'; // hood
  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.quadraticCurveTo(-13, -30, 2, -31);
  ctx.quadraticCurveTo(14, -29, 11, -12);
  ctx.quadraticCurveTo(4, -22, -4, -21);
  ctx.quadraticCurveTo(-10, -20, -12, -8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#a9743f'; // longbow
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(16, -4, 24, -1.25, 1.25);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,247,234,0.9)';
  ctx.lineWidth = 1.6;
  const bowTop = { x: 16 + 24 * Math.cos(-1.25), y: -4 + 24 * Math.sin(-1.25) };
  const bowBottom = { x: 16 + 24 * Math.cos(1.25), y: -4 + 24 * Math.sin(1.25) };
  ctx.beginPath();
  ctx.moveTo(bowTop.x, bowTop.y);
  ctx.lineTo(4, -4);
  ctx.lineTo(bowBottom.x, bowBottom.y);
  ctx.stroke();
  ctx.strokeStyle = '#e8d9b0'; // nocked arrow
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(2, -4);
  ctx.lineTo(34, -4);
  ctx.stroke();
  ctx.fillStyle = '#e8eef5';
  ctx.beginPath();
  ctx.moveTo(34, -4);
  ctx.lineTo(27, -8);
  ctx.lineTo(27, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6b4423'; // quiver
  ctx.save();
  ctx.translate(-13, -2);
  ctx.rotate(0.35);
  ctx.fillRect(-4, -12, 8, 22);
  ctx.restore();
}

function paintAdept(ctx, time) {
  robe(ctx, '#c65a2e', '#9e4522', 17, -6, 25);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-12, 4, 24, 4);
  head(ctx, '#e8b48c');
  ctx.fillStyle = '#7a3b1e'; // beard
  ctx.beginPath();
  ctx.moveTo(-7, -11);
  ctx.lineTo(8, -11);
  ctx.lineTo(2, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8e3b63'; // tall pointed hat, bent tip
  ctx.beginPath();
  ctx.moveTo(-13, -22);
  ctx.lineTo(13, -22);
  ctx.lineTo(3, -26);
  ctx.quadraticCurveTo(6, -44, 18, -48);
  ctx.quadraticCurveTo(4, -40, -2, -26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-13, -25, 26, 4.5);
  ctx.strokeStyle = '#6b4423'; // staff
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(18, 24);
  ctx.lineTo(22, -24);
  ctx.stroke();
  const flicker = 1 + Math.sin(time / 90) * 0.16;
  const orb = ctx.createRadialGradient(23, -30, 1, 23, -30, 13 * flicker);
  orb.addColorStop(0, '#fff3c4');
  orb.addColorStop(0.45, '#ffb35c');
  orb.addColorStop(1, 'rgba(240,90,30,0)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(23, -30, 13 * flicker, 0, Math.PI * 2);
  ctx.fill();
}

function paintMender(ctx, time) {
  robe(ctx, '#dfe9f2', '#a9c3d9', 16, -6, 25);
  ctx.fillStyle = '#4cc9f0';
  ctx.fillRect(-12, 2, 24, 5);
  head(ctx, '#f0c297');
  ctx.fillStyle = '#5a3a22'; // hair
  ctx.beginPath();
  ctx.arc(-1, -20, 10, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.fillRect(-11, -21, 5, 15);
  ctx.strokeStyle = '#ffd166'; // halo
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.ellipse(0, -33 + Math.sin(time / 500) * 1.6, 11, 4, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#8a5a33'; // staff with shrine cross
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(18, 24);
  ctx.lineTo(20, -20);
  ctx.stroke();
  ctx.strokeStyle = '#aee9ff';
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(20, -32);
  ctx.lineTo(20, -16);
  ctx.moveTo(13, -26);
  ctx.lineTo(27, -26);
  ctx.stroke();
  ctx.fillStyle = '#c65a2e'; // satchel
  roundRect(ctx, -19, 6, 12, 11, 3);
  ctx.fill();
}

function paintHusk(ctx) {
  ctx.fillStyle = '#3c332e';
  ctx.beginPath();
  ctx.moveTo(-19, 24);
  ctx.lineTo(-16, -12);
  ctx.quadraticCurveTo(0, -24, 16, -12);
  ctx.lineTo(20, 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4d423a';
  ctx.beginPath();
  ctx.moveTo(-16, -12);
  ctx.quadraticCurveTo(0, -24, 16, -12);
  ctx.lineTo(10, 6);
  ctx.lineTo(-10, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ff8c42'; // glowing cracks
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-8, -6);
  ctx.lineTo(-3, 4);
  ctx.lineTo(-9, 14);
  ctx.moveTo(7, -8);
  ctx.lineTo(3, 2);
  ctx.lineTo(9, 12);
  ctx.stroke();
  ctx.fillStyle = '#ffb35c'; // ember eyes
  ctx.beginPath();
  ctx.arc(4, -14, 2.6, 0, Math.PI * 2);
  ctx.arc(13, -14, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d8cbb8'; // horns
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(-13, -18);
  ctx.quadraticCurveTo(-24, -26, -22, -36);
  ctx.moveTo(15, -18);
  ctx.quadraticCurveTo(26, -26, 24, -36);
  ctx.stroke();
  ctx.strokeStyle = '#5a4632'; // maul
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(18, 10);
  ctx.lineTo(30, -14);
  ctx.stroke();
  ctx.fillStyle = '#6e6257';
  roundRect(ctx, 21, -27, 18, 15, 3);
  ctx.fill();
}

function paintSpitter(ctx, time) {
  ctx.fillStyle = '#5d7a35';
  ctx.beginPath();
  ctx.ellipse(-2, 6, 19, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7ba047';
  ctx.beginPath();
  ctx.ellipse(-6, -2, 13, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(184,227,86,0.75)'; // tar sacs
  for (const [sx, sy, r] of [[-14, 8, 5], [-4, 14, 6], [4, 10, 4.4], [-10, -6, 4]]) {
    ctx.beginPath();
    ctx.arc(sx, sy + Math.sin(time / 380 + sx) * 1.2, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#47602a'; // spout head
  ctx.beginPath();
  ctx.ellipse(13, -13, 10, 8, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e421b';
  ctx.beginPath();
  ctx.ellipse(21, -11, 4.6, 3.4, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe66d';
  ctx.beginPath();
  ctx.arc(11, -18, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.arc(12, -18, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#47602a'; // stub legs
  ctx.lineWidth = 5;
  for (const lx of [-13, 0, 11]) {
    ctx.beginPath();
    ctx.moveTo(lx, 20);
    ctx.lineTo(lx - 2, 27);
    ctx.stroke();
  }
}

function paintSkitter(ctx, time) {
  ctx.strokeStyle = '#4a2438';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const wiggle = Math.sin(time / 130 + i * 1.7) * 3;
    const hipX = -12 + i * 8;
    ctx.beginPath();
    ctx.moveTo(hipX, 8);
    ctx.lineTo(hipX - 10, -2 + wiggle);
    ctx.lineTo(hipX - 15, 16 + wiggle);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hipX, 10);
    ctx.lineTo(hipX + 4, 20 - wiggle);
    ctx.lineTo(hipX - 2, 27);
    ctx.stroke();
  }
  ctx.fillStyle = '#6e2b4e';
  ctx.beginPath();
  ctx.ellipse(-4, 4, 18, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8e3b63';
  ctx.beginPath();
  ctx.ellipse(9, 0, 11, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f15bb5';
  ctx.beginPath();
  ctx.ellipse(-8, 0, 8, 5, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe66d'; // cluster of eyes
  for (const [ex, ey] of [[14, -4], [18, -1], [13, 2]]) {
    ctx.beginPath();
    ctx.arc(ex, ey, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff7ea'; // fangs
  for (const fy of [5, 9]) {
    ctx.beginPath();
    ctx.moveTo(17, fy);
    ctx.lineTo(24, fy + 2);
    ctx.lineTo(17, fy + 4);
    ctx.closePath();
    ctx.fill();
  }
}

function paintAcolyte(ctx) {
  robe(ctx, '#4b2e6e', '#382154', 16, -6, 25);
  ctx.fillStyle = '#9b5de5';
  ctx.fillRect(-12, 3, 24, 4.5);
  ctx.fillStyle = '#382154'; // deep hood
  ctx.beginPath();
  ctx.moveTo(-13, -6);
  ctx.quadraticCurveTo(-14, -32, 1, -34);
  ctx.quadraticCurveTo(15, -32, 12, -8);
  ctx.quadraticCurveTo(0, -16, -13, -6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#efe6f7'; // pale mask
  ctx.beginPath();
  ctx.ellipse(2, -18, 7.5, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241233';
  ctx.beginPath();
  ctx.ellipse(5, -20, 2.2, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#241233';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(2, -11);
  ctx.lineTo(7, -11);
  ctx.stroke();
  ctx.strokeStyle = '#6b4423'; // crescent staff
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(19, 24);
  ctx.lineTo(21, -18);
  ctx.stroke();
  ctx.strokeStyle = '#c9a7eb';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(24, -26, 9, -2.2, 1.4);
  ctx.stroke();
}

function paintWarden(ctx, time) {
  ctx.fillStyle = '#571c2b'; // cape
  ctx.beginPath();
  ctx.moveTo(-14, -14);
  ctx.lineTo(-26, 26);
  ctx.lineTo(-6, 26);
  ctx.lineTo(-4, -10);
  ctx.closePath();
  ctx.fill();
  robe(ctx, '#2b2b33', '#1d1d24', 18, -8, 25);
  ctx.fillStyle = '#454552';
  ctx.fillRect(-15, -12, 30, 19);
  ctx.fillStyle = '#ff3860';
  ctx.fillRect(-15, -3, 30, 4);
  const pulse = 0.8 + Math.sin(time / 300) * 0.2;
  ctx.fillStyle = `rgba(255,120,60,${pulse})`; // ember core
  ctx.beginPath();
  ctx.arc(0, -7, 5.5, 0, Math.PI * 2);
  ctx.fill();
  head(ctx, '#c98d64', -20, 10);
  ctx.fillStyle = '#1d1d24'; // crown of horns
  ctx.fillRect(-11, -31, 22, 6);
  ctx.strokeStyle = '#d8cbb8';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-10, -29);
  ctx.quadraticCurveTo(-22, -34, -21, -46);
  ctx.moveTo(10, -29);
  ctx.quadraticCurveTo(22, -34, 21, -46);
  ctx.stroke();
  ctx.fillStyle = '#ff3860';
  ctx.beginPath();
  ctx.moveTo(0, -38);
  ctx.lineTo(4.5, -30);
  ctx.lineTo(-4.5, -30);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e8eef5'; // greatsword
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(16, 8);
  ctx.lineTo(32, -30);
  ctx.stroke();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(11, -3);
  ctx.lineTo(21, 2);
  ctx.stroke();
  ctx.fillStyle = '#2b2b33'; // pauldron
  ctx.beginPath();
  ctx.arc(15, -11, 9, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ff3860';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(15, -11, 9, Math.PI, Math.PI * 2);
  ctx.stroke();
}
