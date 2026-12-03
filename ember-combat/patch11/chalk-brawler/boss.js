import { defineNpc, strike } from '../../npc/combat.js';
import { lathe, material, oval, shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cuff, face, haft, linenBody, part, plate, rivet } from '../boss-model.js';

export default defineNpc({
  id: 'chalk-brawler',
  buildModel,
  name: '白亜の闘士',
  style: '戦棍と押し蹴り',
  tip: '踏み込む押し蹴りを盾で受けると、崩されたときだけ戦棍が続く。蹴りを横へかわす。',
  signature: Object.freeze({
    id: 'chalk-breaker',
    label: '土壇崩し',
    cue: '踏み込み蹴り · 盾崩しで追撃',
    minRange: 0,
    maxRange: 2.27,
    trigger: 'guard',
    steps: Object.freeze([
      strike('kick', { id: 'chalk-breaker-kick', pose: 'drive', label: '土壇崩しの踏み蹴り', windup: .62, active: .15, recovery: .36, reach: 1.31, approach: .51, advance: .38, damage: .74, staminaDamage: 144, unparryable: true, followUp: 'guardbreak' }),
      strike('cleave', { id: 'chalk-breaker-crush', pose: 'drive', label: '無防備への石砕き', windup: .34, active: .16, recovery: .89, reach: 1.43, advance: .54, damage: 1.5, poise: 53 }),
    ]),
  }),
  tailoring: { front: 'crossStraps', back: 'beltTools', hem: -.15, hat: 1, cape: 0 },
  height: 1.84,
  shape: { width: 1.18, build: 1.15 },
  palette: { cloth: 0xa79b7f, metal: 0x747b79, trim: 0xf8e6b9, skin: 0x8a503d },
  loadout: { armor: 'scout', head: 'bald', weapon: 'mace', offhand: 'none' },
  combat: {
    hp: 1200, ar: 765, speed: 3.18, pause: .39, souls: 0, stamina: 116, poise: 44,
    attacks: [
      strike('kick', { id: 'arena-kick', label: '土壇の押し蹴り', windup: .44, recovery: .39, reach: 1.23, advance: .31, damage: .72, staminaDamage: 91, unparryable: true }),
      strike('bash', { id: 'chalk-blow', label: '小手の打ち込み', windup: .29, active: .12, recovery: .42, reach: 1.23, advance: .39, damage: .79, poise: 30 }),
      strike('cleave', { id: 'limestone-break', label: '石灰割り', windup: .62, active: .17, recovery: .71, reach: 1.55, advance: .44, damage: 1.36, poise: 47, staminaDamage: 58 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  const canvas = material(0xc3b79d, .01, .92);
  const chalk = material(0xe5d9bf, .01, .9);
  linenBody(torso, m.skin, 1.06, 4);
  shell(torso, canvas, [[.024, .184, .125], [.081, .198, .135], [.148, .204, .143], [.195, .194, .137]], { facets: 20, folds: 7, foldDepth: .057 });
  for (const side of [-1, 1]) {
    tube(torso, m.leather, [[side * .172, .454, -.009], [side * .156, .377, .133], [0, .248, .182],
      [-side * .141, .091, .115], [-side * .193, .044, .031]], .024);
    tube(torso, m.leather, [[side * .172, .452, -.04], [side * .131, .348, -.136], [0, .225, -.16], [-side * .15, .064, -.091]], .023);
    rivet(torso, m.trim, side * .128, .345, .16, .009);
  }
  const badge = plate(torso, m.shade, [[-.041, -.041], [.04, -.041], [.04, .04], [-.041, .04]], .018, 0, .247, .192, .008);
  badge.rotation.z = Math.PI / 4;
  belt(rig.pelvis, m, 1.06);
  plate(rig.pelvis, m.leather, [[-.072, .044], [.068, .044], [.072, -.048], [.047, -.077], [-.056, -.071]], .049, .143, -.038, -.119);
  for (const [index, side] of [-1, 1].entries()) {
    const shoulder = rig.shoulders[index];
    oval(shoulder, m.skin, .099, .123, .097, side * .006, -.059);
    oval(shoulder, m.skin, .09, .112, .098, side * .003, -.167, .011);
    const wrapped = rig.forearms[index];
    shell(wrapped, canvas, [[-.278, .064, .06], [-.227, .078, .074], [-.139, .083, .08], [-.061, .072, .067]], { facets: 14, folds: 4, foldDepth: .022 });
    for (const [i, y] of [-.258, -.21, -.159, -.106].entries()) {
      cuff(wrapped, i % 2 ? canvas : chalk, y, i === 2 ? .088 : .081, .033).rotation.z = side * (i % 2 ? .17 : -.17);
    }
    cuff(rig.shins[index], canvas, -.12, .088, .078);
    cuff(rig.shins[index], chalk, -.22, .076, .034).rotation.z = side * .18;
    plate(rig.ankles[index], m.metal, [[-.059, .003], [-.051, .043], [.053, .043], [.063, .007], [.051, -.026], [-.053, -.026]], .06, 0, -.016, .19, .008);
  }
  face(crown, m.skin, m.leather, 1.08);
  tube(crown, chalk, [[-.097, .113, .021], [-.071, .124, .072], [0, .112, .095], [.087, .121, .069]], .011);
  tube(crown, m.leather, [[-.058, .025, .075], [-.042, -.021, .087], [0, -.033, .094], [.049, -.006, .085]], .014);
  haft(weapon, m.leather, canvas, m.shade, .62, .028);
  lathe(weapon, m.shade, [[0, .492], [.055, .508], [.074, .568], [.07, .682], [.036, .733], [0, .743]], 1, 0, 0, 0, 10);
  for (let i = 0; i < 6; i++) {
    const fin = part(weapon, 'mace-flange', 0, .61);
    fin.rotation.y = i * Math.PI / 3;
    plate(fin, m.edge, [[.032, -.116], [.105, -.075], [.118, .016], [.081, .09], [.038, .117], [.034, .031]], .018, 0, 0, 0, .005);
  }
  return { weapon, offhand };
}
