// engine.js — Embergrid rules: initiative rounds, action points, damage
// forecasts with named reasons, abilities, overwatch reactions, boons between
// battlefields, and the Ashen host's AI. Rendering and input live elsewhere;
// this file mutates state and records log lines + visual effects for them.

import { CLASSES, HERO_ORDER, LEVELS, BOONS } from './data.js';
import { distanceField, hasLineOfSight, isFlanked, key, manhattan, reachableTiles, terrainAt, unitAt } from './board.js';
import { makeRng } from './rng.js';

let nextId = 1;

export function makeUnit(cls, x, y, carry = null) {
  const c = CLASSES[cls];
  const unit = {
    id: nextId++, cls, side: c.side, x, y, px: x, py: y,
    name: c.heroName ?? c.name, className: c.name, glyph: c.glyph, color: c.color,
    maxHp: c.hp + (carry?.bonusHp ?? 0),
    hp: carry?.hp ?? c.hp + (carry?.bonusHp ?? 0),
    move: c.move + (carry?.bonusMove ?? 0),
    dmg: c.dmg + (carry?.bonusDmg ?? 0),
    armor: c.armor + (carry?.bonusArmor ?? 0),
    speed: c.speed, range: [...c.range], ability: c.ability,
    ap: 0, cooldown: 0, stunned: false, poison: 0,
    overwatch: false, guarding: false, boss: Boolean(c.boss),
    bonusHp: carry?.bonusHp ?? 0, bonusMove: carry?.bonusMove ?? 0,
    bonusDmg: carry?.bonusDmg ?? 0, bonusArmor: carry?.bonusArmor ?? 0,
    flash: 0,
  };
  unit.hp = Math.min(unit.hp, unit.maxHp);
  return unit;
}

export function newCampaign(seed) {
  return {
    seed, rng: makeRng(seed), levelIndex: 0, level: LEVELS[0], units: [],
    round: 1, queue: [], turnIndex: 0, activeId: null,
    phase: 'title', mode: 'move', hover: null, cursor: { x: 0, y: 0 },
    log: [], floaters: [], particles: [], projectiles: [], shake: 0,
    boonsTaken: [], cdReduction: 0, busy: false, frozenFx: false,
    stats: { kills: 0, shots: 0, hits: 0, crits: 0, healed: 0, heroesLost: 0 },
    carry: null, banner: null, forecastTargetId: null,
  };
}

export function alive(state, side = null) {
  return state.units.filter((u) => u.hp > 0 && (!side || u.side === side));
}
export function activeUnit(state) {
  return state.units.find((u) => u.id === state.activeId) ?? null;
}
export function log(state, text, cls = '') {
  state.log.push({ text, cls });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}
export function floater(state, x, y, text, color = '#ffd166', big = false) {
  state.floaters.push({ x, y, text, color, big, born: performance.now() });
}
export function burst(state, x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = state.rng.next() * Math.PI * 2;
    const speed = 0.6 + state.rng.next() * 2.4;
    state.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 1.2,
      color, born: performance.now(), life: 480 + state.rng.next() * 420,
      size: 2 + state.rng.next() * 3.5,
    });
  }
}

export function startLevel(state, levelIndex) {
  state.levelIndex = levelIndex;
  state.level = LEVELS[levelIndex];
  state.round = 1;
  state.units = [];
  state.floaters = [];
  state.particles = [];
  state.projectiles = [];
  state.mode = 'move';
  state.level.heroes.forEach(([x, y], i) => {
    const cls = HERO_ORDER[i];
    state.units.push(makeUnit(cls, x, y, state.carry?.[cls] ?? null));
  });
  for (const [cls, x, y] of state.level.foes) state.units.push(makeUnit(cls, x, y));
  state.phase = 'battle';
  log(state, `${state.level.name} — ${alive(state, 'foe').length} foes hold the east.`, 'gold');
  beginRound(state);
}

function initiativeOrder(state) {
  return alive(state)
    .slice()
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
}

export function beginRound(state) {
  state.queue = initiativeOrder(state);
  state.turnIndex = -1;
  advanceTurn(state);
}

