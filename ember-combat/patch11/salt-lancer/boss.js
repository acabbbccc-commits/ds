import { defineNpc, strike } from '../../npc/combat.js';
import { lathe, material, oval, shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cuff, face, haft, linenBody, plate, skirt } from '../boss-model.js';

export default defineNpc({
  id: 'salt-lancer',
  buildModel,
  name: '潮晒しの槍士',
  style: '長槍の間合い',
  tip: '槍士が一歩引いたら長い突きが来る。後ろへ逃げずに槍の線から横へ外れる。',
  signature: Object.freeze({
    id: 'undertow-impale',
    label: '引き潮の貫槍',
    cue: '後退から長突き · 横へかわす',
    minRange: 1.16,
    maxRange: 3.31,
    steps: Object.freeze([
      strike('thrust', { id: 'undertow-impale-thrust', pose: 'retreat', label: '引き潮の突進突き', windup: .88, active: .21, recovery: .76, reach: 2.38, approach: -.54, advance: 1.43, damage: 1.43, poise: 41, staminaDamage: 57, telegraph: 'lane' }),
    ]),
  }),
  tailoring: { front: 'wadersCollar', back: 'cords', hem: -.08, hat: 1.08, cape: 0 },
  height: 1.87,
  shape: { width: .94, build: .94 },
  palette: { cloth: 0x36766f, metal: 0x83918d, trim: 0xe1dcab, skin: 0xb68164 },
  loadout: { armor: 'surcoat', head: 'cap', weapon: 'spear', offhand: 'none' },
  combat: {
    hp: 1095, ar: 765, speed: 2.82, pause: .56, souls: 0, stamina: 113, poise: 32,
    attacks: [
      strike('thrust', { id: 'tideline-pierce', label: '潮目の長突き', windup: .63, active: .17, recovery: .63, reach: 2.34, minRange: 1.85, advance: .92, damage: 1.18 }),
      strike('backcut', { id: 'shaft-sweep', label: '潮返しの柄払い', windup: .43, reach: 1.76, advance: .16, arc: 2.03, damage: .88 }),
      strike('thrust', { id: 'ebb-jab', label: '退き潮の早突き', windup: .32, active: .125, recovery: .55, reach: 1.99, advance: .22, damage: .9 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  const flax = material(0xc4b38a, .015, .92);
  linenBody(torso, m.cloth, 1, 8);
  shell(torso, m.lining, [[.375, .188, .136], [.407, .225, .15], [.476, .141, .111], [.524, .091, .09]], { facets: 20, folds: 4, foldDepth: .045 });
  for (const [index, side] of [-1, 1].entries()) {
    tube(torso, flax, [[side * .072, .513, .064], [side * .085, .443, .137], [side * .025, .355, .167], [side * .016, .142, .146], [side * .042, .04, .131]], .009);
    tube(torso, flax, [[side * .078, .411, -.118], [side * .143, .277, -.137], [side * .114, .203, -.143], [side * .055, .158, -.13]], .009);
    const flap = skirt(rig, 'salt-stained-coat-front', m.cloth, side, false, [[0, -.081, .081, .013, .004],
      [-.128, -.082, .092, .016, .011], [-.263, -.065, .12, .008, .016], [-.423, -.055, .142, .027, .027]]);
    tube(flap, flax, [[-side * .04, -.023, .012], [-side * .051, -.157, .018], [0, -.402, .042]], .008);
    skirt(rig, 'split-coat-back', m.lining, side, true, [[0, -.076, .075, -.005, -.009], [-.16, -.082, .11, -.02, .014],
      [-.33, -.075, .13, -.033, .021], [-.44, -.068, .121, -.042, .019]]);
    shell(rig.shins[index], m.leather, [[-.388, .061, .073], [-.318, .072, .085], [-.18, .089, .103],
      [-.09, .09, .099], [-.049, .092, .098]], { facets: 16 });
    cuff(rig.shins[index], flax, -.086, .086, .026);
    cuff(rig.forearms[index], flax, -.229, .072, .048);
  }
  belt(rig.pelvis, m);
  face(crown, m.skin, m.lining);
  lathe(crown, m.cloth, [[0, .148], [.167, .148], [.178, .16], [.151, .175],
    [.108, .192], [.09, .249], [.073, .268], [0, .278]], 1.14);
  lathe(crown, flax, [[.153, .154], [.174, .157], [.177, .166], [.159, .17]], 1.14);
  oval(crown, m.lining, .121, .061, .081, 0, .104, -.051);
  haft(weapon, m.leather, m.lining, flax, 1.27, .025);
  const point = [[-.024, 1.23], [-.039, 1.267], [-.092, 1.31], [-.072, 1.33], [-.046, 1.312],
    [-.055, 1.388], [-.041, 1.465], [0, 1.625], [.041, 1.465], [.055, 1.388], [.046, 1.312],
    [.072, 1.33], [.092, 1.31], [.039, 1.267], [.024, 1.23]];
  plate(weapon, m.edge, point, .022, 0, 0, 0, .006);
  plate(weapon, m.metal, [[0, 1.61], [-.009, 1.33], [0, 1.253], [.009, 1.33]], .009, 0, 0, .021, .002);
  cuff(weapon, m.trim, 1.225, .039, .055);
  return { weapon, offhand };
}
