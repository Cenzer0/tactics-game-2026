// render.js — draws the battlefield on canvas (terrain, range overlays that
// never hide the board, units, projectiles, particles, floating combat text)
// and syncs the DOM HUD: turn order, unit card, damage forecast, actions, log.

import { GRID_W, GRID_H, TILE, TERRAIN } from './data.js';
import { drawTerrainTile, drawUnit, roundRect } from './art.js';
import { manhattan, terrainAt, tilesInRange, unitAt } from './board.js';
import { activeUnit, alive, canTarget, effectiveRange, forecast, reachableFor, targetsFor } from './engine.js';

export function renderBoard(ctx, state, time) {
  const W = GRID_W * TILE;
  const H = GRID_H * TILE;
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    state.shake *= 0.82;
  }
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) drawTerrainTile(ctx, state.level.map[y][x], x, y, TILE, time);
  }
  const active = activeUnit(state);
  if (state.phase === 'battle' && active && active.side === 'hero' && !state.busy) {
    drawRangeOverlays(ctx, state, active, time);
  }
  if (state.showThreat) drawThreatOverlay(ctx, state);
  drawHoverAndCursor(ctx, state, time);
  // Units sorted by row so southern units overlap northern ones naturally.
  const units = alive(state).slice().sort((a, b) => a.py - b.py);
  for (const unit of units) {
    unit.px += (unit.x - unit.px) * 0.22;
    unit.py += (unit.y - unit.py) * 0.22;
    if (Math.abs(unit.x - unit.px) < 0.01) unit.px = unit.x;
    if (Math.abs(unit.y - unit.py) < 0.01) unit.py = unit.y;
    const isActive = active && unit.id === active.id;
    if (isActive) drawActivePulse(ctx, unit, time);
    drawUnit(ctx, unit, (unit.px + 0.5) * TILE, (unit.py + 0.52) * TILE, TILE, time, {
      active: isActive,
      dimmed: state.phase === 'battle' && state.queue.indexOf(unit.id) < state.turnIndex && !isActive,
    });
  }
  drawProjectiles(ctx, state, time);
  drawParticles(ctx, state);
  drawFloaters(ctx, state);
  ctx.restore();
  drawVignette(ctx, W, H);
}

function tileRect(ctx, x, y, inset = 3) {
  roundRect(ctx, x * TILE + inset, y * TILE + inset, TILE - inset * 2, TILE - inset * 2, 9);
}

function drawRangeOverlays(ctx, state, active, time) {
  if (active.ap <= 0) return;
  if (state.mode === 'move') {
    const reach = reachableFor(state, active);
    for (const entry of reach.values()) {
      if (entry.cost === 0) continue;
      ctx.fillStyle = 'rgba(76,201,240,0.22)';
      tileRect(ctx, entry.x, entry.y);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,230,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(230,250,255,0.95)';
      ctx.font = '900 13px Trebuchet MS, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(String(entry.cost), (entry.x + 1) * TILE - 7, entry.y * TILE + 6);
    }
    // Path preview to the hovered destination.
    if (state.hover) {
      const entry = reach.get(`${state.hover.x},${state.hover.y}`);
      if (entry && entry.path.length > 1) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.setLineDash([2, 9]);
        ctx.lineCap = 'round';
        ctx.beginPath();
        entry.path.forEach((p, i) => {
          const px = (p.x + 0.5) * TILE;
          const py = (p.y + 0.5) * TILE;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  } else if (state.mode === 'attack' || state.mode === 'ability') {
    const ability = state.mode === 'ability' ? active.ability : null;
    const [min, max] = effectiveRange(state, active, ability);
    const healMode = ability?.kind === 'heal';
    for (const tile of tilesInRange(active.x, active.y, min, max)) {
      if (tile.x === active.x && tile.y === active.y && !healMode) continue;
      ctx.fillStyle = healMode ? 'rgba(123,241,168,0.18)' : 'rgba(255,56,96,0.12)';
      tileRect(ctx, tile.x, tile.y, 5);
      ctx.fill();
    }
    if (ability?.kind === 'blast' && state.hover) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = state.hover.x + dx;
          const y = state.hover.y + dy;
          if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) continue;
          ctx.fillStyle = 'rgba(255,140,66,0.4)';
          tileRect(ctx, x, y, 2);
          ctx.fill();
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
      }
    }
    const targets = ability?.kind === 'blast' ? [] : targetsFor(state, active, ability);
    for (const target of targets) {
      const pulse = 1 + Math.sin(time / 180) * 0.06;
      ctx.strokeStyle = healMode ? '#7bf1a8' : '#ff3860';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.ellipse((target.x + 0.5) * TILE, (target.y + 0.55) * TILE, 27 * pulse, 12 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Corner brackets read as a target lock even at thumbnail size.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      const cx = (target.x + 0.5) * TILE;
      const cy = (target.y + 0.5) * TILE;
      const r = 29;
      const len = 11;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * r, cy + sy * r - sy * len);
        ctx.lineTo(cx + sx * r, cy + sy * r);
        ctx.lineTo(cx + sx * r - sx * len, cy + sy * r);
        ctx.stroke();
      }
    }
  }
}