// Move to the next living unit in initiative order, applying start-of-
// activation effects (poison, ember vents, shrines, stun) on the way.
export function advanceTurn(state) {
  if (state.phase !== 'battle') return;
  for (let guard = 0; guard < 64; guard++) {
    state.turnIndex += 1;
    if (state.turnIndex >= state.queue.length) {
      state.round += 1;
      log(state, `— Round ${state.round} —`, 'gold');
      state.queue = initiativeOrder(state);
      state.turnIndex = 0;
      if (!state.queue.length) return;
    }
    const unit = state.units.find((u) => u.id === state.queue[state.turnIndex]);
    if (!unit || unit.hp <= 0) continue;
    state.activeId = unit.id;
    state.mode = 'move';
    state.cursor = { x: unit.x, y: unit.y };
    unit.ap = 2;
    unit.overwatch = false;
    unit.guarding = false;
    if (unit.cooldown > 0) unit.cooldown -= 1;
    const terrain = terrainAt(state.level, unit.x, unit.y);
    if (unit.poison > 0) {
      unit.poison -= 1;
      hurt(state, unit, 3, 'tar poison');
      if (unit.hp <= 0) { if (checkEnd(state)) return; continue; }
    }
    if (terrain.hazard) {
      hurt(state, unit, terrain.hazard, 'the ember vent');
      if (unit.hp <= 0) { if (checkEnd(state)) return; continue; }
    }
    if (terrain.shrine && unit.hp < unit.maxHp) {
      const healed = Math.min(4, unit.maxHp - unit.hp);
      unit.hp += healed;
      floater(state, unit.x, unit.y, `+${healed}`, '#7bf1a8');
      log(state, `${unit.name} is mended by the wayshrine (+${healed}).`, 'good');
    }
    if (unit.stunned) {
      unit.stunned = false;
      unit.ap = 0;
      floater(state, unit.x, unit.y, 'STUNNED', '#ffd166', true);
      log(state, `${unit.name} is stunned and loses the activation.`, 'bad');
      continue;
    }
    return;
  }
}

export function effectiveRange(state, unit, ability = null) {
  const [min, max] = ability ? ability.range : unit.range;
  const highBonus = terrainAt(state.level, unit.x, unit.y).high && max > 1 ? 1 : 0;
  return [min, max + highBonus];
}

export function canTarget(state, attacker, target, ability = null) {
  if (!target || target.hp <= 0 || attacker.hp <= 0) return false;
  const kind = ability?.kind;
  if (kind === 'heal') {
    if (target.side !== attacker.side) return false;
  } else if (target.side === attacker.side) return false;
  const dist = manhattan(attacker.x, attacker.y, target.x, target.y);
  const [min, max] = effectiveRange(state, attacker, ability);
  if (dist < min || dist > max) return false;
  if (dist > 1 && !hasLineOfSight(state.level, attacker.x, attacker.y, target.x, target.y)) return false;
  return true;
}

export function targetsFor(state, unit, ability = null) {
  return alive(state).filter((t) => canTarget(state, unit, t, ability));
}

// The forecast panel and the actual roll share this one calculation, so the
// preview never lies: every modifier is named for the player.
export function forecast(state, attacker, target, ability = null) {
  const reasons = [];
  let hit = 85;
  const attackerTerrain = terrainAt(state.level, attacker.x, attacker.y);
  const targetTerrain = terrainAt(state.level, target.x, target.y);
  const pierce = ability?.kind === 'pierce';
  if (attackerTerrain.high) { hit += 15; reasons.push('high ground +15%'); }
  if (targetTerrain.cover && !pierce) { hit -= targetTerrain.cover; reasons.push(`${targetTerrain.name.toLowerCase()} cover −${targetTerrain.cover}%`); }
  if (pierce) { hit += 20; reasons.push('piercing shot +20%, ignores cover'); }
  if (isFlanked(state.units, attacker, target)) { hit += 15; reasons.push('flanking +15%'); }
  if (target.guarding) { hit -= 15; reasons.push('guarding −15%'); }
  const dist = manhattan(attacker.x, attacker.y, target.x, target.y);
  if (dist > 3 && !pierce) { hit -= (dist - 3) * 5; reasons.push(`long shot −${(dist - 3) * 5}%`); }
  hit = Math.max(5, Math.min(98, hit));
  const baseDmg = (ability ? ability.dmg : attacker.dmg) + (attackerTerrain.high ? 1 : 0);
  const armor = pierce ? 0 : target.armor + (target.guarding ? 2 : 0);
  const dmg = Math.max(1, baseDmg - armor);
  const critDmg = Math.max(1, Math.ceil(baseDmg * 1.6) - armor);
  return { hit, dmg, critDmg, critChance: 12, reasons, kills: dmg >= target.hp };
}

