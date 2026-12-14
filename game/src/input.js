// input.js — mouse and keyboard for the board. Translates raw events into
// tile coordinates and named commands; main.js decides what they mean.

import { GRID_W, GRID_H, TILE } from './data.js';

export function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * GRID_W);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * GRID_H);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
  return { x, y };
}

export function bindBoardInput(canvas, { onHover, onTile }) {
  canvas.addEventListener('mousemove', (event) => onHover(tileFromEvent(canvas, event)));
  canvas.addEventListener('mouseleave', () => onHover(null));
  canvas.addEventListener('click', (event) => {
    const tile = tileFromEvent(canvas, event);
    if (tile) onTile(tile.x, tile.y);
  });
}

const KEY_COMMANDS = {
  1: 'attack', 2: 'ability', 3: 'overwatch', 4: 'guard',
  ' ': 'end', Tab: 'inspect-next', Escape: 'cancel',
  h: 'help', H: 'help', m: 'mute', M: 'mute', t: 'threat', T: 'threat',
  r: 'restart', R: 'restart', Enter: 'confirm',
  ArrowLeft: 'cursor-left', ArrowRight: 'cursor-right',
  ArrowUp: 'cursor-up', ArrowDown: 'cursor-down',
  a: 'cursor-left', d: 'cursor-right', w: 'cursor-up', s: 'cursor-down',
};

export function bindKeys(onCommand) {
  window.addEventListener('keydown', (event) => {
    const command = KEY_COMMANDS[event.key];
    if (!command) return;
    if (event.key === ' ' || event.key === 'Tab' || event.key.startsWith('Arrow')) event.preventDefault();
    onCommand(command);
  });
}

export { TILE };
