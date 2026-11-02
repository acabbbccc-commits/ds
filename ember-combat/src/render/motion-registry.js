import { poseBlackKnight } from './black-knight-motion.js';
import { poseKnight } from './knight-motion.js';

function knightLayers(pose) {
  return (rig, clock) => {
    rig.poseBasicAttack(true);
    pose(rig, clock);
  };
}
const black = knightLayers(poseBlackKnight);
const knight = knightLayers(poseKnight);
export const MOTIONS = {
  'basic.slash': r => r.poseBasicAttack(),
  'basic.thrust': r => r.poseBasicAttack(),
  'basic.overhead': r => r.poseBasicAttack(),
  'blackKnight.slash': black,
  'blackKnight.overhead': black,
  'blackKnight.underhand': black,
  'blackKnight.thrust': black,
  'blackKnight.shieldBash': black
};
for (const [profile, names] of Object.entries({
    balder: ['slash', 'thrust', 'shieldBash', 'parryStance', 'switch', 'crossbow'],
    heavy: ['slash', 'overhead', 'shieldBash'],
    silver: ['slash', 'thrust', 'overhead', 'shieldBash', 'switch', 'greatbow']
  })) {
  for (const motion of names) {
    MOTIONS[`${ profile }.${ motion }`] = knight;
  }
}
