import { defineNpc, strike } from '../../npc/combat.js';
import { lathe, oval, ring, shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cape, cuff, face, linenBody, part, plate, shieldGrip, skirt, swordGrip } from '../boss-model.js';

export default defineNpc({
  id: 'glass-duelist',
  buildModel,
  name: '硝刃の決闘士',
  style: '細剣と拳盾',
  tip: '拳盾の構えに斬り込むと刺突を受けやすい。踏み出す足を見て側面へ回る。',
  signature: Object.freeze({
    id: 'glass-invitation',
    label: '硝刃の誘い',
    cue: '拳盾で待つ · 踏み出しを外す',
    minRange: 0,
    maxRange: 2.65,
    trigger: 'attack',
    steps: Object.freeze([
      strike('thrust', { id: 'glass-invitation-lunge', pose: 'feint', label: '拳盾からの刺突', windup: .92, active: .17, recovery: .72, reach: 1.95, approach: .12, advance: .71, damage: 1.46, poise: 39, guarded: true }),
    ]),
  }),
  tailoring: { front: 'courtSleeves', back: 'brooch', hem: -.19, hat: .83, cape: .28 },
  height: 1.73,
  shape: { width: .87, build: .92 },
  palette: { cloth: 0x625879, metal: 0xaabecb, trim: 0x94e5e1, skin: 0xc29a86 },
  loadout: { armor: 'vestment', head: 'circlet', weapon: 'rapier', offhand: 'buckler' },
  combat: {
    hp: 975, ar: 765, speed: 3.04, pause: .36, souls: 0, stamina: 106, poise: 21,
    attacks: [
      strike('thrust', { id: 'facet-jab', label: '小面突き', windup: .28, active: .12, recovery: .39, reach: 1.67, advance: .32, damage: .87 }),
      strike('backcut', { id: 'glass-rip', label: '硝刃の返し', windup: .38, recovery: .45, reach: 1.65, advance: .26, arc: 1.45, damage: .95 }),
      strike('thrust', { id: 'held-point', label: '静止の刺突', windup: .8, active: .14, recovery: .72, reach: 2.06, minRange: 1.1, advance: .67, damage: 1.43, poise: 34 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  linenBody(torso, m.cloth, .91, 8);
  const mantle = cape(rig, 'one-shoulder-court-cape', m.lining, m.trim, { length: .34, width: .16, slope: -.01, tip: .54 });
  mantle.position.x = .073;
  for (const fold of mantle.children) fold.rotation.y += .32;
  plate(torso, m.trim, [[0, .408], [.049, .345], [0, .291], [-.049, .345]], .01, 0, 0, .157, .004);
  plate(torso, m.lining, [[0, .39], [.027, .345], [0, .311], [-.028, .345]], .008, 0, 0, .171, .002);
  plate(torso, m.trim, [[0, .412], [.027, .365], [0, .333], [-.027, .365]], .012, .114, 0, -.139, .004).rotation.y = Math.PI;
  for (const [index, side] of [-1, 1].entries()) {
    tube(torso, m.trim, [[side * .108, .443, .092], [side * .119, .337, .148], [side * .073, .176, .15], [side * .051, .058, .131]], .008);
    const shoulder = rig.shoulders[index];
    const width = side < 0 ? 1 : 1.23;
    const puff = shell(shoulder, m.cloth, [[-.151, .063, .072], [-.115, .099, .101],
      [-.05, .131, .121], [.025, .112, .104], [.06, .06, .065], [.064, 0, 0]], { facets: 20, folds: 7, foldDepth: .12 });
    puff.scale.x = width;
    for (const x of [-.057, .001, .057]) {
      tube(shoulder, m.trim, [[x * .7, -.128, .076], [x, -.055, .123 - Math.abs(x) * .46], [x * .61, .016, .103]], .005, 7);
    }
    cuff(rig.forearms[index], m.trim, -.229, .068, .027);
    const hem = skirt(rig, 'pointed-embroidered-coat-tail', m.cloth, side, false, [[0, -.084, .084, .021, .006],
      [-.094, -.09, .112, .039, .013], [-.256, -.08, .121, .063, .017], [-.351, .02 * side - .017, .02 * side + .017, .073, .013]]);
    tube(hem, m.trim, [[side * .052, -.009, .028], [side * .063, -.179, .063], [side * .022, -.327, .083]], .008);
    const back = skirt(rig, 'vented-court-coat-tail', m.lining, side, true, [[0, -.081, .085, -.011, .005],
      [-.136, -.095, .11, -.034, .014], [-.288, -.087, .113, -.06, .021], [-.395, .025 * side - .041, .025 * side + .05, -.073, .022]]);
    tube(back, m.trim, [[side * .029, -.02, -.014], [side * .052, -.203, -.065], [side * .051, -.37, -.088]], .007);
  }
  belt(rig.pelvis, m, .93);
  oval(crown, m.lining, .108, .121, .095, 0, .099, -.033);
  face(crown, m.skin, m.lining, .94);
  lathe(crown, m.metal, [[.092, .139], [.107, .148], [.104, .171], [.088, .178]], .97);
  plate(crown, m.trim, [[-.058, .152], [0, .215], [.058, .152], [.028, .135], [-.024, .135]], .014, 0, 0, .096, .003);
  plate(crown, m.edge, [[0, .2], [.021, .163], [0, .147], [-.021, .163]], .015, 0, 0, .111, .004);
  swordGrip(weapon, m);
  const cup = lathe(weapon, m.metal, [[.027, .072], [.06, .075], [.096, .091], [.106, .126], [.104, .132], [.093, .127]], 1, 0, 0, 0, 18);
  cup.rotation.y = Math.PI / 12;
  ring(weapon, m.trim, .103, .008, 0, .126, 0).rotation.x = Math.PI / 2;
  tube(weapon, m.trim, [[.101, .123, 0], [.097, -.015, 0], [.071, -.132, 0], [.026, -.161, 0]], .01);
  plate(weapon, m.trim, [[-.022, .137], [.024, .137], [.016, .425], [.01, .889], [0, 1.022], [-.011, .887], [-.016, .435]], .017, 0, 0, 0, .004);
  const shield = part(offhand, 'faceted-fist-buckler');
  const disc = lathe(shield, m.metal, [[0, .024], [.143, .03], [.175, .045], [.176, .06], [.139, .074], [.061, .104], [0, .126]], 1, 0, 0, 0, 12);
  disc.rotation.x = Math.PI / 2;
  ring(shield, m.trim, .171, .01, 0, 0, .061, 12);
  plate(shield, m.trim, [[0, .127], [.076, 0], [0, -.127], [-.076, 0]], .019, 0, 0, .09, .009);
  plate(shield, m.lining, [[0, .061], [.034, 0], [0, -.061], [-.034, 0]], .013, 0, 0, .116, .004);
  shieldGrip(offhand, m.leather, .072);
  return { weapon, offhand, cape: mantle };
}
