// board.js — grid geometry: terrain lookup, Dijkstra movement with terrain
// costs, line of sight through ruined walls, and flanking checks.

import { GRID_W, GRID_H, TERRAIN } from './data.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(level, x, y) {
  if (!inBounds(x, y)) return TERRAIN.r;
  return TERRAIN[level.map[y][x]] ?? TERRAIN['.'];
}
export function terrainCodeAt(level, x, y) {
  return inBounds(x, y) ? level.map[y][x] : 'r';
}

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) ?? null;
}

// Every tile a unit can reach this activation, with the cheapest path to each.
// Occupied tiles block passage for foes and destination for everyone; allies
// may be passed through. Terrain cost is what makes pines/marsh/high ground
// a real decision instead of decoration.
export function reachableTiles(level, units, unit) {
  const best = new Map();
  const startKey = key(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curEntry = best.get(key(cur.x, cur.y));
    if (!curEntry || cur.cost > curEntry.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(level, nx, ny);
      if (terrain.blocks) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terrain.moveCost;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      best.set(k, { x: nx, y: ny, cost, path: [...curEntry.path, { x: nx, y: ny }] });
      frontier.push({ x: nx, y: ny, cost });
    }
  }
  // Destinations must be empty (the start tile stays, meaning "stay put").
  for (const [k, entry] of [...best]) {
    const occupant = unitAt(units, entry.x, entry.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Bresenham line between tile centres; ruined walls between the two ends
// break the shot. Adjacent units always see each other.
export function hasLineOfSight(level, ax, ay, bx, by) {
  let x = ax;
  let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === bx && y === by) return true;
    if (!(x === ax && y === ay) && terrainAt(level, x, y).blocks) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return true;
}

// Flanking: an ally of the attacker stands on the opposite side of the target.
export function isFlanked(units, attacker, target) {
  const dx = Math.sign(target.x - attacker.x);
  const dy = Math.sign(target.y - attacker.y);
  if (dx === 0 && dy === 0) return false;
  const beyond = unitAt(units, target.x + dx, target.y + dy);
  if (beyond && beyond.side === attacker.side && beyond !== attacker) return true;
  // Also count a second ally adjacent to the target on a different axis.
  const adjacentAllies = units.filter(
    (u) => u.hp > 0 && u.side === attacker.side && u !== attacker
      && manhattan(u.x, u.y, target.x, target.y) === 1,
  );
  return adjacentAllies.length > 0 && manhattan(attacker.x, attacker.y, target.x, target.y) === 1;
}

// Dijkstra distance from the nearest target tile over passable terrain —
// what the AI uses to route around ruined walls instead of pressing against
// them. Units are ignored: this is geography, not occupancy.
export function distanceField(level, targets) {
  const dist = new Map();
  const frontier = [];
  for (const t of targets) {
    dist.set(key(t.x, t.y), 0);
    frontier.push({ x: t.x, y: t.y, cost: 0 });
  }
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(level, nx, ny);
      if (terrain.blocks) continue;
      const cost = cur.cost + terrain.moveCost;
      const k = key(nx, ny);
      if (dist.has(k) && dist.get(k) <= cost) continue;
      dist.set(k, cost);
      frontier.push({ x: nx, y: ny, cost });
    }
  }
  return dist;
}

export function tilesInRange(cx, cy, min, max) {
  const out = [];
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const d = manhattan(cx, cy, x, y);
      if (d >= min && d <= max) out.push({ x, y });
    }
  }
  return out;
}
