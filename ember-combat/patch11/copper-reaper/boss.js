import { defineNpc, strike } from '../../npc/combat.js';
import { material, shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cape, cuff, haft, linenBody, part, plate, rivet } from '../boss-model.js';

export default defineNpc({
  id: 'copper-reaper',
  buildModel,
  name: '緑青の刈り手',
  style: '長柄斧の広い薙ぎ',
  tip: '外から内、内から外へ長柄斧が返る。初撃をかわしても、長く溜める二撃目を待つ。',
  signature: Object.freeze({
    id: 'verdig-double-harvest',
    label: '緑青の往復刈り',
    cue: '両方向から薙ぎ · 二撃目は遅い',
    minRange: 0,
    maxRange: 2.7,
    steps: Object.freeze([
      strike('slash', { id: 'verdig-double-harvest-out', pose: 'pivot', label: '長柄斧の外刈り', windup: .54, active: .22, recovery: .17, reach: 2.17, advance: .49, arc: 2.7, damage: .94, poise: 27, continuous: true }),
      strike('backcut', { id: 'verdig-double-harvest-back', pose: 'pivot', label: '長柄斧の刈り戻し', windup: .81, active: .24, recovery: .9, reach: 2.26, advance: .29, arc: 3.03, damage: 1.38, poise: 48 }),
    ]),
  }),
  tailoring: { front: 'hipLames', back: 'neckPlates', hem: -.05, hat: 1.02, cape: .32 },
  height: 1.98,
  shape: { width: 1.05, build: 1.09 },
  palette: { cloth: 0x41635b, metal: 0x8b6651, trim: 0x91c18b, skin: 0xc88d66 },
  loadout: { armor: 'lamellar', head: 'crested', weapon: 'poleaxe', offhand: 'none' },
  combat: {
    hp: 1320, ar: 765, speed: 2.49, pause: .54, souls: 0, stamina: 123, poise: 48,
    attacks: [
      strike('hook', { id: 'verdig-sweep', label: '緑青の大薙ぎ', windup: .66, active: .24, recovery: .77, reach: 2.1, advance: .48, arc: 2.77, damage: 1.18, poise: 37 }),
      strike('thrust', { id: 'beak-entry', label: '嘴刃の踏み込み', windup: .49, active: .14, recovery: .5, reach: 2.29, minRange: 1.65, advance: .56, damage: .92 }),
      strike('cleave', { id: 'row-cutter', label: '畝割り', windup: .81, active: .16, recovery: .69, reach: 1.94, advance: .34, damage: 1.42 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  const patina = material(0x467f68, .28, .64);
  const copper = material(0xbe8b66, .54, .49);
  const scale = [[-.042, .028], [.038, .028], [.039, -.021], [.027, -.036], [-.026, -.038], [-.041, -.021]];
  linenBody(torso, m.lining, 1.02);
  for (let row = 0; row < 5; row++) {
    for (let column = -2; column <= 2; column++) {
      const spacing = row > 1 ? .078 : .073;
      const x = column * spacing + (row % 2 ? .014 : -.012);
      const y = .096 + row * .067;
      const facing = x * 2.45;
      const z = .166 - x * x * 2;
      const tile = part(torso, 'laced-copper-lamella', x, y, z);
      tile.rotation.y = facing;
      plate(tile, (row + column + 8) % 3 === 0 ? copper : patina, scale, .013, 0, 0, 0, .004);
      rivet(tile, copper, 0, .019, .011, .006);
    }
  }
  belt(rig.pelvis, m);
  for (const [index, side] of [-1, 1].entries()) {
    const shoulder = rig.shoulders[index];
    for (let i = 0; i < 4; i++) {
      const y = .043 - i * .052;
      const size = .128 - i * .009;
      shell(shoulder, i % 2 ? m.metal : patina, [[y - .05, size * .98, size * .99],
        [y - .039, size * 1.08, size * 1.02], [y, size * .95, size * .97]], { facets: 10 });
      rivet(shoulder, copper, side * .051, y - .031, size * .99, .008);
    }
    const hip = part(rig.thighs[index], 'laced-hip-lames', side * .037, -.068, .103);
    for (let i = 0; i < 3; i++) {
      plate(hip, i % 2 ? patina : copper, [[-.059, .021], [.071, .023], [.078, -.034], [-.061, -.038]], .025, 0, -.051 * i);
    }
    cuff(rig.forearms[index], patina, -.174, .08, .16);
    cuff(rig.shins[index], m.metal, -.178, .086, .174);
  }
  const mantle = cape(rig, 'short-rear-shoulder-drape', m.cloth, m.trim, { length: .34, width: .181, tip: .81 });
  for (let i = 0; i < 3; i++) {
    plate(torso, i % 2 ? m.metal : patina, [[-.113, .035], [.113, .035], [.097, -.031], [-.097, -.031]], .041,
      0, .445 - i * .049, -.164 - i * .011);
  }
  shell(crown, m.metal, [[-.052, .104, .099, -.023], [.031, .124, .12], [.137, .125, .104],
    [.21, .085, .071, -.02], [.249, .034, .039, -.027], [.258, 0, 0, -.028]], { facets: 14 });
  plate(crown, m.shade, [[-.105, .115], [0, .127], [.105, .115], [.081, .039], [0, .024], [-.081, .039]], .023, 0, 0, .119);
  tube(crown, copper, [[-.105, .09, .113], [0, .087, .151], [.105, .09, .113]], .009, 11);
  const crest = part(crown, 'raised-copper-crest', 0, .213, -.038);
  crest.rotation.y = Math.PI / 2;
  plate(crest, patina, [[-.085, -.037], [-.044, .036], [.013, .09], [.117, .125], [.172, .075], [.12, .01], [.096, -.089]], .028);
  tube(crest, copper, [[-.044, .035, .018], [.021, .087, .018], [.116, .126, .018], [.17, .074, .018]], .009, 10);
  haft(weapon, m.leather, m.shade, copper, 1.10, .031);
  plate(weapon, m.edge, [[-.174, .055], [-.057, .087], [.095, .079], [.243, .171], [.309, .104],
    [.301, -.038], [.222, -.163], [.166, -.106], [.067, -.065], [-.116, -.069]], .046, 0, 1.03, 0, .011);
  plate(weapon, patina, [[-.126, .04], [.074, .049], [.249, .136], [.268, .086], [.256, -.023], [.214, -.105], [.171, -.071], [.041, -.04]], .012, 0, 1.028, .031);
  plate(weapon, copper, [[-.043, 1.063], [.043, 1.066], [.031, 1.214], [0, 1.361], [-.032, 1.219]], .036, 0, 0, 0, .005);
  return { weapon, offhand, cape: mantle };
}