function hurt(state, unit, amount, source) {
  unit.hp = Math.max(0, unit.hp - amount);
  unit.flash = performance.now();
  floater(state, unit.x, unit.y, `−${amount}`, unit.side === 'hero' ? '#ff8fa3' : '#ffd166', amount >= 10);
  burst(state, unit.x, unit.y, unit.side === 'hero' ? '#ff3860' : '#ff8c42', 12);
  if (unit.hp <= 0) kill(state, unit, source);
}

function kill(state, unit, source) {
  unit.ap = 0;
  burst(state, unit.x, unit.y, unit.color, 30);
  floater(state, unit.x, unit.y, 'DOWN', '#ffffff', true);
  log(state, `${unit.name} falls to ${source}.`, unit.side === 'hero' ? 'bad' : 'good');
  if (unit.side === 'foe') state.stats.kills += 1;
  else state.stats.heroesLost += 1;
}

export function checkEnd(state) {
  if (state.phase !== 'battle') return true;
  if (alive(state, 'hero').length === 0) {
    state.phase = 'defeat';
    log(state, 'The company is broken. The ash keeps the field.', 'bad');
    return true;
  }
  if (alive(state, 'foe').length === 0) {
    // Carry heroes forward, mended a little by the road.
    state.carry = {};
    for (const hero of state.units.filter((u) => u.side === 'hero')) {
      const healed = hero.hp > 0 ? Math.min(hero.maxHp, hero.hp + Math.ceil(hero.maxHp * 0.5)) : Math.ceil(hero.maxHp * 0.5);
      state.carry[hero.cls] = {
        hp: healed, bonusHp: hero.bonusHp, bonusMove: hero.bonusMove,
        bonusDmg: hero.bonusDmg, bonusArmor: hero.bonusArmor,
      };
    }
    state.phase = state.levelIndex >= LEVELS.length - 1 ? 'victory' : 'boon';
    log(state, state.phase === 'victory' ? 'The Ember Warden falls. The grid cools.' : `${state.level.name} is clear!`, 'gold');
    return true;
  }
  return false;
}

// One attack roll. Returns a small event summary for sound/animation choices.
export function applyAttack(state, attacker, target, ability = null) {
  const fc = forecast(state, attacker, target, ability);
  attacker.ap -= 1;
  if (ability) attacker.cooldown = Math.max(1, ability.cd - (attacker.side === 'hero' ? state.cdReduction : 0));
  state.stats.shots += attacker.side === 'hero' ? 1 : 0;
  const ranged = manhattan(attacker.x, attacker.y, target.x, target.y) > 1;
  state.projectiles.push({
    x1: attacker.x, y1: attacker.y, x2: target.x, y2: target.y,
    color: attacker.color, born: performance.now(), ranged,
  });
  const label = ability ? ability.name : attacker.range[1] > 1 ? 'shoots' : 'strikes';
  if (!state.rng.chance(fc.hit)) {
    floater(state, target.x, target.y, 'MISS', '#c9b299', true);
    const why = fc.reasons.length ? ` (${fc.reasons.join(', ')})` : '';
    log(state, `${attacker.name} ${label} ${target.name} — miss at ${fc.hit}%${why}.`, attacker.side === 'hero' ? 'bad' : 'good');
    return { hit: false, ranged };
  }
  const crit = state.rng.chance(fc.critChance);
  const dmg = crit ? fc.critDmg : fc.dmg;
  if (attacker.side === 'hero') { state.stats.hits += 1; if (crit) state.stats.crits += 1; }
  if (crit) floater(state, target.x, target.y, 'CRIT!', '#ffffff', true);
  log(state, `${attacker.name} ${label} ${target.name} for ${dmg}${crit ? ' (critical)' : ''}.`, attacker.side === 'hero' ? 'good' : 'bad');
  hurt(state, target, dmg, attacker.name);
  if (target.hp > 0 && ability?.kind === 'stun') {
    target.stunned = true;
    floater(state, target.x, target.y, 'STUNNED', '#ffd166', true);
    log(state, `${target.name} is stunned!`, 'gold');
  }
  if (target.hp > 0 && ability?.kind === 'poison') {
    target.poison = 2;
    floater(state, target.x, target.y, 'POISONED', '#b8e356', true);
    log(state, `${target.name} is coated in burning tar.`, 'bad');
  }
  state.shake = Math.max(state.shake, crit ? 7 : 4);
  checkEnd(state);
  return { hit: true, crit, ranged, killed: target.hp <= 0 };
}

