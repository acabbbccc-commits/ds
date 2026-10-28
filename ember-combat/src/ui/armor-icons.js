import { ARMOR_SETS } from '../data/equipment.js';

// Small, legible silhouettes matching each full set, including its helmet.
const details = {
  knight: '<path d="M22 6h16l3 14-11 7-11-7Z"/><path d="M21 16h18M30 7v18" fill="none"/>',
  havel: '<path d="m20 5 20 2 3 17-13 5-13-7Z"/><path d="m8 31 10-7 6 12-8 12-11-4Zm34-7 10 7 3 13-11 4-8-12Z"/><path d="m22 11 16 2M22 19l15 2" fill="none"/>',
  blackKnight: '<path d="m20 13-5-10 11 7h8L45 3l-5 10 1 10-11 7-11-7Z"/><path d="m23 19 7 3 7-3M30 22v7" fill="none"/>',
  balder: '<path d="m22 10 8-6 8 6 2 14-10 6-10-6Z"/><path d="M23 17h14m-7-12v23M19 37l11 7 11-7" fill="none"/>',
  heavyKnight: '<path d="m19 8 11-4 11 4 2 18-13 5-13-5Z"/><path d="M20 18h20M24 23h12" fill="none"/><path d="m6 32 13-6 5 13-9 10-11-4Zm35-6 13 6 2 13-11 4-9-10Z"/>',
  silverKnight: '<path d="m22 12-2-10 10 6 10-6-2 10 3 12-11 7-11-7Z"/><path d="m23 19 7 3 7-3M30 9v21M21 37l9 15 9-15" fill="none"/>',
};
export const ARMOR_ICONS=Object.fromEntries(Object.entries(ARMOR_SETS).map(([id,a])=>{
  const color='#'+a.color.toString(16).padStart(6,'0');
  return [id,`<g fill="${color}" stroke="#d0c7a9" stroke-width="1.5" stroke-linejoin="round"><path d="m19 28-9 6 4 17 6-3 2 14h16l2-14 6 3 4-17-9-6-11 5Z"/><path d="M30 34v27M22 54h16" fill="none"/>${details[id]}</g>`];
}));
export function updateArmorIcon(icon,armor){
  if(!icon||icon.dataset.armor===armor)return;
  icon.innerHTML=ARMOR_ICONS[armor];icon.dataset.armor=armor;
  icon.setAttribute('aria-label',ARMOR_SETS[armor].label);
}
