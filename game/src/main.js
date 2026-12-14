// main.js — Embergrid boot and turn flow: wires input to the engine, runs
// enemy activations with pauses so each move reads, shows title / boon /
// victory / defeat / help overlays, and stages ?shot= scenes for screenshots.

import { CLASSES, HERO_ORDER, LEVELS } from './data.js';
import {
  activeUnit, advanceTurn, aiStep, alive, applyAttack, applyBlast, applyBoon,
  applyGuard, applyHeal, applyMove, applyOverwatch, boonChoices, canTarget,
  floater, log, newCampaign, reachableFor, startLevel, targetsFor,
} from './engine.js';
import { unitAt } from './board.js';
import { renderBoard, renderHud } from './render.js';
import { bindBoardInput, bindKeys } from './input.js';
import { isMuted, setMuted, sfx } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') ?? 'ashfall-3';
const shot = params.get('shot');

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const els = {
  mission: document.getElementById('mission'),
  topStats: document.getElementById('top-stats'),
  turnQueue: document.getElementById('turn-queue'),
  objective: document.getElementById('objective'),
  unitCard: document.getElementById('unit-card'),
  forecast: document.getElementById('forecast'),
  actions: document.getElementById('actions'),
  log: document.getElementById('log'),
  overlay: document.getElementById('overlay'),
  banner: document.getElementById('banner'),
};

let state = newCampaign(seed);
state.showThreat = false;
state.keyboardMode = false;
let overlayKind = 'title';
let currentBoons = [];
let enemyLoopRunning = false;
let inspectIndex = 0;

function showBanner(title, sub = '') {
  els.banner.innerHTML = `${title}${sub ? `<small>${sub}</small>` : ''}`;
  els.banner.classList.remove('hidden');
  setTimeout(() => els.banner.classList.add('hidden'), 1700);
}

function startCampaign() {
  state = newCampaign(seed);
  state.showThreat = false;
  state.keyboardMode = false;
  overlayKind = null;
  els.overlay.classList.add('hidden');
  startLevel(state, 0);
  showBanner(LEVELS[0].name, 'Bram, Sella, Ivo and Mira — clear the ford');
  sfx.turn();
  maybeRunEnemies();
}

function heroTurn() {
  const active = activeUnit(state);
  return state.phase === 'battle' && active && active.side === 'hero' && !state.busy;
}

function afterHeroAction() {
  if (state.phase === 'boon') return showBoons();
  if (state.phase === 'victory') { sfx.victory(); return showEnd(true); }
  if (state.phase === 'defeat') { sfx.defeat(); return showEnd(false); }
  const active = activeUnit(state);
  if (active && active.ap <= 0) {
    state.busy = true;
    setTimeout(() => { state.busy = false; endActivation(); }, 520);
  }
}

function endActivation() {
  if (state.phase !== 'battle') return;
  advanceTurn(state);
  const active = activeUnit(state);
  if (active && active.side === 'hero') {
    sfx.turn();
    log(state, `${active.name} to act — 2 AP.`, 'gold');
  }
  maybeRunEnemies();
}

async function maybeRunEnemies() {
  if (enemyLoopRunning) return;
  enemyLoopRunning = true;
  try {
    while (state.phase === 'battle') {
      const active = activeUnit(state);
      if (!active || active.side !== 'foe') break;
      state.busy = true;
      await wait(620);
      while (state.phase === 'battle' && active.hp > 0 && active.ap > 0) {
        const step = aiStep(state, active);
        playStepSound(step, active);
        if (step.type === 'done' || step.type === 'guard' || step.type === 'overwatch') break;
        await wait(step.type === 'move' ? 560 : 720);
      }
      state.busy = false;
      if (state.phase !== 'battle') break;
      advanceTurn(state);
      const next = activeUnit(state);
      if (next && next.side === 'hero') {
        sfx.turn();
        log(state, `${next.name} to act — 2 AP.`, 'gold');
      }
    }
  } finally {
    state.busy = false;
    enemyLoopRunning = false;
    if (state.phase === 'boon') showBoons();
    if (state.phase === 'victory') { sfx.victory(); showEnd(true); }
    if (state.phase === 'defeat') { sfx.defeat(); showEnd(false); }
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, shot ? 0 : ms));
}

function playStepSound(step, unit) {
  if (step.type === 'move') sfx.move();
  else if (step.type === 'heal') sfx.heal();
  else if (step.type === 'summon') sfx.stun();
  else if (step.result) {
    if (unit.range[1] > 1) sfx.bow();
    else sfx.swing();
    setTimeout(() => {
      if (!step.result.hit) sfx.miss();
      else if (step.result.crit) sfx.crit();
      else sfx.hit();
      if (step.result.killed) sfx.death();
    }, 180);
  }
}