export function applyBlast(state, attacker, cx, cy) {
  const ability = attacker.ability;
  attacker.ap -= 1;
  attacker.cooldown = Math.max(1, ability.cd - state.cdReduction);
  state.shake = 9;
  burst(state, cx, cy, '#ff8c42', 42);
  burst(state, cx, cy, '#ffd166', 24);
  floater(state, cx, cy, 'CINDER BLAST', '#ff9f6e', true);
  const victims = alive(state).filter((u) => Math.abs(u.x - cx) <= 1 && Math.abs(u.y - cy) <= 1);
  log(state, `${attacker.name} looses a Cinder Blast — ${victims.length} caught in the fire.`, 'gold');
  for (const victim of victims) {
    const dmg = Math.max(1, ability.dmg - victim.armor);
    hurt(state, victim, dmg, 'the Cinder Blast');
  }
  checkEnd(state);
  return { victims: victims.length };
}

export function applyHeal(state, healer, target) {
  const ability = healer.ability;
  healer.ap -= 1;
  healer.cooldown = Math.max(1, ability.cd - (healer.side === 'hero' ? state.cdReduction : 0));
  const healed = Math.min(ability.dmg, target.maxHp - target.hp);
  target.hp += healed;
  if (healer.side === 'hero') state.stats.healed += healed;
  floater(state, target.x, target.y, `+${healed}`, '#7bf1a8', true);
  burst(state, target.x, target.y, '#7bf1a8', 14);
  log(state, `${healer.name} mends ${target.name} for ${healed}.`, healer.side === 'hero' ? 'good' : 'bad');
  return { healed };
}

export function applySummon(state, warden) {
  warden.ap -= 1;
  warden.cooldown = warden.ability.cd;
  const spots = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]
    .map(([dx, dy]) => ({ x: warden.x + dx, y: warden.y + dy }))
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x < 11 && p.y < 8
      && !terrainAt(state.level, p.x, p.y).blocks && !unitAt(state.units, p.x, p.y));
  if (!spots.length) { log(state, 'The Warden calls, but the ash has no room to answer.', 'good'); return null; }
  const skitter = makeUnit('skitter', spots[0].x, spots[0].y);
  state.units.push(skitter);
  burst(state, skitter.x, skitter.y, '#f15bb5', 26);
  floater(state, skitter.x, skitter.y, 'SKITTER!', '#f15bb5', true);
  log(state, 'The Ember Warden calls a Skitter from the ash!', 'bad');
  return skitter;
}

// Moving spends 1 AP and walks the Dijkstra path; overwatching foes with a
// clear shot interrupt the move with a reaction attack.
export function applyMove(state, unit, entry) {
  unit.ap -= 1;
  unit.path = entry.path.slice(1);
  unit.x = entry.x;
  unit.y = entry.y;
  const terrain = terrainAt(state.level, unit.x, unit.y);
  log(state, `${unit.name} moves to ${terrain.name.toLowerCase()}.`);
  const reactions = [];
  for (const foe of alive(state, unit.side === 'hero' ? 'foe' : 'hero')) {
    if (!foe.overwatch || unit.hp <= 0) continue;
    if (canTarget(state, foe, unit)) {
      foe.overwatch = false;
      log(state, `${foe.name}'s overwatch triggers!`, 'gold');
      reactions.push(applyAttack(state, foe, unit));
      foe.ap += 1; // reaction shots do not spend the watcher's next activation
    }
  }
  return reactions;
}

export function applyGuard(state, unit) {
  unit.ap = 0;
  unit.guarding = true;
  floater(state, unit.x, unit.y, 'GUARDING', '#8ecbff');
  log(state, `${unit.name} guards (−15% to be hit, +2 armor).`);
}

export function applyOverwatch(state, unit) {
  unit.ap = 0;
  unit.overwatch = true;
  floater(state, unit.x, unit.y, 'OVERWATCH', '#ffd166');
  log(state, `${unit.name} watches for movement — reaction shot ready.`, 'gold');
}

export function applyBoon(state, boonId) {
  state.boonsTaken.push(boonId);
  if (boonId === 'focus') state.cdReduction += 1;
  if (state.carry) {
    for (const carry of Object.values(state.carry)) {
      if (boonId === 'plating') { carry.bonusHp += 6; carry.hp += 6; }
      if (boonId === 'boots') carry.bonusMove += 1;
      if (boonId === 'edge') carry.bonusDmg += 2;
      if (boonId === 'ward') carry.bonusArmor += 1;
    }
  }
  const boon = BOONS.find((b) => b.id === boonId);
  log(state, `Boon taken: ${boon?.name ?? boonId}.`, 'gold');
}

