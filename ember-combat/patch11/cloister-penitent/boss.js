import { defineNpc, strike } from '../../npc/combat.js';
import { drape, lathe, ring, shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cape, cuff, haft, linenBody, plate, rivet, shieldGrip } from '../boss-model.js';

export default defineNpc({
  id: 'cloister-penitent',
  buildModel,
  name: '回廊の贖罪人',
  style: '手斧と円盾',
  tip: '掲げた円盾に攻撃を受け止められると、低い斧が返ってくる。退くか側面へ回る。',
  signature: Object.freeze({
    id: 'cloister-vow',
    label: '円盾の誓い',
    cue: '円盾で受け止める構え · 側面へ',
    minRange: 0,
    maxRange: 2.24,
    trigger: 'attack',
    steps: Object.freeze([
      strike('bash', { id: 'cloister-vow-shield', pose: 'brace', label: '誓いの盾構え', windup: .64, active: .1, recovery: .11, reach: 0, advance: 0, guarded: true, stance: true, followUp: 'blocked' }),
      strike('hook', { id: 'cloister-vow-hook', pose: 'brace', label: '誓いの返し鉤', windup: .35, active: .2, recovery: .85, reach: 1.6, advance: .38, arc: 2.07, damage: 1.49, poise: 43 }),
    ]),
  }),
  tailoring: { front: 'veil', back: 'stole', hem: -.11, hat: 1.03, cape: .66 },
  height: 1.81,
  shape: { width: 1.04, build: 1.02 },
  palette: { cloth: 0x503e49, metal: 0x7f655f, trim: 0xc78979, skin: 0xb27c62 },
  loadout: { armor: 'brigandine', head: 'hood', weapon: 'axe', offhand: 'round' },
  combat: {
    hp: 1224, ar: 765, speed: 2.51, pause: .66, souls: 0, stamina: 110, poise: 45,
    attacks: [
      strike('hook', { id: 'cloister-hook', label: '回廊の鉤払い', windup: .52, recovery: .53, reach: 1.61, advance: .43, arc: 1.83, damage: 1.05, poise: 31, staminaDamage: 58 }),
      strike('bash', { id: 'round-bump', label: '円盾の押し返し', windup: .32, active: .12, recovery: .45, reach: 1.2, advance: .32, damage: .69, staminaDamage: 57, unparryable: true }),
      strike('cleave', { id: 'votive-chop', label: '誓い割り', windup: .75, active: .18, recovery: .87, reach: 1.7, advance: .32, damage: 1.54, poise: 58, staminaDamage: 69 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  linenBody(torso, m.cloth, 1.03, 5);
  shell(torso, m.lining, [[.05, .185, .13], [.19, .225, .161], [.34, .234, .153], [.418, .201, .136]], { facets: 16 });
  for (const side of [-1, 1]) {
    tube(torso, m.leather, [[side * .194, .432, .063], [side * .184, .288, .126], [side * .143, .105, .138]], .013);
    for (let row = 0; row < 4; row++) {
      for (const x of [.067, .128, .165]) rivet(torso, m.trim, side * x, .097 + row * .078, .166 - x * x * 1.35, .008);
    }
  }
  const mantle = cape(rig, 'folded-cloister-mantle', m.cloth, m.lining, { length: .69, width: .233, slope: .041, tip: .97 });
  drape(mantle, m.lining, [[-.033, -.053, .055, -.032, -.004], [-.191, -.063, .069, -.1, -.016],
    [-.379, -.065, .088, -.143, -.021], [-.625, -.063, .07, -.139, -.019]], .015);
  tube(mantle, m.trim, [[0, -.115, -.087], [0, -.32, -.143], [0, -.576, -.157]], .009);
  belt(rig.pelvis, m);
  for (const [index, side] of [-1, 1].entries()) {
    const shoulder = rig.shoulders[index];
    shell(shoulder, m.cloth, [[-.154, .095, .103], [-.103, .123, .113], [-.003, .133, .131],
      [.058, .111, .103], [.079, .039, .04]], { facets: 18, folds: 5, foldDepth: .067 });
    tube(shoulder, m.lining, [[side * -.095, -.13, .053], [side * .002, -.13, .122], [side * .095, -.102, .066]], .012);
    cuff(rig.forearms[index], m.metal, -.183, .074, .113);
    cuff(rig.shins[index], m.leather, -.116, .081, .082);
  }
  shell(crown, m.cloth, [[-.099, .085, .119, -.008], [-.04, .124, .128, -.012], [.068, .121, .132, -.016],
    [.158, .107, .111, -.027], [.231, .068, .074, -.05], [.293, .016, .026, -.069], [.305, 0, 0, -.073]], { facets: 20, folds: 4, foldDepth: .044 });
  plate(crown, m.leather, [[-.092, .049], [-.084, .118], [-.035, .179], [0, .195], [.042, .174], [.084, .116],
    [.09, .055], [.049, -.031], [0, -.065], [-.062, -.029]], .016, 0, 0, .119);
  drape(crown, m.lining, [[.071, -.078, .08, .135, .005], [.034, -.081, .081, .14, .011],
    [-.015, -.071, .073, .146, .008], [-.071, -.055, .051, .135, .007]], .011);
  for (const side of [-1, 1]) {
    tube(crown, m.trim, [[0, .205, .092], [side * .063, .159, .115], [side * .097, .084, .125], [side * .085, .017, .115]], .008, 9);
  }
  haft(weapon, m.leather, m.lining, m.trim, .675, .026);
  plate(weapon, m.edge, [[-.149, .049], [-.039, .07], [.091, .101], [.198, .154], [.244, .045],
    [.218, -.107], [.127, -.143], [.065, -.059], [-.135, -.061]], .042, 0, .617, 0, .009);
  plate(weapon, m.shade, [[-.097, .044], [.106, .072], [.179, .113], [.197, .043], [.178, -.062], [.13, -.096], [.065, -.042]], .011, 0, .614, .026);
  const shield = lathe(offhand, m.lining, [[0, .025], [.237, .028], [.282, .046], [.292, .071], [.272, .094],
    [.215, .114], [.132, .13], [.053, .144], [0, .148]], 1, 0, 0, 0, 30);
  shield.rotation.x = Math.PI / 2;
  ring(offhand, m.metal, .279, .016, 0, 0, .076, 30);
  ring(offhand, m.trim, .236, .008, 0, 0, .108, 28);
  ring(offhand, m.trim, .078, .011, 0, 0, .146, 20);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    rivet(offhand, m.trim, .26 * Math.cos(angle), .26 * Math.sin(angle), .105, .011);
  }
  plate(offhand, m.trim, [[0, .185], [.027, .059], [.175, 0], [.027, -.059], [0, -.185], [-.027, -.059], [-.175, 0], [-.027, .059]], .009, 0, 0, .137, .003);
  shieldGrip(offhand, m.leather, .113, true);
  return { weapon, offhand, cape: mantle };
}
