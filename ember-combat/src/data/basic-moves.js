import { EquipmentError } from '../combat/equipment-errors.js';
import { WEAPONS } from './weapons.js';

export function attackData(weapon, kind = 'light', twoHand = false, combo = 0) {
  const weaponDefinition = WEAPONS[weapon];
  if (!weaponDefinition || weaponDefinition.inputMapping !== 'legacy') {
    throw new EquipmentError('MOVE_NOT_ALLOWED_FOR_WEAPON', {
      phase: 'legacy-generator',
      weaponId: weapon,
      weapon: weaponDefinition,
      field: 'inputMapping',
      source: 'src/data/basic-moves.js (共通技は startMove を使用)'
    });
  }
  const heavy = kind === 'heavy';
  const jump = kind === 'jump';
  const running = kind === 'running';
  const retreat = kind === 'retreat';
  const mv = jump ? 1.55 : heavy ? 1.4 : twoHand ? weapon === 'greatsword' ? 1.38 : 1.2 : 1;
  const windup = jump ? 0.45 : running ? 0.19 : weaponDefinition.windup * (heavy ? 1.55 : 1);
  const active = weaponDefinition.active * (heavy ? 1.2 : 1);
  const recovery = weaponDefinition.recovery * (heavy ? 1.3 : 1);
  return {
    kind,
    trajectory: {
      interpolation: 'smooth',
      start: 1.3,
      travel: 2.6
    },
    windup,
    active,
    recovery,
    duration: windup + active + recovery,
    ar: weaponDefinition.ar * mv * (twoHand ? 1.08 : 1),
    poise: weaponDefinition.poise * (twoHand ? 1.5 : 1) * (heavy ? 1.4 : 1),
    staminaDamage: (heavy ? 95 : 55) * (twoHand ? 1.4 : 1),
    cost: weaponDefinition.cost * (heavy ? 1.5 : jump ? 1.6 : 1),
    range: weaponDefinition.range + (running ? 0.3 : 0),
    motion: jump ? 'overhead' : heavy ? weapon === 'sword' || weapon === 'spear' ? 'thrust' : 'overhead' : weaponDefinition.motion,
    lunge: retreat ? -1.25 : jump ? 2.5 : running ? 2 : heavy ? 0.65 : 0.43,
    combo,
    unparryable: jump,
    bleed: weaponDefinition.bleed || 0
  };
}