export function boonChoices(state) {
  const pool = BOONS.filter((b) => b.id !== 'focus' || state.cdReduction === 0);
  const picks = [];
  const copy = [...pool];
  while (picks.length < 3 && copy.length) {
    picks.push(copy.splice(Math.floor(state.rng.next() * copy.length), 1)[0]);
  }
  return picks;
}

// --- Ashen host AI -----------------------------------------------------------
// One decision per call so the UI can animate between steps. Priorities:
// mend the wounded, summon, use a telling ability, take the best shot, else
// move to a tile that grants cover/high ground and a shot next, else guard.
export function aiStep(state, unit) {
  if (unit.hp <= 0 || unit.ap <= 0 || state.phase !== 'battle') return { type: 'done' };
  const ability = unit.ability;
  const heroes = alive(state, 'hero');
  if (!heroes.length) return { type: 'done' };

  if (ability.kind === 'heal' && unit.cooldown === 0) {
    const wounded = targetsFor(state, unit, ability)
      .filter((t) => t.hp <= t.maxHp * 0.6)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) return { type: 'heal', target: wounded, result: applyHeal(state, unit, wounded) };
  }
  if (ability.kind === 'summon' && unit.cooldown === 0 && alive(state, 'foe').length < 8) {
    return { type: 'summon', result: applySummon(state, unit) };
  }
  if ((ability.kind === 'stun' || ability.kind === 'poison' || ability.kind === 'pierce') && unit.cooldown === 0) {
    const targets = targetsFor(state, unit, ability)
      .filter((t) => ability.kind !== 'poison' || t.poison === 0)
      .sort((a, b) => forecast(state, unit, b, ability).hit - forecast(state, unit, a, ability).hit);
    if (targets.length && forecast(state, unit, targets[0], ability).hit >= 50) {
      return { type: 'ability', target: targets[0], result: applyAttack(state, unit, targets[0], ability) };
    }
  }
  const shots = targetsFor(state, unit)
    .map((t) => ({ t, fc: forecast(state, unit, t) }))
    .sort((a, b) => scoreShot(b) - scoreShot(a));
  if (shots.length && (shots[0].fc.hit >= 55 || unit.ap === 1)) {
    return { type: 'attack', target: shots[0].t, result: applyAttack(state, unit, shots[0].t) };
  }

  // Move: score every reachable tile by what it enables next. The distance
  // field routes around ruined walls; Manhattan alone would press into them.
  const reach = reachableTiles(state.level, state.units, unit);
  const field = distanceField(state.level, heroes);
  let best = null;
  for (const entry of reach.values()) {
    if (entry.cost === 0) continue;
    const terrain = terrainAt(state.level, entry.x, entry.y);
    let score = terrain.cover * 0.35 + (terrain.high ? 14 : 0) + (terrain.shrine ? 8 : 0) - (terrain.hazard ? 26 : 0);
    let nearest = 99;
    for (const hero of heroes) {
      const dist = manhattan(entry.x, entry.y, hero.x, hero.y);
      nearest = Math.min(nearest, dist);
      const [min, max] = unit.range;
      const maxHere = max + (terrain.high && max > 1 ? 1 : 0);
      if (dist >= min && dist <= maxHere && (dist === 1 || hasLineOfSight(state.level, entry.x, entry.y, hero.x, hero.y))) {
        score += 42 - hero.hp * 0.25; // a shot next action, preferring the frail
      }
    }
    const preferred = unit.range[1] > 1 ? 3 : 1;
    score -= Math.abs(nearest - preferred) * 7;
    score -= (field.get(key(entry.x, entry.y)) ?? 40) * 3.5;
    if (unit.cls === 'skitter') score -= nearest * 2; // skitters dive the back line
    if (!best || score > best.score) best = { entry, score };
  }
  const currentNearest = Math.min(...heroes.map((h) => manhattan(unit.x, unit.y, h.x, h.y)));
  if (best && (best.score > 6 || currentNearest > unit.range[1])) {
    return { type: 'move', result: applyMove(state, unit, best.entry) };
  }
  if (unit.range[1] > 1 && shots.length === 0) {
    applyOverwatch(state, unit);
    return { type: 'overwatch' };
  }
  applyGuard(state, unit);
  return { type: 'guard' };
}

function scoreShot({ t, fc }) {
  let score = fc.hit + fc.dmg * 2;
  if (fc.kills) score += 90;
  if (t.cls === 'mender' || t.cls === 'ranger') score += 16;
  score += (1 - t.hp / t.maxHp) * 22;
  return score;
}

export function reachableFor(state, unit) {
  return reachableTiles(state.level, state.units, unit);
}
export { key };
