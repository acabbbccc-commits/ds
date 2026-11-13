import { BOSS_PATTERNS } from '../data/witch.js';
import { readDpad } from './input.js';
export const WITCH_BINDINGS = Object.freeze(BOSS_PATTERNS.map((p, i) => Object.freeze({
  id: p.id, key: ['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','KeyJ','KeyK','KeyU'][i],
  button: [5,7,4,5,7,4,6,5,7,4][i], modifier: i === 0 ? 12 : i === 7 ? null : i < 3 ? null : i < 7 ? 3 : 12
})));
export const down = (pad, index) => !!(pad?.buttons[index]?.pressed || pad?.buttons[index]?.value > 0.4);
export function witchInput(keys, pad, bindings = WITCH_BINDINGS) {
  if (pad) {
    const directions = readDpad(pad);
    pad = { ...pad, buttons: Array.from({ length: Math.max(16, pad.buttons.length) }, (_, i) => i >= 12 && i <= 15 ? { pressed: directions[['up','down','left','right'][i-12]] } : pad.buttons[i]) };
  }
  const active = bindings.filter(b => keys.has(b.key) || down(pad, b.button) &&
    (b.modifier === null ? !bindings.some(other => other.modifier !== null && down(pad, other.modifier)) : down(pad, b.modifier)));
  return active.map(b => b.id);
}

