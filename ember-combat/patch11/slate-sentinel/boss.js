import { defineNpc, strike } from '../../npc/combat.js';
import { shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cuff, part, plate, rivet, shieldGrip, swordGrip } from '../boss-model.js';

export default defineNpc({
  id: 'slate-sentinel',
  buildModel,
  name: '片岩の門衛',
  style: '大盾と直剣',
  tip: '盾を掲げて進んだら横へ回り、直剣の返しが終わってから反撃する。',
  signature: Object.freeze({
    id: 'closing-gate',
    label: '石門閉じ',
    cue: '盾の突進 · 横へ回避',
    minRange: 0,
    maxRange: 2.52,
    trigger: 'guard',
    steps: Object.freeze([
      strike('bash', { id: 'closing-gate-ram', pose: 'ram', label: '石門の押し込み', windup: .65, active: .15, recovery: .2, reach: 1.23, approach: .76, advance: .5, damage: .72, staminaDamage: 84, guarded: true, unparryable: true, continuous: true }),
      strike('backcut', { id: 'closing-gate-cut', pose: 'ram', label: '門衛の返し斬り', windup: .61, active: .2, recovery: .91, reach: 1.66, advance: .38, arc: 2.09, damage: 1.32, poise: 41 }),
    ]),
  }),
  tailoring: { front: 'ribbedPlate', back: 'metalRidge', hem: .03, hat: .87, cape: 0 },
  height: 1.92,
  shape: { width: 1.19, build: 1.13 },
  palette: { cloth: 0x273949, metal: 0x667886, trim: 0xd6b777, skin: 0xae8062 },
  loadout: { armor: 'plate', head: 'barred', weapon: 'sword', offhand: 'tower' },
  combat: {
    hp: 1155, ar: 765, speed: 2.3, pause: .64, souls: 0, stamina: 102, poise: 42,
    attacks: [
      strike('bash', { id: 'gate-bash', label: '門止めの盾打ち', windup: .39, reach: 1.26, advance: .34, staminaDamage: 67, unparryable: true }),
      strike('slash', { id: 'lintel-cut', label: '横木払い', windup: .45, reach: 1.62, arc: 1.57 }),
      strike('cleave', { id: 'slate-cleave', label: '片岩断ち', windup: .94, active: .16, recovery: .82, reach: 1.91, advance: .57, damage: 1.54 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  shell(torso, m.metal, [[.02, .18, .123], [.14, .21, .142], [.29, .263, .185],
    [.405, .235, .151], [.46, .166, .12], [.505, .093, .078]], { facets: 12 });
  for (const direction of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = .145 + i * .081;
      const z = .152 + i * .01;
      const rib = part(torso, 'raised-cuirass-rib', 0, y, z);
      rib.rotation.y = direction * .27;
      plate(rib, i === 2 ? m.edge : m.shade, [[.014, -.017], [.176, -.028], [.194, .011], [.167, .036], [.02, .014]].map(([x, py]) => [direction * x, py]), .026);
    }
  }
  tube(torso, m.trim, [[0, .068, .144], [0, .27, .209], [0, .393, .165], [0, .445, .129]], .011);
  tube(torso, m.shade, [[0, .074, -.134], [0, .265, -.184], [0, .414, -.155]], .019);
  belt(rig.pelvis, m, 1.1);
  for (const [i, side] of [-1, 1].entries()) {
    const shoulder = rig.shoulders[i];
    shell(shoulder, m.metal, [[-.12, .107, .115], [-.071, .143, .128], [.009, .153, .138],
      [.083, .126, .112], [.126, .057, .05], [.136, 0, 0]], { facets: 8 });
    for (const y of [-.161, -.116, -.073]) cuff(shoulder, m.shade, y, .114, .052);
    const tasset = part(rig.thighs[i], 'hinged-steel-tasset', side * .021, -.07, .094);
    plate(tasset, m.metal, [[-.081, .071], [.069, .071], [.09, -.049], [.061, -.159], [-.076, -.126]], .04);
    tube(tasset, m.trim, [[-.046, -.116, .026], [0, -.142, .027], [.047, -.125, .027]], .007, 7);
    for (const limb of [rig.forearms[i], rig.shins[i]]) {
      plate(limb, m.metal, [[-.057, .018], [.057, .018], [.063, -.077], [.036, -.22], [0, -.272], [-.048, -.224], [-.062, -.067]], .03, 0, -.036, .061);
      tube(limb, m.edge, [[0, -.076, .083], [0, -.186, .086], [0, -.281, .08]], .008, 7);
    }
  }
  shell(crown, m.metal, [[-.088, .092, .113, -.035], [-.034, .13, .127, -.025], [.078, .128, .132],
    [.166, .118, .102, -.025], [.233, .057, .061, -.034], [.248, 0, 0, -.04]], { facets: 12 });
  plate(crown, m.shade, [[-.11, .116], [0, .133], [.11, .116], [.1, .045], [0, .019], [-.1, .045]], .031, 0, 0, .126);
  for (const y of [.045, .076, .106]) tube(crown, m.edge, [[-.107, y, .125], [0, y + .005, .158], [.107, y, .125]], .008, 8);
  const shield = [[-.223, .289], [-.17, .36], [0, .413], [.17, .36], [.223, .289], [.237, -.269], [0, -.413], [-.237, -.269]];
  plate(offhand, m.edge, shield, .061, 0, 0, .052, .012);
  plate(offhand, m.cloth, shield.map(([x, y]) => [x * .9, y * .91]), .023, 0, 0, .092);
  plate(offhand, m.trim, [[0, .308], [.104, .203], [.073, .191], [0, .247], [-.073, .191], [-.104, .203]], .012, 0, 0, .115, .005);
  tube(offhand, m.metal, [[0, -.327, .107], [0, -.054, .154], [0, .096, .132], [0, .251, .117]], .026);
  for (const side of [-1, 1]) for (const y of [-.24, -.051, .13, .265]) rivet(offhand, m.trim, side * .174, y, .114);
  shieldGrip(offhand, m.leather, .15, true);
  swordGrip(weapon, m);
  plate(weapon, m.edge, [[-.052, .14], [.051, .14], [.048, .77], [0, .902], [-.046, .768]], .025, 0, 0, 0, .007);
  plate(weapon, m.shade, [[-.016, .18], [.016, .18], [.013, .739], [0, .791], [-.013, .739]], .004, 0, 0, .02, .001);
  tube(weapon, m.trim, [[-.138, .17, 0], [-.082, .117, 0], [.082, .117, 0], [.138, .17, 0]], .019);
  return { weapon, offhand };
}
