import { defineNpc, strike } from '../../npc/combat.js';
import { OctahedronGeometry } from 'three';
import { drape, lathe, material, mesh, ring, shell, tube } from '../../npc/mesh.js';
import { belt, bossParts, cape, cuff, face, haft, linenBody, part, plate, rivet, skirt } from '../boss-model.js';

export default defineNpc({
  id: 'amber-cantor',
  buildModel,
  name: '琥珀の詠武士',
  style: '輪石杖の打ち払い',
  tip: '輪石杖が足元に印を刻んだら、光が立ち上がる前に印の外へ移動する。',
  signature: Object.freeze({
    id: 'amber-aftertone',
    label: '輪石の残響',
    cue: '足元に印 · 円の外へ離脱',
    minRange: 0,
    maxRange: 4.4,
    steps: Object.freeze([
      strike('cast', {
        id: 'amber-aftertone-seal', pose: 'cast', label: '輪石杖の刻印', windup: .86, active: .15, recovery: .95,
        reach: 0, advance: 0,
        zone: Object.freeze({ aim: 'target', radius: 1.18, delay: .31, only: true, damage: 1.19, poise: 37, staminaDamage: 64 }),
      }),
    ]),
  }),
  tailoring: { front: 'splitStole', back: 'reliquary', hem: .02, hat: .92, cape: .57 },
  height: 1.83,
  shape: { width: .92, build: .94 },
  palette: { cloth: 0x86613b, metal: 0x4f4c42, trim: 0xffc76a, skin: 0xd8a389 },
  loadout: { armor: 'robe', head: 'widehat', weapon: 'staff', offhand: 'none' },
  combat: {
    hp: 1095, ar: 765, speed: 2.52, pause: .47, souls: 0, stamina: 120, poise: 29,
    attacks: [
      strike('slash', { id: 'chorus-swing', label: '詠杖の横払い', windup: .53, active: .2, recovery: .65, reach: 1.96, advance: .38, arc: 2.11, damage: 1.05, staminaDamage: 64 }),
      strike('thrust', { id: 'measure-beat', label: '拍取りの杖突き', windup: .36, active: .13, recovery: .42, reach: 2.02, minRange: 1.35, advance: .28, damage: .82 }),
      strike('cleave', { id: 'amber-stave', label: '琥珀の打ち下ろし', windup: .82, active: .16, recovery: .74, reach: 1.81, advance: .43, damage: 1.46 }),
    ],
  },
});

function buildModel(rig, npc) {
  const m = bossParts(rig, npc);
  const { torso, crown, weapon, offhand } = m;
  const ivory = material(0xd0a167, .08, .77);
  const amber = material(0xe9ad47, .21, .29);
  amber.emissive.setHex(0x9c4d0a);
  amber.emissiveIntensity = .32;
  linenBody(torso, m.cloth, .98, 9);
  const mantle = cape(rig, 'flared-ritual-cape', m.lining, ivory, { length: .59, width: .226, tip: .95 });
  const reliquary = part(mantle, 'amber-reliquary', 0, -.202, -.085);
  plate(reliquary, m.trim, [[0, .086], [.066, .035], [.066, -.062], [0, -.102], [-.066, -.062], [-.066, .035]], .052, 0, 0, 0, .011);
  plate(reliquary, m.lining, [[0, .058], [.038, .025], [.039, -.053], [0, -.073], [-.04, -.049], [-.041, .023]], .022, 0, 0, -.036, .004);
  mesh(reliquary, new OctahedronGeometry(.039), amber, 0, -.017, -.048).scale.set(.73, 1.1, .52);
  belt(rig.pelvis, m);
  for (const [index, side] of [-1, 1].entries()) {
    const shoulder = rig.shoulders[index];
    shell(shoulder, m.cloth, [[-.188, .085, .093], [-.161, .116, .121], [-.068, .14, .132],
      [.024, .126, .122], [.069, .075, .07]], { facets: 24, folds: 7, foldDepth: .084 });
    cuff(shoulder, ivory, -.151, .12, .038);
    cuff(rig.forearms[index], m.trim, -.23, .071, .056);
    drape(torso, ivory, [[.462, side * .115 - .026, side * .115 + .026, .105, .004],
      [.366, side * .086 - .038, side * .086 + .038, .164, .008],
      [.226, side * .078 - .039, side * .078 + .039, .173, .008], [.045, side * .069 - .029, side * .069 + .029, .14, .008]], .011);
    for (const y of [.118, .219, .321]) {
      plate(torso, m.lining, [[-.016, 0], [0, .025], [.016, 0], [0, -.025]], .006, side * .075, y, .176 - Math.abs(y - .25) * .10, .003);
    }
    const inner = skirt(rig, 'embroidered-robe-front', m.cloth, side, false, [[0, -.067, .071, .011, .004],
      [-.17, -.104, .111, .039, .022], [-.35, -.122, .146, .051, .037], [-.534, -.125, .172, .068, .042],
      [-.623, -.113, .151, .057, .029]]);
    tube(inner, ivory, [[side * -.045, 0, .03], [side * -.058, -.21, .068], [side * -.052, -.408, .088],
      [side * -.061, -.606, .084]], .009);
    const back = skirt(rig, 'folded-robe-back', m.cloth, side, true, [[0, -.069, .082, -.007, -.005],
      [-.19, -.092, .109, -.033, .016], [-.37, -.123, .14, -.052, .031], [-.61, -.125, .16, -.059, .035]]);
    tube(back, m.lining, [[side * .036, -.039, -.012], [side * .065, -.311, -.067], [side * .092, -.597, -.088]], .012);
  }
  face(crown, m.skin, m.lining, .91);
  const hat = part(crown, 'wide-rimmed-cantor-hat');
  hat.rotation.z = -.10;
  lathe(hat, m.lining, [[0, .139], [.117, .139], [.193, .151], [.256, .177], [.254, .19], [.196, .182],
    [.121, .181], [.109, .232], [.094, .273], [.067, .307], [0, .321]], .85, 0, 0, 0, 28);
  lathe(hat, ivory, [[.211, .161], [.256, .176], [.255, .187], [.223, .181]], .85, 0, 0, 0, 28);
  cuff(hat, m.trim, .207, .116, .035).scale.z = .88;
  rivet(hat, amber, 0, .209, .112, .024);
  haft(weapon, m.leather, m.cloth, m.trim, 1.07, .027);
  const lantern = part(weapon, 'caged-amber-staff-terminal', 0, 1.139);
  ring(lantern, m.trim, .104, .017, 0, 0, 0, 12);
  ring(lantern, m.trim, .093, .009, 0, 0, 0, 12).rotation.y = Math.PI * .5;
  const stone = mesh(lantern, new OctahedronGeometry(.062), amber);
  stone.scale.set(.79, 1.18, .81);
  stone.rotation.y = Math.PI / 7;
  return { weapon, offhand, cape: mantle };
}
