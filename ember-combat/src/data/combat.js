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
export const WEAPONS = {
  sword: { label: 'ロングソード', en: 'LONGSWORD', ar: 95, poise: 20, cost: 20, range: 2.05, windup: .24, active: .17, recovery: .38, motion: 'slash', critical: 100 },
  axe: { label: 'バトルアクス', en: 'BATTLE AXE', ar: 110, poise: 35, cost: 26, range: 1.85, windup: .34, active: .16, recovery: .50, motion: 'overhead', critical: 100 },
  curved: { label: 'シミター', en: 'SCIMITAR', ar: 88, poise: 20, cost: 17, range: 1.9, windup: .18, active: .15, recovery: .31, motion: 'slash', critical: 100, bleed: 22 },
  mace: { label: 'メイス', en: 'MACE', ar: 105, poise: 35, cost: 25, range: 1.75, windup: .32, active: .15, recovery: .52, motion: 'overhead', critical: 100 },
  dagger: { label: 'ダガー', en: 'DAGGER', ar: 67, poise: 5, cost: 12, range: 1.45, windup: .13, active: .12, recovery: .26, motion: 'thrust', critical: 147 },
  spear: { label: 'スピア', en: 'SPEAR', ar: 95, poise: 20, cost: 22, range: 3.05, windup: .28, active: .18, recovery: .41, motion: 'thrust', critical: 100 },
  greatsword: { label: 'ツヴァイヘンダー', en: 'ZWEIHANDER', ar: 130, poise: 50, cost: 35, range: 2.8, windup: .46, active: .24, recovery: .65, motion: 'slash', critical: 100 },
};
export const SHIELDS = {
  kite: { label: 'カイトシールド', cut: 1, stability: 56 },
  cracked: { label: 'ヒビ割れた円盾', cut: .65, stability: 40 },
  tower: { label: '塔の大盾', cut: 1, stability: 82, noParry: true },
};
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
export function attackData(weapon, kind = 'light', twoHand = false, combo = 0) {
  const w = WEAPONS[weapon];
  const heavy = kind === 'heavy';
  const jump = kind === 'jump';
  const running = kind === 'running';
  const retreat = kind === 'retreat';
  const mv = jump ? 1.55 : heavy ? 1.4 : twoHand ? (weapon === 'greatsword' ? 1.38 : 1.2) : 1;
  const windup = jump ? .45 : running ? .19 : w.windup * (heavy ? 1.55 : 1);
  const active = w.active * (heavy ? 1.2 : 1);
  const recovery = w.recovery * (heavy ? 1.3 : 1);
  return { kind, windup, active, recovery, duration: windup + active + recovery,
    ar: w.ar * mv * (twoHand ? 1.08 : 1), poise: w.poise * (twoHand ? 1.5 : 1) * (heavy ? 1.4 : 1),
    staminaDamage: (heavy ? 95 : 55) * (twoHand ? 1.4 : 1), cost: w.cost * (heavy ? 1.5 : jump ? 1.6 : 1),
    range: w.range + (running ? .3 : 0), motion: jump ? 'overhead' : heavy ? (weapon === 'sword' || weapon === 'spear' ? 'thrust' : 'overhead') : w.motion,
    lunge: retreat ? -1.25 : jump ? 2.5 : running ? 2.0 : heavy ? .65 : .43, combo, unparryable: jump, bleed: w.bleed || 0 };
}
