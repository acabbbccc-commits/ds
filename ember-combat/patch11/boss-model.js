import { ExtrudeGeometry, Shape } from 'three';
import { group, lathe, material, mesh, oval, shell, drape, tube } from '../npc/mesh.js';

export function part(parent, name, x = 0, y = 0, z = 0) {
  const node = group(parent, x, y, z);
  node.name = name;
  return node;
}

export function bossParts(rig, npc) {
  const { palette, loadout } = npc;
  const metal = material(palette.metal, .59, .43);
  const shade = metal.clone();
  shade.color.multiplyScalar(.48);
  const cloth = material(palette.cloth, .015, .88);
  const lining = cloth.clone();
  lining.color.multiplyScalar(.49);
  return {
    torso: part(rig.chest, `armor:${loadout.armor}`),
    crown: part(rig.head, `headgear:${loadout.head}`),
    weapon: part(null, `weapon:${loadout.weapon}`),
    offhand: part(null, `offhand:${loadout.offhand}`),
    cloth, lining, metal, shade,
    trim: material(palette.trim, .48, .46),
    edge: material(0xb6c5cc, .66, .32),
    leather: material(0x443029, .02, .88),
    skin: material(palette.skin, .015, .81),
  };
}

export function plate(parent, surface, outline, depth, x = 0, y = 0, z = 0, bevel = .008) {
  const shape = new Shape();
  for (const [index, [px, py]] of outline.entries()) {
    if (index === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
  return mesh(parent, geometry, surface, x, y, z - depth * .5);
}

export function belt(hip, mats, width = 1) {
  const leather = lathe(hip, mats.leather, [[.177, -.04], [.203, -.036], [.208, .011], [.186, .023]], .72);
  leather.scale.x = width;
  plate(hip, mats.trim, [[-.049, -.025], [.044, -.025], [.052, 0], [.035, .025], [-.042, .025], [-.054, 0]], .012, 0, -.004, .157, .004);
}

export function cuff(parent, surface, y, radius, height = .04) {
  return lathe(parent, surface, [
    [radius * .85, y - height / 2], [radius, y - height * .29],
    [radius * 1.018, y + height * .34], [radius * .85, y + height / 2],
  ], 1, 0, 0, 0, 12);
}

export function rivet(parent, surface, x, y, z, r = .012) {
  return oval(parent, surface, r, r, r * .58, x, y, z);
}

export function linenBody(parent, surface, width = 1, folds = 6) {
  const node = shell(parent, surface, [
    [.026, .173, .121], [.13, .195, .132], [.25, .224, .156],
    [.385, .226, .145], [.448, .177, .108, -.009], [.51, .077, .07, -.008],
  ], { facets: 24, folds, foldDepth: .05 });
  node.scale.x = width;
  return node;
}

export function face(parent, skin, shadow, width = 1) {
  const features = group(parent);
  features.scale.x = width;
  shell(features, skin, [[-.045, .024, .021, .031], [-.029, .066, .057, .024],
    [.019, .086, .077, .016], [.075, .098, .089], [.129, .093, .09, -.009],
    [.184, .079, .068, -.017], [.212, .047, .041, -.024], [.219, 0, 0, -.028]], { facets: 22 });
  for (const side of [-1, 1]) {
    oval(features, shadow, .021, .008, .01, side * .044, .089, .08);
    oval(features, skin, .018, .03, .019, side * .092, .062, -.012);
    tube(features, skin, [[side * .02, .101, .091], [side * .042, .103, .089], [side * .066, .097, .078]], .007, 6);
  }
  plate(features, skin, [[-.017, -.008], [-.01, .029], [.01, .029], [.018, -.008], [0, -.016]], .023, 0, .062, .093, .006);
  tube(features, shadow, [[-.024, .016, .095], [0, .012, .102], [.024, .016, .095]], .0038, 6);
  return features;
}

export function skirt(rig, name, surface, side, back, sections) {
  const node = part(rig.pelvis, name, side * .115, -.015, back ? -.136 : .136);
  drape(node, surface, sections, .016);
  rig.clothPanels.push({ node, side, back });
  return node;
}

export function cape(rig, name, surface, border, { length, width, slope = .015, tip = .88 }) {
  const node = part(rig.chest, name, 0, .425, -.125);
  for (const side of [-1, 1]) {
    const half = part(node, 'cape-fold', side * width * .46, 0, 0);
    half.rotation.y = -side * .17;
    const hem = length * (side < 0 ? tip : 1);
    drape(half, surface, [[0, -width * .39, width * .44, 0, -.007],
      [-hem * .17, -width * .5, width * .5, -.043, -.012],
      [-hem * .53, -width * .54, width * .55, -.049 - slope, -.027],
      [-hem * .81, -width * .54, width * .63, -.07 - slope, -.041],
      [-hem, -width * .51, width * .54, -.078 - slope, -.031]], .018);
    tube(half, border, [[side * width * .37, -.017, -.007], [side * width * .48, -.55 * hem, -.044 - slope],
      [side * width * .5, -.96 * hem, -.064 - slope]], .008, 8);
  }
  return node;
}

export function haft(root, material, wrap, fittings, reach, radius = .027) {
  lathe(root, material, [[0, -.31], [radius, -.31], [radius, -.275], [radius * .92, .08],
    [radius * .76, reach], [0, reach]], .94, 0, 0, 0, 12);
  lathe(root, wrap, [[radius, -.232], [radius * 1.2, -.213], [radius * 1.14, .075], [radius, .087]], .98, 0, 0, 0, 12);
  for (const y of [-.265, .083, reach - .045]) cuff(root, fittings, y, radius * 1.22, .026);
  const seam = Array.from({ length: 21 }, (_, i) => [radius * 1.16 * Math.cos(i * Math.PI / 2),
    -.212 + i * .014, radius * 1.16 * Math.sin(i * Math.PI / 2)]);
  tube(root, fittings, seam, .0029, 42);
}

export function swordGrip(root, mats, length = .116) {
  lathe(root, mats.leather, [[0, -.184], [.029, -.18], [.029, -.125], [.032, -.044], [.028, length]], .88, 0, 0, 0, 12);
  for (const y of [-.147, -.108, -.069, -.03, .008, .047]) cuff(root, mats.trim, y, .03, .011);
  lathe(root, mats.metal, [[0, -.227], [.026, -.227], [.04, -.199], [.032, -.166], [.025, -.16]], .88, 0, 0, 0, 8);
}

export function shieldGrip(root, surface, size = .11, full = false) {
  tube(root, surface, [[-.018, -size, .04], [-.018, -size * .66, -.025], [-.018, size * .66, -.025], [-.018, size, .04]], .013);
  if (full) tube(root, surface, [[.097, -size * 1.22, .04], [.107, -size * .85, -.025],
    [.11, size * .84, -.023], [.106, size * 1.21, .04]], .017);
}