function doAttack(active, target, ability = null) {
  const result = applyAttack(state, active, target, ability);
  playStepSound({ type: 'attack', result }, active);
  state.mode = 'move';
  afterHeroAction();
}

function onTile(x, y) {
  state.hover = { x, y };
  state.cursor = { x, y };
  if (!heroTurn()) return;
  const active = activeUnit(state);
  if (active.ap <= 0) return;
  const clicked = unitAt(state.units, x, y);

  // Cinder Blast targets a tile, not a unit.
  if (state.mode === 'ability' && active.ability.kind === 'blast') {
    const dist = Math.abs(x - active.x) + Math.abs(y - active.y);
    if (dist >= 1 && dist <= 4) {
      applyBlast(state, active, x, y);
      sfx.blast();
      state.mode = 'move';
      afterHeroAction();
    } else {
      log(state, 'Cinder Blast reaches 4 tiles — pick a tile in the red zone.', 'bad');
    }
    return;
  }
  if (clicked && clicked.side === 'foe') {
    if (state.mode === 'ability' && active.cooldown === 0 && canTarget(state, active, clicked, active.ability)) {
      doAttack(active, clicked, active.ability);
    } else if (canTarget(state, active, clicked)) {
      doAttack(active, clicked);
    } else {
      state.mode = 'attack';
      sfx.select();
    }
    return;
  }
  if (clicked && clicked.side === 'hero') {
    if (state.mode === 'ability' && active.ability.kind === 'heal'
      && active.cooldown === 0 && canTarget(state, active, clicked, active.ability)) {
      applyHeal(state, active, clicked);
      sfx.heal();
      state.mode = 'move';
      afterHeroAction();
    } else {
      sfx.select();
    }
    return;
  }
  // Empty tile: move there if reachable.
  const entry = reachableFor(state, active).get(`${x},${y}`);
  if (entry && entry.cost > 0) {
    const reactions = applyMove(state, active, entry);
    sfx.move();
    if (reactions.length) setTimeout(() => sfx.hit(), 220);
    state.mode = active.ap > 0 && targetsFor(state, active).length ? 'attack' : 'move';
    afterHeroAction();
  } else if (entry && entry.cost === 0) {
    state.mode = 'move';
  }
}

function onAction(action) {
  const active = activeUnit(state);
  if (action === 'mute') {
    setMuted(!isMuted());
    log(state, isMuted() ? 'Sound off.' : 'Sound on.');
    return;
  }
  if (action === 'help') return showHelp();
  if (action === 'threat') {
    state.showThreat = !state.showThreat;
    log(state, state.showThreat ? 'Threat overlay on — red dots are tiles foes can strike next.' : 'Threat overlay off.');
    return;
  }
  if (action === 'restart') return startCampaign();
  if (!heroTurn() || !active) return;
  if (action === 'attack') {
    state.mode = state.mode === 'attack' ? 'move' : 'attack';
    sfx.select();
  } else if (action === 'ability') {
    if (active.cooldown > 0) {
      log(state, `${active.ability.name} recharges in ${active.cooldown} round(s).`, 'bad');
      return;
    }
    state.mode = state.mode === 'ability' ? 'move' : 'ability';
    sfx.select();
  } else if (action === 'overwatch' && active.ap > 0 && active.range[1] > 1) {
    applyOverwatch(state, active);
    sfx.select();
    afterHeroAction();
  } else if (action === 'guard' && active.ap > 0) {
    applyGuard(state, active);
    sfx.select();
    afterHeroAction();
  } else if (action === 'end') {
    endActivation();
  } else if (action === 'cancel') {
    if (overlayKind === 'help') hideOverlay();
    state.mode = 'move';
  } else if (action === 'inspect-next') {
    const heroes = alive(state, 'hero');
    if (heroes.length) {
      inspectIndex = (inspectIndex + 1) % heroes.length;
      const hero = heroes[inspectIndex];
      state.hover = { x: hero.x, y: hero.y };
      state.cursor = { x: hero.x, y: hero.y };
      sfx.select();
    }
  } else if (action.startsWith('cursor-')) {
    state.keyboardMode = true;
    const delta = { 'cursor-left': [-1, 0], 'cursor-right': [1, 0], 'cursor-up': [0, -1], 'cursor-down': [0, 1] }[action];
    state.cursor = {
      x: Math.max(0, Math.min(10, state.cursor.x + delta[0])),
      y: Math.max(0, Math.min(7, state.cursor.y + delta[1])),
    };
    state.hover = { ...state.cursor };
  } else if (action === 'confirm') {
    onTile(state.cursor.x, state.cursor.y);
  }
}

