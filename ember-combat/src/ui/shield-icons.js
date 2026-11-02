import { SHIELDS } from '../data/combat.js';
export const SHIELD_ICONS = {
  kite: `<path d="M10 10 30 6 50 10 47 42 30 62 13 42Z" fill="#5a645b" stroke="#b0b4a2" stroke-width="2"/><path d="M30 7v53M12 23h36" stroke="#a9ac96" stroke-width="3"/>`,
  cracked: `<circle cx="30" cy="34" r="23" fill="#716047" stroke="#b3a17c" stroke-width="3"/><path d="M19 15v39m11-42v44m11-40v36" stroke="#413e30" stroke-width="2"/><path d="m36 13-8 13 7 9-11 8 3 13" fill="none" stroke="#272c25" stroke-width="3"/><circle cx="30" cy="34" r="6" fill="#8e9687" stroke="#c3c5ae"/><path d="M12 32h4m28 4h4" stroke="#c3b18d" stroke-width="3"/>`,
  tower: `<path d="M13 8Q30 2 47 8l2 48-19 8-19-8Z" fill="#626d71" stroke="#b9c2b8" stroke-width="2"/><path d="M18 13Q30 9 42 13l1 39-13 6-13-6Z" fill="#3c484c" stroke="#889b9b"/><path d="M30 10v49M16 26h28" stroke="#c3b586" stroke-width="3"/><path d="m24 36 6-5 6 5-6 12Z" fill="#a99b70"/><path d="M14 12v40m32-40v40" stroke="#d0d3c0" stroke-dasharray="2 8" stroke-width="2"/>`
};
for (const [id, s] of Object.entries(SHIELDS)) {
  if (!SHIELD_ICONS[id]) {
    const colors = {
      blackKnightShield: '#4c4943',
      balderShield: '#b08060',
      buckler: '#bcac79',
      heavyTower: '#94a29a',
      silverKnightShield: '#ddd6b9'
    };
    SHIELD_ICONS[id] = `<g>${ SHIELD_ICONS[s.noParry ? 'tower' : s.modelId === 'buckler' ? 'cracked' : 'kite'] }</g><path d="m23 24 7-5 7 5-7 18Z" fill="${ colors[id] }" stroke="#efe0b5"/>`;
  }
}

export function updateShieldIcon(icon, shield) {
  if (icon.dataset.shield === shield) {
    return;
  }
  icon.innerHTML = SHIELD_ICONS[shield] || SHIELD_ICONS[SHIELDS[shield].noParry ? 'tower' : SHIELDS[shield].modelId === 'buckler' ? 'cracked' : 'kite'];
  icon.dataset.shield = shield;
  icon.setAttribute('aria-label', SHIELDS[shield].label);
}