function drawThreatOverlay(ctx, state) {
  const threatened = new Set();
  for (const foe of alive(state, 'foe')) {
    for (const entry of reachableFor(state, foe).values()) {
      for (const tile of tilesInRange(entry.x, entry.y, foe.range[0], foe.range[1])) {
        threatened.add(`${tile.x},${tile.y}`);
      }
    }
  }
  ctx.fillStyle = 'rgba(255,56,96,0.85)';
  for (const k of threatened) {
    const [x, y] = k.split(',').map(Number);
    ctx.beginPath();
    ctx.arc((x + 0.5) * TILE, (y + 0.5) * TILE, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHoverAndCursor(ctx, state, time) {
  if (state.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    tileRect(ctx, state.hover.x, state.hover.y, 1.5);
    ctx.stroke();
  }
  if (state.keyboardMode && state.cursor) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -time / 60;
    tileRect(ctx, state.cursor.x, state.cursor.y, 6);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawActivePulse(ctx, unit, time) {
  const cx = (unit.px + 0.5) * TILE;
  const cy = (unit.py + 0.55) * TILE;
  const pulse = 1 + Math.sin(time / 240) * 0.08;
  ctx.strokeStyle = unit.side === 'hero' ? '#ffd166' : '#ff8fa3';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 30 * pulse, 13.5 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Bouncing chevron over the active unit: whose turn it is, at a glance.
  const bobY = Math.sin(time / 200) * 4;
  ctx.fillStyle = unit.side === 'hero' ? '#ffd166' : '#ff8fa3';
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy - TILE * 0.78 + bobY);
  ctx.lineTo(cx + 11, cy - TILE * 0.78 + bobY);
  ctx.lineTo(cx, cy - TILE * 0.78 + 13 + bobY);
  ctx.closePath();
  ctx.fill();
}

function drawProjectiles(ctx, state) {
  const now = performance.now();
  state.projectiles = state.projectiles.filter((p) => state.frozenFx || now - p.born < 340);
  for (const p of state.projectiles) {
    const t = state.frozenFx ? 0.62 : Math.min(1, (now - p.born) / 300);
    const x1 = (p.x1 + 0.5) * TILE;
    const y1 = (p.y1 + 0.42) * TILE;
    const x2 = (p.x2 + 0.5) * TILE;
    const y2 = (p.y2 + 0.42) * TILE;
    const arc = p.ranged ? Math.sin(t * Math.PI) * -26 : 0;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t + arc;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1 + (x2 - x1) * Math.max(0, t - 0.22), y1 + (y2 - y1) * Math.max(0, t - 0.22) + (p.ranged ? Math.sin(Math.max(0, t - 0.22) * Math.PI) * -26 : 0));
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, state) {
  const now = performance.now();
  state.particles = state.particles.filter((p) => state.frozenFx || now - p.born < p.life);
  for (const p of state.particles) {
    const age = state.frozenFx ? 0.45 : (now - p.born) / p.life;
    const x = (p.x + 0.5) * TILE + p.vx * age * 46;
    const y = (p.y + 0.45) * TILE + p.vy * age * 46 + age * age * 30;
    ctx.globalAlpha = Math.max(0, 1 - age);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x, y, p.size * (1 - age * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  const now = performance.now();
  state.floaters = state.floaters.filter((f) => state.frozenFx || now - f.born < 1300);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of state.floaters) {
    const age = state.frozenFx ? 0.3 : (now - f.born) / 1300;
    const x = (f.x + 0.5) * TILE;
    const y = (f.y + 0.18) * TILE - age * 42;
    ctx.globalAlpha = age < 0.75 ? 1 : 1 - (age - 0.75) / 0.25;
    ctx.font = `900 ${f.big ? 25 : 19}px Trebuchet MS, sans-serif`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(16,9,5,0.9)';
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
}

function drawVignette(ctx, W, H) {
  const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(10,5,2,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

// --- DOM HUD -----------------------------------------------------------------

export function renderHud(state, els) {
  const active = activeUnit(state);
  const foes = alive(state, 'foe');
  const heroes = alive(state, 'hero');
  els.mission.textContent = state.level.name;
  els.topStats.innerHTML = `
    <span class="stat-chip">Battlefield <b>${state.levelIndex + 1} / 3</b></span>
    <span class="stat-chip">Round <b>${state.round}</b></span>
    <span class="stat-chip foes">Foes left <b>${foes.length}</b></span>
    <span class="stat-chip">Company HP <b>${heroes.reduce((s, u) => s + u.hp, 0)}</b></span>`;
  els.objective.innerHTML = `<b>OBJECTIVE</b>${state.level.objective}`;

  const shortName = { husk: 'Husk', spitter: 'Spitter', skitter: 'Skitter', acolyte: 'Acolyte', warden: 'Warden' };
  els.turnQueue.innerHTML = state.queue
    .map((id) => state.units.find((u) => u.id === id))
    .filter((u) => u && u.hp > 0)
    .map((u) => {
      const idx = state.queue.indexOf(u.id);
      const cls = ['queue-chip', u.side, u.id === state.activeId ? 'active' : '', idx < state.turnIndex ? 'done' : ''].join(' ');
      const hp = idx < state.turnIndex ? '' : `<span class="qhp">${u.hp}♥</span>`;
      return `<span class="${cls}"><span class="dot" style="background:${u.color}">${u.glyph}</span>${shortName[u.cls] ?? u.name}${hp}</span>`;
    })
    .join('');

  const hoverUnit = state.hover ? unitAt(state.units, state.hover.x, state.hover.y) : null;
  const shown = hoverUnit ?? active;
  els.unitCard.innerHTML = shown ? unitCardHtml(state, shown, active) : '<div class="u-blurb">No unit selected.</div>';
  els.forecast.innerHTML = forecastHtml(state, active);
  els.forecast.classList.toggle('empty', !forecastHtml(state, active).includes('f-big'));
  els.actions.innerHTML = actionsHtml(state, active);
  els.log.innerHTML = state.log.slice(-6).map((entry) => `<div class="${entry.cls}">${entry.text}</div>`).join('');
}

function unitCardHtml(state, unit, active) {
  const frac = Math.max(0, Math.round((unit.hp / unit.maxHp) * 100));
  const barColor = unit.side === 'hero' ? (frac > 35 ? '#52e88a' : '#ffb35c') : '#ff5d7e';
  const tags = [
    unit.stunned ? '<span class="status-tag bad">STUNNED</span>' : '',
    unit.poison > 0 ? `<span class="status-tag bad">POISON ${unit.poison}</span>` : '',
    unit.overwatch ? '<span class="status-tag">OVERWATCH</span>' : '',
    unit.guarding ? '<span class="status-tag">GUARDING</span>' : '',
    unit.cooldown > 0 ? `<span class="status-tag">${unit.ability.name} in ${unit.cooldown}</span>` : '',
  ].join('');
  const apPips = unit.id === active?.id
    ? `<div class="ap">${[0, 1].map((i) => `<span class="ap-pip ${i < unit.ap ? 'full' : ''}"></span>`).join('')}</div>`
    : '';
  const terrain = terrainAt(state.level, unit.x, unit.y);
  return `
    <div class="u-head">
      <span class="u-dot" style="background:${unit.color}">${unit.glyph}</span>
      <div><div class="u-name">${unit.name}${unit.id === active?.id ? ' ▸ acting' : ''}</div>
      <div class="u-class">${unit.className} · on ${terrain.name}</div></div>
      ${apPips}
    </div>
    <div class="hpbar"><div style="width:${frac}%;background:${barColor}"></div><span>${unit.hp} / ${unit.maxHp} HP</span></div>
    <div class="u-stats">
      <span>Move <b>${unit.move}</b></span><span>Range <b>${unit.range[0]}–${unit.range[1]}</b></span>
      <span>Damage <b>${unit.dmg}</b></span><span>Armor <b>${unit.armor}</b></span>
      <span>Speed <b>${unit.speed}</b></span>
    </div>
    <div class="u-blurb"><b style="color:var(--gold)">${unit.ability.name}:</b> ${unit.ability.text} ${tags}</div>`;
}

function forecastHtml(state, active) {
  if (!active || active.side !== 'hero' || state.phase !== 'battle') {
    return active && active.side === 'foe'
      ? `<div class="f-title">ENEMY ACTIVATION</div><div class="f-big">${active.name} is moving…</div><div class="why">Watch the log — every miss names its reason.</div>`
      : '<div class="f-title">FORECAST</div><div class="why">Hover a foe in range to preview the shot before you commit.</div>';
  }
  const hoverUnit = state.hover ? unitAt(state.units, state.hover.x, state.hover.y) : null;
  const ability = state.mode === 'ability' ? active.ability : null;
  if (ability?.kind === 'blast' && state.hover) {
    const victims = alive(state).filter((u) => Math.abs(u.x - state.hover.x) <= 1 && Math.abs(u.y - state.hover.y) <= 1);
    const names = victims.map((u) => `${u.name} −${Math.max(1, ability.dmg - u.armor)}`).join(' · ') || 'nobody in the fire';
    return `<div class="f-title">CINDER BLAST PREVIEW</div><div class="f-big">3×3 · ${ability.dmg} fire damage</div><div class="why">${names}. Friendly fire is real.</div>`;
  }
  if (hoverUnit && ability?.kind === 'heal' && canTarget(state, active, hoverUnit, ability)) {
    return `<div class="f-title">MEND PREVIEW</div><div class="f-big">+${Math.min(ability.dmg, hoverUnit.maxHp - hoverUnit.hp)} HP to ${hoverUnit.name}</div><div class="why">Costs 1 AP · recharges in ${Math.max(1, ability.cd - state.cdReduction)} rounds.</div>`;
  }
  if (hoverUnit && hoverUnit.side === 'foe' && canTarget(state, active, hoverUnit, ability)) {
    const fc = forecast(state, active, hoverUnit, ability);
    const why = fc.reasons.length ? fc.reasons.join(' · ') : 'clean shot, no modifiers';
    return `<div class="f-title">${ability ? ability.name.toUpperCase() : 'ATTACK'} FORECAST → ${hoverUnit.name.toUpperCase()}</div>
      <div class="f-big">${fc.hit}% to hit · ${fc.dmg} dmg${fc.kills ? ' · <span style="color:#ff8fa3">LETHAL</span>' : ''}</div>
      <div class="why">${why} · crit ${fc.critChance}% for ${fc.critDmg} · foe has ${hoverUnit.hp} HP, armor ${hoverUnit.armor}</div>`;
  }
  if (hoverUnit && hoverUnit.side === 'foe') {
    const dist = manhattan(active.x, active.y, hoverUnit.x, hoverUnit.y);
    const [min, max] = effectiveRange(state, active, ability);
    const reason = dist < min ? `too close — ${active.name} needs range ${min}+` : dist > max ? `out of range (${dist} tiles, max ${max})` : 'no line of sight — a ruined wall blocks the shot';
    return `<div class="f-title">NO SHOT</div><div class="f-big">${hoverUnit.name}: ${reason}</div><div class="why">Move first (blue tiles), then strike with your second AP.</div>`;
  }
  if (state.hover) {
    const code = state.level.map[state.hover.y][state.hover.x];
    const terrain = TERRAIN[code];
    return `<div class="f-title">${terrain.name.toUpperCase()}</div><div class="f-big">${terrain.blocks ? 'Impassable' : `Move cost ${terrain.moveCost}`}${terrain.cover ? ` · cover −${terrain.cover}%` : ''}</div><div class="why">${terrain.note}</div>`;
  }
  const modeTip = {
    move: 'Blue tiles are reachable — the number is the terrain cost. Click to move (1 AP).',
    attack: 'Red tiles are your range. Click a bracketed foe to strike (1 AP).',
    ability: `${active.ability.name}: ${active.ability.text}`,
  }[state.mode];
  return `<div class="f-title">${active.name.toUpperCase()} TO ACT · ${active.ap} AP</div><div class="why">${modeTip}</div>`;
}

function actionsHtml(state, active) {
  const heroTurn = state.phase === 'battle' && active && active.side === 'hero' && !state.busy && active.ap > 0;
  const attackTargets = heroTurn ? targetsFor(state, active).length : 0;
  const ability = active?.ability;
  const abilityReady = heroTurn && active.cooldown === 0;
  const abilityTargets = abilityReady && ability.kind !== 'blast' && ability.kind !== 'summon'
    ? targetsFor(state, active, ability).length : 0;
  const abilityUsable = abilityReady && (ability.kind === 'blast' || abilityTargets > 0);
  return `
    <button class="act-btn ${state.mode === 'attack' ? 'armed' : ''}" data-action="attack" ${heroTurn && attackTargets ? '' : 'disabled'}>
      ⚔ Attack <small>1 · ${attackTargets} target${attackTargets === 1 ? '' : 's'} in range</small></button>
    <button class="act-btn ${state.mode === 'ability' ? 'armed' : ''}" data-action="ability" ${abilityUsable ? '' : 'disabled'}>
      ✦ ${ability ? ability.name : 'Ability'} <small>2 · ${active && active.cooldown > 0 ? `ready in ${active.cooldown}` : ability ? ability.text : ''}</small></button>
    <button class="act-btn" data-action="overwatch" ${heroTurn && active.range[1] > 1 ? '' : 'disabled'}>
      ◎ Overwatch <small>3 · reaction shot at movers</small></button>
    <button class="act-btn" data-action="guard" ${heroTurn ? '' : 'disabled'}>
      ⛨ Guard <small>4 · −15% to be hit, +2 armor</small></button>
    <button class="act-btn end" data-action="end" ${state.phase === 'battle' && active && active.side === 'hero' && !state.busy ? '' : 'disabled'}>
      End activation ▸ <small>Space · next in turn order</small></button>`;
}