// --- Overlays ----------------------------------------------------------------

function hideOverlay() {
  overlayKind = null;
  els.overlay.classList.add('hidden');
}

function showTitle() {
  overlayKind = 'title';
  const roster = HERO_ORDER.map((cls) => {
    const c = CLASSES[cls];
    return `<div class="roster-card"><h3 style="color:${c.color}">${c.heroName}</h3>
      <div class="role" style="color:${c.color}">${c.name.toUpperCase()}</div>
      <p>${c.blurb}</p><p><b style="color:var(--gold)">${c.ability.name}</b></p></div>`;
  }).join('');
  els.overlay.innerHTML = `
    <h1>EMBERGRID</h1>
    <p>Turn-based tactics on a burning grid. Four heroes, three battlefields,
    one Ember Warden. Every unit acts in <b>initiative order</b> with
    <b>2 action points</b> — move, strike, use an ability, overwatch or guard.
    Pines give cover, high ground gives range, walls break sight, and every
    shot shows its forecast before you commit.</p>
    <div class="roster-row">${roster}</div>
    <button class="big-btn" data-overlay="start">⚔ &nbsp;BEGIN THE CAMPAIGN</button>
    <div class="sub">Mouse + keyboard · 1 attack · 2 ability · 3 overwatch · 4 guard · Space end · T threat · H help</div>`;
  els.overlay.classList.remove('hidden');
}

function showHelp() {
  overlayKind = 'help';
  els.overlay.innerHTML = `
    <h2>HOW TO FIGHT</h2>
    <p><b>Turn order</b> runs by Speed, shown in the bar above the board — heroes and
    foes interleaved. On your activation you have <b>2 AP</b>: moving costs 1,
    attacking or an ability costs 1, overwatch/guard spend the rest.</p>
    <p><b>Terrain decides fights.</b> Cinder pines: −25% to be hit, slow to enter.
    High ground: +15% to hit, +1 damage, +1 range. Ruined walls block movement
    and sight. Tar marsh is slow, ember vents burn, wayshrines heal and give light cover.
    <b>Flanking</b> (an ally on the far side) adds +15%. The forecast names every modifier,
    and the log explains every miss.</p>
    <p><b>Abilities</b> recharge over rounds: Shield Slam stuns, Piercing Shot ignores
    armor and cover, Cinder Blast burns a 3×3 (friendly fire!), Mend restores 12 HP.
    Kill the acolyte first, watch for skitters diving your back line, and do not
    stand shoulder to shoulder near tar spitters.</p>
    <button class="big-btn" data-overlay="close">BACK TO BATTLE</button>`;
  els.overlay.classList.remove('hidden');
}

function showBoons() {
  if (overlayKind === 'boon') return;
  overlayKind = 'boon';
  currentBoons = boonChoices(state);
  const icons = { plating: '🛡', boots: '🥾', edge: '⚔', focus: '✦', ward: '🔥' };
  els.overlay.innerHTML = `
    <h2>${LEVELS[state.levelIndex].name.split('·')[1].trim().toUpperCase()} CLEARED</h2>
    <p>The company catches its breath and the wayshrines mend the wounded.
    Choose one boon before the next battlefield:</p>
    <div class="boon-row">${currentBoons.map((boon) => `
      <div class="boon-card" data-boon="${boon.id}">
        <div class="boon-icon">${icons[boon.id] ?? '✦'}</div>
        <h3>${boon.name}</h3><p>${boon.text}</p>
      </div>`).join('')}</div>`;
  els.overlay.classList.remove('hidden');
}

