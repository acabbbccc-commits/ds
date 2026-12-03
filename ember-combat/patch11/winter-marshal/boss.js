import { defineNpc, strike } from '../../npc/combat.js';
import { drape, material, shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cape, cuff, face, part, plate, rivet, skirt, swordGrip } from '../boss-model.js';

export default defineNpc({
  id: 'winter-marshal',
  buildModel,
  name: '冬枝の隊長',
  style: '湾刀の緩急',
  tip: '体力が減ると返し刃から突き、大払いへ続ける。最後の溜めを見てからかわす。',
  signature: Object.freeze({
    id: 'winter-three-measures',
    label: '冬境の三拍',
    cue: '三連撃 · 最後の大払いまで待つ',
    minRange: 0,
    maxRange: 2.35,
    phaseAt: .55,
    steps: Object.freeze([
      strike('backcut', { id: 'winter-three-measures-return', pose: 'rhythm', label: '初雪の返し刃', windup: .51, active: .17, recovery: .14, reach: 1.71, approach: .2, advance: .42, arc: 1.78, damage: .84, poise: 24 }),
      strike('thrust', { id: 'winter-three-measures-point', pose: 'rhythm', label: '凍枝の突き', windup: .39, active: .15, recovery: .19, reach: 1.79, advance: .37, damage: .91, poise: 31 }),
      strike('slash', { id: 'winter-three-measures-finish', pose: 'rhythm', label: '冬境の決め払い', windup: .97, active: .23, recovery: 1.02, reach: 2.04, advance: .39, arc: 2.74, damage: 1.45, poise: 49, staminaDamage: 72 }),
    ]),
  }),
  tailoring: { front: 'shoulderLames', back: 'broad', hem: -.02, hat: 1.03, cape: .81 },
  height: 1.93,
  shape: { width: 1.07, build: 1.06 },
  palette: { cloth: 0x23385a, metal: 0x7186a0, trim: 0xd3e6fb, skin: 0x94715e },
  loadout: { armor: 'segmented', head: 'coif', weapon: 'saber', offhand: 'none' },
  combat: {
    hp: 1425, ar: 765, speed: 2.88, pause: .42, souls: 0, stamina: 126, poise: 52,
    attacks: [
      strike('backcut', { id: 'winter-return', label: '枯枝の返し', windup: .3, active: .14, recovery: .44, reach: 1.66, advance: .4, arc: 1.67, damage: .93 }),
      strike('thrust', { id: 'saber-entry', label: '隊列抜け', windup: .47, active: .14, recovery: .52, reach: 1.79, minRange: .92, advance: .74, damage: 1.15 }),
      strike('slash', { id: 'snowline-cleaver', label: '冬境の大払い', windup: .86, active: .23, recovery: .75, reach: 1.94, advance: .54, arc: 2.52, damage: 1.51, poise: 44, staminaDamage: 60 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  const fur = material(0xb5c2c9, .02, .95);
  shell(torso, m.shade, [[.012, .179, .115], [.142, .21, .142], [.275, .252, .166],
    [.398, .243, .161], [.461, .174, .111], [.51, .085, .078]], { facets: 12 });
  for (const side of [-1, 1]) {
    const fitted = part(torso, 'winter-cuirass-lames', 0, 0, .157);
    fitted.rotation.y = side * .23;
    for (let i = 0; i < 4; i++) {
      const width = .156 + i * .014;
      const lame = [[.011, -.032], [width, -.019], [width + .021, .031], [width * .65, .021], [.01, .038]];
      plate(fitted, i % 2 ? m.metal : m.edge, lame.map(([x, y]) => [side * x, y]), .022, 0, .124 + .067 * i, .008 + .01 * i, .006);
    }
    rivet(torso, m.trim, side * .133, .426, .123, .022);
    tube(torso, fur, [[side * .144, .432, .119], [side * .176, .469, .025], [side * .173, .437, -.113]], .029);
  }
  const mantle = cape(rig, 'broad-winter-command-cape', m.cloth, m.trim, { length: .82, width: .274, slope: .055, tip: .92 });
  drape(mantle, m.lining, [[-.022, -.064, .063, -.033, -.005], [-.191, -.095, .096, -.084, -.009],
    [-.406, -.097, .088, -.142, -.021], [-.706, -.059, .065, -.166, -.023]], .013);
  tube(mantle, m.trim, [[0, -.2, -.09], [0, -.399, -.171], [0, -.611, -.182]], .01, 9);
  for (const side of [-1, 1]) {
    tube(mantle, m.trim, [[0, -.48, -.188], [side * .047, -.398, -.18], [side * .081, -.359, -.167]], .008, 7);
    tube(mantle, m.trim, [[0, -.522, -.179], [side * .053, -.463, -.182], [side * .104, -.446, -.165]], .006, 7);
  }
  belt(rig.pelvis, m);
  for (const [index, side] of [-1, 1].entries()) {
    const shoulder = rig.shoulders[index];
    for (let i = 0; i < 4; i++) {
      const radius = .137 - i * .012;
      const height = .106 - i * .068;
      shell(shoulder, i === 0 ? fur : i % 2 ? m.metal : m.edge,
        [[height - .077, radius, radius * .91], [height - .05, radius * 1.12, radius], [height, radius * .85, radius * .8]], { facets: 9 });
    }
    const leg = skirt(rig, 'marshal-tasset-banner', m.cloth, side, false, [[0, -.063, .089, .004, .005],
      [-.123, -.063, .091, .019, .017], [-.25, -.051, .083, .024, .02], [-.315, -.025, .047, .018, .022]]);
    tube(leg, m.trim, [[side * .045, -.017, .011], [side * .047, -.169, .039], [side * .028, -.287, .041]], .008, 6);
    cuff(rig.forearms[index], m.shade, -.18, .083, .157);
    cuff(rig.forearms[index], m.trim, -.247, .084, .03);
    plate(rig.shins[index], m.metal, [[-.055, -.034], [0, .031], [.056, -.035], [.047, -.257], [0, -.291], [-.041, -.256]], .028, 0, -.042, .071);
  }
  face(crown, m.skin, m.shade);
  shell(crown, m.lining, [[-.08, .096, .109, -.042], [-.022, .122, .104, -.035], [.099, .121, .09, -.036],
    [.157, .103, .094, -.019], [.216, .068, .07, -.017], [.237, 0, 0, -.023]], { facets: 18, folds: 5, foldDepth: .047 });
  for (const side of [-1, 1]) tube(crown, fur, [[0, .19, .075], [side * .067, .162, .104],
    [side * .108, .068, .073], [side * .08, -.049, .077]], .016, 10);
  plate(crown, m.trim, [[-.099, .139], [-.065, .169], [0, .194], [.065, .169], [.099, .139], [0, .153]], .013, 0, 0, .091, .003);
  swordGrip(weapon, m, .138);
  plate(weapon, m.edge, [[-.046, .145], [.047, .146], [.069, .364], [.126, .574], [.185, .688], [.232, .773],
    [.151, .743], [.047, .644], [-.016, .51], [-.048, .353]], .026, 0, 0, 0, .007);
  plate(weapon, m.metal, [[-.027, .186], [.014, .185], [.043, .389], [.091, .561], [.152, .687], [.088, .631], [.031, .525], [-.007, .389]], .005, 0, 0, .023, .002);
  tube(weapon, m.trim, [[-.133, .169, 0], [-.075, .134, 0], [.05, .126, 0], [.115, .146, 0], [.127, .201, 0]], .017);
  tube(weapon, m.trim, [[.117, .145, 0], [.087, -.036, 0], [.046, -.132, 0], [.005, -.173, 0]], .012);
  return { weapon, offhand, cape: mantle };
}
