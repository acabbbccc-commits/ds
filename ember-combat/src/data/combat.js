import { KNIGHT_ENEMIES } from './knights.js';
export const FRAME = 1 / 30;
// Keep the 5f midpoint; extend the original 6f window by 1.5f on each side.
export const PARRY = { start: .5 * FRAME, end: 9.5 * FRAME, duration: .8 };
export const PLAYER = { hp: 594, stamina: 95, defense: 118, poise: 21, regen: 45, regenDelay: 0.65 };
export const ROLLS = {
  light: { duration: 23 * FRAME, distance: 3.6, invincible: 11 * FRAME, dust: 7 },
  medium: { duration: 32 * FRAME, distance: 3.0, invincible: 11 * FRAME, dust: 12 },
  heavy: { duration: 47 * FRAME, distance: 2.2, invincible: 11 * FRAME, dust: 22 },
};
import { WEAPONS } from './weapons.js';
export { WEAPONS, SHIELDS } from './weapons.js';
export const ITEMS = [
  {id:'estus',label:'エスト瓶',duration:1.05},
  {id:'blossom',label:'緑花草',duration:1.4},
  {id:'fire',label:'木炭松脂',duration:1.8},
  {id:'lightning',label:'黄金松脂',duration:1.8},
  {id:'magic',label:'魔法の武器',duration:1.8,cast:true},
  {id:'ironflesh',label:'鉄の体',duration:1.8,cast:true},
  {id:'defense',label:'強い魔法防護',duration:1.8,cast:true},
];
export const ENEMIES = {
  ...KNIGHT_ENEMIES,
  blackKnight: { label: '黒騎士', hp: 710, defense: 180, ar: 510, poise: 76, souls: 800, weapon: 'greatsword', shield: true },
  hollow: { label: '亡者', hp: 69, defense: 77, ar: 108, poise: 0, souls: 20, weapon: 'sword', shield: false },
  soldier: { label: '亡者兵士', hp: 85, defense: 103, ar: 172, poise: 0, souls: 60, weapon: 'sword', shield: true },
  spear: { label: '亡者槍兵', hp: 85, defense: 103, ar: 180, poise: 0, souls: 80, weapon: 'spear', shield: true },
  axe: { label: '亡者斧兵', hp: 85, defense: 103, ar: 180, poise: 0, souls: 60, weapon: 'axe', shield: false },
  torch: { label: '松明亡者', hp: 69, defense: 77, ar: 108, poise: 0, souls: 20, weapon: 'mace', shield: false, fire: true },
};
export function rollClass(load) { return load <= 25 ? 'light' : load <= 50 ? 'medium' : load <= 100 ? 'heavy' : null; }
// SPEC 2.2: damage is evaluated independently for each damage type.
export function damage(atk, def) {
  if (atk <= 0) return 0;
  if (def <= 0) return atk * .9;
  const r = atk / def;
  if (r <= .125) return atk * .1;
  if (r <= 1) return atk * (19.2 / 49 * (r - .125) ** 2 + .1);
  if (r <= 2.5) return atk * (-.4 / 3 * (r - 2.5) ** 2 + .7);
  if (r <= 8) return atk * (-.8 / 121 * (r - 8) ** 2 + .9);
  return atk * .9;
}
export { attackData } from './basic-moves.js';