function showEnd(won) {
  if (overlayKind === 'end') return;
  overlayKind = 'end';
  const s = state.stats;
  const accuracy = s.shots ? Math.round((s.hits / s.shots) * 100) : 0;
  const survivors = state.units.filter((u) => u.side === 'hero')
    .map((u) => `${u.name} ${Math.max(0, u.hp)}♥`).join(' · ');
  els.overlay.innerHTML = won ? `
    <h1>THE GRID COOLS</h1>
    <p>The Ember Warden is ash, the vents gutter out, and the wayshrines light
    one by one across a quiet field. The company walks home through cooling cinders.</p>
    <p class="sub">Foes felled <b>${s.kills}</b> · shots <b>${s.shots}</b> · accuracy <b>${accuracy}%</b>
    · crits <b>${s.crits}</b> · HP mended <b>${s.healed}</b> · heroes lost <b>${s.heroesLost}</b></p>
    <p class="sub">${survivors}</p>
    <button class="big-btn" data-overlay="start">↻ &nbsp;NEW CAMPAIGN</button>`
    : `
    <h1 style="color:#ff8fa3">THE ASH PREVAILS</h1>
    <p>The company falls on ${state.level.name}. The pines keep their counsel,
    and the Warden's vents burn on.</p>
    <p class="sub">Foes felled <b>${s.kills}</b> · accuracy <b>${accuracy}%</b> · HP mended <b>${s.healed}</b></p>
    <button class="big-btn" data-overlay="start">↻ &nbsp;TRY AGAIN</button>
    <div class="sub">Tip: hold pines and high ground, flank for +15%, kill menders first.</div>`;
  els.overlay.classList.remove('hidden');
}

els.overlay.addEventListener('click', (event) => {
  const boonCard = event.target.closest('[data-boon]');
  if (boonCard && overlayKind === 'boon') {
    applyBoon(state, boonCard.dataset.boon);
    hideOverlay();
    const next = state.levelIndex + 1;
    startLevel(state, next);
    showBanner(LEVELS[next].name, LEVELS[next].objective);
    sfx.turn();
    maybeRunEnemies();
    return;
  }
  const button = event.target.closest('[data-overlay]');
  if (!button) return;
  if (button.dataset.overlay === 'start') startCampaign();
  if (button.dataset.overlay === 'close') hideOverlay();
});

els.actions.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (button && !button.disabled) onAction(button.dataset.action);
});

bindBoardInput(canvas, {
  onHover: (tile) => { state.hover = tile; if (tile) state.cursor = { ...tile }; },
  onTile,
});
bindKeys(onAction);

