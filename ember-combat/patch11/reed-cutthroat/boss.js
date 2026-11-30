import { defineNpc, strike } from '../../npc/combat.js';
import { drape, material, shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cuff, face, linenBody, part, plate, skirt, swordGrip } from '../boss-model.js';

export default defineNpc({
  id: 'reed-cutthroat',
  buildModel,
  name: '葦原の短刀使い',
  style: '短刀の間合い詰め',
  tip: '飛び込みの後も刃が左右から返る。初撃をかわしたら短刀の間合いから出る。',
  signature: Object.freeze({
    id: 'reed-three-cuts',
    label: '葦抜けの三連刃',
    cue: '短刀の三連撃 · 間合いを離す',
    minRange: 0,
    maxRange: 2.12,
    steps: Object.freeze([
      strike('thrust', { id: 'reed-three-cuts-entry', pose: 'low', label: '葦抜けの飛び込み', windup: .54, active: .13, recovery: .13, reach: 1.22, approach: .45, advance: .5, damage: .82, poise: 20 }),
      strike('backcut', { id: 'reed-three-cuts-low', pose: 'low', label: '下手の返し刃', windup: .24, active: .13, recovery: .09, reach: 1.11, advance: .32, arc: 1.8, damage: .68, poise: 21 }),
      strike('hook', { id: 'reed-three-cuts-hook', pose: 'low', label: '引き込みの結び切り', windup: .36, active: .17, recovery: .78, reach: 1.29, advance: .28, arc: 1.93, damage: 1.1, poise: 31 }),
    ]),
  }),
  tailoring: { front: 'tornHem', back: 'coatVents', hem: -.21, hat: .9, cape: 0 },
  height: 1.67,
  shape: { width: .85, build: .88 },
  palette: { cloth: 0x4e5836, metal: 0x6c7150, trim: 0xd9be66, skin: 0xab7157 },
  loadout: { armor: 'scout', head: 'mask', weapon: 'dagger', offhand: 'parryBlade' },
  combat: {
    hp: 305, ar: 116, speed: 3.48, pause: .24, souls: 0, stamina: 105, poise: 17,
    attacks: [
      strike('thrust', { id: 'reed-dart', label: '葦抜けの刺し', windup: .31, active: .12, recovery: .37, reach: 1.24, advance: .73, damage: .91 }),
      strike('backcut', { id: 'low-reverse', label: '低い返し刃', windup: .24, active: .12, recovery: .34, reach: 1.14, advance: .31, arc: 1.36, damage: .77 }),
      strike('hook', { id: 'knot-cut', label: '結び切り', windup: .5, active: .15, recovery: .58, reach: 1.28, advance: .49, arc: 1.91, damage: 1.29 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  const reed = material(0x8c7a47, .02, .9);
  linenBody(torso, m.lining, .96, 5);
  drape(torso, m.cloth, [[.495, -.11, .076, .066, .008], [.39, -.196, .043, .127, .016],
    [.292, -.176, .155, .149, .02], [.174, -.154, .197, .136, .018], [.086, -.106, .145, .145, .013]], .023);
  tube(torso, reed, [[-.056, .48, .093], [-.158, .356, .122], [-.024, .24, .177], [.142, .119, .113]], .012);
  tube(torso, m.leather, [[.164, .447, -.073], [.09, .353, -.146], [-.039, .241, -.155], [-.145, .12, -.095]], .017);
  const reeds = part(torso, 'camouflage-reed-bundle', -.163, .113, -.137);
  for (const [index, lean] of [.048, .02, -.061, -.109, -.157].entries()) {
    const tip = .26 + index * .037;
    tube(reeds, index % 2 ? reed : m.cloth, [[0, 0, 0], [lean * .42, .141, -.019], [lean, tip, -.031]], .006, 8);
    plate(reeds, reed, [[-.007, -.018], [-.009, .021], [0, .045], [.01, .02], [.006, -.02]], .004,
      lean, tip, -.031, .002).rotation.z = -lean * 3;
  }
  tube(reeds, m.leather, [[-.044, .07, -.009], [0, .078, -.041], [.044, .064, -.021]], .012, 7);
  belt(rig.pelvis, m, .94);
  for (const [index, side] of [-1, 1].entries()) {
    const hem = side < 0 ? -.353 : -.262;
    const front = skirt(rig, 'ragged-scout-skirt', m.cloth, side, false, [[0, -.079, .083, 0, .004],
      [hem * .45, -.095, .087, .008, .01], [hem * .72, -.06, .118, .014, .02],
      [hem * .87, -.054, .077, .008, .018], [hem, -.033, .004, .015, .018]]);
    plate(front, reed, [[-.025, 0], [.021, -.008], [.015, -.051], [-.017, -.037]], .005, side * .043, -.116, .027, .002);
    skirt(rig, 'vented-scout-coat', m.lining, side, true, [[0, -.082, .082, -.003, .005],
      [hem * .5, -.087, .09, -.008, .027], [hem * .88, -.094, .097, -.029, .029], [hem * 1.14, -.06, .041, -.026, .028]]);
    cuff(rig.forearms[index], m.cloth, -.176, .078, .147);
    cuff(rig.forearms[index], reed, -.237, .073, .029);
    cuff(rig.shins[index], reed, -.252, .078, .039).rotation.z = side * .18;
    cuff(rig.shins[index], m.leather, -.293, .071, .029);
  }
  face(crown, m.skin, m.lining, .94);
  shell(crown, m.cloth, [[-.05, .105, .115, -.012], [.043, .12, .123, -.02], [.115, .115, .077, -.024],
    [.161, .104, .094, -.02], [.207, .061, .063, -.03], [.226, 0, 0, -.052]], { facets: 18, folds: 5, foldDepth: .055 });
  drape(crown, m.cloth, [[.074, -.096, .087, .088, .004], [.041, -.097, .092, .117, .01],
    [-.002, -.081, .076, .115, .016], [-.048, -.056, .058, .103, .009]], .02);
  tube(crown, reed, [[-.097, .05, .089], [0, .024, .137], [.091, .057, .09]], .007, 8);
  const parryBlade = part(offhand, 'hooked-parrying-dagger');
  parryBlade.rotation.x = Math.PI / 2;
  swordGrip(weapon, m, .088);
  swordGrip(parryBlade, m, .086);
  plate(weapon, m.edge, [[-.043, .093], [.042, .096], [.053, .245], [.01, .366], [-.016, .48], [-.038, .336]], .022, 0, 0, 0, .007);
  plate(parryBlade, m.metal, [[-.034, .093], [.041, .093], [.061, .213], [.028, .36], [-.017, .47], [-.038, .344]], .023, 0, 0, 0, .006);
  tube(weapon, reed, [[-.077, .145, 0], [-.052, .09, 0], [.05, .088, 0], [.083, .112, 0]], .012);
  tube(parryBlade, m.trim, [[-.072, .125, 0], [-.046, .087, 0], [.057, .09, 0], [.099, .138, 0]], .011);
  return { weapon, offhand };
}
