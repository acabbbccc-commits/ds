import { defineNpc, strike } from '../../npc/combat.js';
import { drape, lathe, material, oval, ring, shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cuff, face, haft, linenBody, plate, rivet, skirt } from '../boss-model.js';

export default defineNpc({
  id: 'cinder-forgemaster',
  buildModel,
  name: '炉床の槌匠',
  style: '大槌の溜め打ち',
  tip: '大槌を高く保持すると着地点に衝撃が走る。足元の予兆から出て、打撃後に攻める。',
  signature: Object.freeze({
    id: 'furnace-crater',
    label: '炉心落とし',
    cue: '溜め打ち · 衝撃の範囲から離脱',
    minRange: 0,
    maxRange: 2.65,
    steps: Object.freeze([
      strike('cleave', {
        id: 'furnace-crater-slam', pose: 'slam', label: '炉心の落槌', windup: 1.16, active: .18, recovery: 1.06,
        reach: 1.62, advance: .27, damage: 1.46, poise: 58, staminaDamage: 81,
        zone: Object.freeze({ radius: 1.71, offset: 1.02, delay: .12, damage: 1.17 }),
      }),
    ]),
  }),
  tailoring: { front: 'leatherBib', back: 'hammerLoop', hem: -.06, hat: 1, cape: 0 },
  height: 2.02,
  shape: { width: 1.21, build: 1.15 },
  palette: { cloth: 0x833b2d, metal: 0x514a42, trim: 0xf28d50, skin: 0xc08261 },
  loadout: { armor: 'apron', head: 'wrap', weapon: 'maul', offhand: 'none' },
  combat: {
    hp: 1530, ar: 765, speed: 2.15, pause: .48, souls: 0, stamina: 125, poise: 61,
    attacks: [
      strike('cleave', { id: 'furnace-drop', label: '火床の落槌', windup: 1.12, active: .2, recovery: 1.03, reach: 1.86, advance: .4, damage: 1.66, poise: 66, staminaDamage: 78 }),
      strike('backcut', { id: 'slag-sweep', label: '鉱滓払い', windup: .66, active: .23, recovery: .68, reach: 1.79, arc: 2.25, damage: 1.06, poise: 40, staminaDamage: 49 }),
      strike('thrust', { id: 'maul-haft', label: '石突き押し', windup: .46, recovery: .48, reach: 1.48, advance: .25, damage: .77, staminaDamage: 53 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  const soot = material(0x332420, .05, .89);
  const hide = material(0x6c3a29, .025, .86);
  linenBody(torso, m.cloth, 1.1, 5);
  drape(torso, hide, [[.318, -.092, .083, .148, .008], [.236, -.114, .124, .174, .012],
    [.12, -.124, .142, .158, .013], [.018, -.15, .157, .147, .006]], .027);
  for (const side of [-1, 1]) {
    tube(torso, m.leather, [[side * .077, .293, .173], [side * .101, .395, .158],
      [side * .15, .456, .065], [side * .134, .453, -.083], [side * .055, .275, -.156]], .021);
    for (const y of [.102, .212, .303]) rivet(torso, m.trim, side * .094, y, .184, .009);
    const forearm = rig.forearms[side < 0 ? 0 : 1];
    shell(forearm, hide, [[-.272, .077, .074], [-.211, .092, .075], [-.1, .09, .087], [-.045, .069, .07]], { facets: 10 });
    cuff(forearm, soot, -.097, .095, .05);
    cuff(forearm, m.trim, -.248, .085, .022);
    oval(rig.shoulders[side < 0 ? 0 : 1], m.skin, .095, .113, .091, 0, -.137);
  }
  belt(rig.pelvis, m, 1.09);
  skirt(rig, 'heavy-leather-apron', hide, 0, false, [[0, -.165, .166, .027, .006], [-.115, -.178, .192, .034, .014],
    [-.22, -.201, .198, .033, .018], [-.321, -.203, .214, .042, .013], [-.393, -.195, .192, .031, .015]]);
  ring(rig.pelvis, soot, .077, .016, 0, -.078, -.167, 16);
  ring(rig.pelvis, m.metal, .063, .011, 0, -.091, -.181, 12);
  face(crown, m.skin, soot, 1.05);
  lathe(crown, soot, [[.093, .122], [.12, .131], [.118, .188], [.084, .213], [0, .229]], 1.01);
  tube(crown, m.trim, [[-.108, .112, .071], [0, .138, .098], [.114, .144, .052]], .009, 10);
  for (const side of [-1, 1]) {
    ring(crown, m.metal, .036, .008, side * .045, .094, .095, 12);
    oval(crown, soot, .031, .031, .01, side * .045, .094, .095);
    oval(crown, m.trim, .02, .02, .011, side * .047, .094, .101);
  }
  haft(weapon, soot, hide, m.trim, .83, .035);
  const hammer = [[-.254, -.078], [-.199, -.111], [.185, -.11], [.243, -.065], [.223, .086], [.165, .121], [-.203, .1]];
  plate(weapon, m.shade, hammer, .209, 0, .797, 0, .012);
  for (const side of [-1, 1]) {
    const cap = plate(weapon, m.metal, [[-.11, -.065], [-.079, -.105], [.081, -.105], [.112, -.063], [.108, .075], [.074, .104], [-.084, .104], [-.111, .071]], .032, side * .22, .797);
    cap.rotation.y = Math.PI / 2;
    const band = plate(weapon, m.trim, [[-.112, -.098], [.112, -.098], [.112, .099], [-.112, .099]], .021, side * .114, .801, 0, .009);
    band.rotation.y = Math.PI / 2;
    rivet(weapon, m.trim, side * .056, .799, .122, .016);
  }
  return { weapon, offhand };
}
