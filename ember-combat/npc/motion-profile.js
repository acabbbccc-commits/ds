const handling = {
  sword:   { load: .44, reach: .44, stance: .08 },
  saber:   { load: .3,  reach: .54, stance: -.04 },
  rapier:  { load: .18, reach: .63, stance: -.21 },
  dagger:  { load: .1,  reach: .2,  stance: -.18 },
  cleaver: { load: .34, reach: .23, stance: .07 },
  axe:     { load: .64, reach: .43, stance: .05 },
  mace:    { load: .63, reach: .35, stance: .12 },
  hammer:  { load: .74, reach: .42, stance: .15 },
  maul:    { load: 1,   reach: .59, stance: .23, support: true },
  spear:   { load: .49, reach: .94, stance: -.15, support: true, upright: true },
  poleaxe: { load: .88, reach: .91, stance: .13, support: true, upright: true },
  staff:   { load: .41, reach: .79, stance: .04, upright: true },
  wand:    { load: .08, reach: .29, stance: -.08 },
  crook:   { load: .37, reach: .78, stance: .09, upright: true },
  bow:     { load: .23, reach: .5,  stance: -.09, bow: true },
};

const armorLoad = {
  plate: .69, brigandine: .45, vestment: .37, surcoat: .4,
  lamellar: .58, apron: .23, scout: .13, segmented: .89, robe: .2,
};
const shieldLoad = { tower: .98, heater: .67, round: .44, buckler: .22 };
const offhandLoad = { lantern: .32, book: .28, parryBlade: .21 };

export function createMotionProfile(npc) {
  const { loadout, shape, height, combat } = npc;
  const weapon = handling[loadout.weapon] ?? handling.sword;
  const shield = shieldLoad[loadout.offhand] ?? 0;
  const carried = shield || offhandLoad[loadout.offhand] || 0;
  const weight = (armorLoad[loadout.armor] ?? .3) * .5 + weapon.load * .32 + carried * .18;
  return {
    ...weapon,
    shield,
    carried,
    emptyHand: loadout.offhand === 'none',
    weight,
    width: shape.width,
    brace: .83 + shape.build * .22 + shield * .15,
    stride: (1.56 + (combat.speed - 2.7) * .21 + (height - 1.8) * .24) * (1 - weight * .11),
    pace: .95 + (combat.speed - 2.6) * .22,
    breath: 2.35 - weight * .71 + (combat.speed - 2.6) * .18,
    headTravel: .12 - weight * .073,
    scale: height / 1.8,
  };
}