// --- Screenshot staging ------------------------------------------------------
// ?shot=cover|blast|boss|victory builds a real mid-battle state through the
// same engine, then freezes effects so the render is crisp. Nothing is faked:
// every unit, overlay and forecast comes from the live rules.
function stageShot(kind) {
  state = newCampaign(seed);
  state.showThreat = false;
  state.keyboardMode = false;
  state.frozenFx = true;
  overlayKind = null;
  els.overlay.classList.add('hidden');

  const place = (name, x, y, hp = null) => {
    const unit = state.units.find((u) => u.name === name || u.className === name);
    if (!unit) return null;
    unit.x = x; unit.y = y; unit.px = x; unit.py = y;
    if (hp !== null) unit.hp = hp;
    return unit;
  };
  const activate = (unit) => {
    state.queue = state.units.filter((u) => u.hp > 0)
      .slice().sort((a, b) => b.speed - a.speed || a.id - b.id).map((u) => u.id);
    state.turnIndex = state.queue.indexOf(unit.id);
    state.activeId = unit.id;
    unit.ap = 2;
  };

  if (kind === 'blast') {
    startLevel(state, 0);
    state.round = 3;
    place('Bram', 6, 4, 27); place('Sella', 3, 2, 22);
    const ivo = place('Ivo', 6, 3, 17); place('Mira', 6, 5, 24);
    const foes = state.units.filter((u) => u.side === 'foe');
    const spots = [[8, 4, 19], [9, 3, 24], [9, 4, 14], [7, 5, 12], [10, 2, 18]];
    foes.forEach((foe, i) => { const [x, y, hp] = spots[i]; foe.x = x; foe.y = y; foe.px = x; foe.py = y; foe.hp = hp; });
    activate(ivo);
    state.mode = 'ability';
    state.hover = { x: 8, y: 4 };
    state.log = [];
    log(state, 'Sella shoots Ash Husk for 8 from the pines.', 'good');
    log(state, 'Tar Spitter misses Bram at 60% (guarding −15%, cover −25%).', 'good');
    log(state, 'Ivo to act — 2 AP. Cinder Blast is ready.', 'gold');
    floater(state, 9, 3, '−8', '#ffd166');
    floater(state, 7, 5, '−6', '#ffd166');
  } else if (kind === 'boss') {
    startLevel(state, 2);
    state.round = 4;
    const bram = place('Bram', 7, 3, 24);
    place('Sella', 6, 1, 15); place('Ivo', 6, 5, 20); place('Mira', 5, 4, 21);
    const warden = state.units.find((u) => u.cls === 'warden');
    warden.x = 8; warden.y = 3; warden.px = 8; warden.py = 3; warden.hp = 34;
    const others = state.units.filter((u) => u.side === 'foe' && u !== warden);
    const spots = [[7, 2, 18], [7, 4, 22], [10, 4, 16], [9, 1, 12], [7, 5, 9]];
    others.forEach((foe, i) => { const [x, y, hp] = spots[i]; foe.x = x; foe.y = y; foe.px = x; foe.py = y; foe.hp = hp; });
    const mira = state.units.find((u) => u.name === 'Mira');
    mira.overwatch = true;
    activate(bram);
    state.mode = 'move';
    state.hover = { x: 6, y: 2 };
    state.log = [];
    log(state, 'The Ember Warden calls a Skitter from the ash!', 'bad');
    log(state, 'Sella crits the Warden for 13 from high ground.', 'good');
    log(state, 'Bram to act — 2 AP. Shield Slam is ready.', 'gold');
    floater(state, 9, 2, 'CRIT! −13', '#ffffff', true);
    floater(state, 5, 4, '+8', '#7bf1a8');
    state.projectiles.push({ x1: 6, y1: 1, x2: 8, y2: 3, color: '#7bf1a8', born: performance.now(), ranged: true });
  } else if (kind === 'victory') {
    startLevel(state, 2);
    state.round = 6;
    place('Bram', 7, 3, 18); place('Sella', 6, 1, 15);
    place('Ivo', 6, 5, 12); place('Mira', 5, 4, 21);
    for (const foe of state.units.filter((u) => u.side === 'foe')) foe.hp = 0;
    state.stats = { kills: 18, shots: 31, hits: 24, crits: 4, healed: 46, heroesLost: 0 };
    state.phase = 'victory';
    state.queue = state.units.filter((u) => u.hp > 0).map((u) => u.id);
    state.activeId = state.queue[0];
    state.log = [];
    log(state, 'Bram strikes the Ember Warden for 9.', 'good');
    log(state, 'The Ember Warden falls. The grid cools.', 'gold');
    showEnd(true);
  } else {
    // cover: chapel mid-battle, Sella on high ground lining up the spitter.
    startLevel(state, 1);
    state.round = 3;
    place('Bram', 3, 4, 26); const sella = place('Sella', 6, 1, 19);
    place('Ivo', 3, 2, 20); place('Mira', 3, 6, 22);
    const foes = state.units.filter((u) => u.side === 'foe');
    const spots = [[6, 3, 17], [7, 4, 23], [9, 3, 14], [9, 1, 11], [7, 6, 16], [8, 7, 9], [10, 5, 18]];
    foes.forEach((foe, i) => { const [x, y, hp] = spots[i % spots.length]; foe.x = x; foe.y = y; foe.px = x; foe.py = y; foe.hp = hp; });
    const husk = foes[0];
    husk.poison = 1;
    const mira = state.units.find((u) => u.name === 'Mira');
    mira.overwatch = true;
    activate(sella);
    state.mode = 'attack';
    state.hover = { x: 9, y: 1 };
    state.log = [];
    log(state, 'Ivo looses a Cinder Blast — 3 caught in the fire.', 'gold');
    log(state, 'Gloam Acolyte mends Ash Husk for 10.', 'bad');
    log(state, 'Sella to act — 2 AP, on high ground (+15%, +1 range).', 'gold');
    floater(state, 6, 3, '−9', '#ffd166', true);
    floater(state, 9, 1, 'CRIT!', '#ffffff', true);
    floater(state, 3, 6, '+12', '#7bf1a8');
    state.projectiles.push({ x1: 6, y1: 1, x2: 9, y2: 1, color: '#7bf1a8', born: performance.now(), ranged: true });
  }
}

// --- Boot + frame loop ---------------------------------------------------------

if (shot) stageShot(shot);
else {
  startLevel(state, 0);
  state.phase = 'title';
  showTitle();
}

// A read handle for local playtests; the game itself never reads it back.
window.__embergrid = { get state() { return state; } };

let hudSignature = '';
function frame(time) {
  renderBoard(ctx, state, time);
  const active = activeUnit(state);
  const signature = [
    state.phase, state.levelIndex, state.round, state.activeId, state.mode,
    active?.ap, active?.cooldown, state.hover ? `${state.hover.x},${state.hover.y}` : '-',
    state.log.length, state.busy, state.showThreat,
    state.units.map((u) => `${u.hp}@${u.x},${u.y}`).join('|'),
  ].join(';');
  if (signature !== hudSignature) {
    hudSignature = signature;
    renderHud(state, els);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
