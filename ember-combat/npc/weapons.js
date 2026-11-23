import { BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, OctahedronGeometry, Shape, Vector3 } from 'three';
import { box, cutout, group, lathe, material, mesh, oval, ring, tube } from './mesh.js';

export const weapons = Object.freeze({
  sword: '港造りの片手剣', saber: '反り身の隊商刀', rapier: '細身の環鍔剣', dagger: 'くさび形の短刀',
  cleaver: '角刃の鉈', axe: '片刃の手斧', poleaxe: '嘴刃の長柄斧', spear: '三稜の長槍',
  mace: '六枚羽根の戦棍', hammer: '角頭の槌', maul: '二重帯の大槌',
  staff: '輪石杖', wand: '四角石の短杖', crook: '曲がり柄の園杖', bow: '積層弓',
});

const blades = {
  sword:  [[.13, -.055, .055, .018], [.30, -.051, .051, .018], [.72, -.046, .046, .014], [.9, 0, 0, 0]],
  saber:  [[.145, -.041, .043, .017], [.39, -.029, .071, .018], [.56, .018, .116, .016], [.69, .083, .16, .011], [.81, .195, .195, 0]],
  rapier: [[.12, -.022, .022, .015], [.41, -.018, .018, .015], [.89, -.012, .012, .009], [1.01, 0, 0, 0]],
  dagger: [[.085, -.045, .045, .015], [.22, -.04, .04, .017], [.35, -.032, .033, .012], [.48, 0, 0, 0]],
  cleaver: [[.095, -.055, .04, .016], [.16, -.055, .093, .018], [.47, -.054, .105, .019], [.54, -.04, .066, .012], [.57, .043, .043, 0]],
};

function forgedBlade(root, surface, sections, y = 0) {
  const crossSections = sections.map(([height, left, right, ridge]) => {
    const center = (left + right) / 2;
    return [[left, height, 0], [center, height, ridge], [right, height, 0], [center, height, -ridge]];
  });
  const positions = [];
  const triangle = (a, b, c) => positions.push(...a, ...b, ...c);
  const base = crossSections[0];
  triangle(base[0], base[2], base[1]);
  triangle(base[0], base[3], base[2]);
  for (let i = 1; i < crossSections.length; i++) {
    const lower = crossSections[i - 1];
    const upper = crossSections[i];
    for (let face = 0; face < 4; face++) {
      const next = (face + 1) % 4;
      triangle(lower[face], lower[next], upper[next]);
      triangle(lower[face], upper[next], upper[face]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return mesh(root, geometry, surface, 0, y);
}

function beveledMetal(root, surface, outline, thickness, bevel, x = 0, y = 0, z = 0) {
  const shape = new Shape(outline.map(([px, py]) => ({ x: px, y: py })));
  const geometry = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1 });
  return mesh(root, geometry, surface, x, y, z - thickness * .5);
}

function grip(root, mats) {
  lathe(root, mats.grip, [[0, -.19], [.031, -.186], [.026, -.14], [.029, -.028], [.028, .075], [.034, .10], [0, .10]], .88, 0, 0, 0, 12);
  const seam = Array.from({ length: 37 }, (_, index) => {
    const theta = index / 36 * Math.PI * 12;
    return [.03 * Math.cos(theta), -.157 + index / 36 * .234, .0265 * Math.sin(theta)];
  });
  tube(root, mats.wrap, seam, .0034, 72);
  lathe(root, mats.fittings, [[0, -.231], [.019, -.231], [.031, -.215], [.036, -.19], [.025, -.18]], .85, 0, 0, 0, 8);
  for (const seat of [-.165, .08]) {
    lathe(root, mats.fittings, [[.027, seat - .013], [.035, seat - .007], [.032, seat + .009], [.026, seat + .013]], .86, 0, 0, 0, 12);
  }
}

function shaft(root, mats, length) {
  lathe(root, mats.wood, [[0, -.31], [.025, -.31], [.029, -.27], [.0285, 0], [.025, length * .75], [.023, length], [0, length]], .92, 0, 0, 0, 12);
  for (const end of [-.28, length - .09, length - .015]) {
    lathe(root, mats.fittings, [[.023, end - .017], [.033, end - .015], [.034, end + .013], [.023, end + .019]], .9, 0, 0, 0, 10);
  }
  lathe(root, mats.grip, [[.028, -.251], [.034, -.236], [.033, .092], [.028, .115]], .92, 0, 0, 0, 12);
  for (const band of [-.207, -.12, -.033, .054]) {
    ring(root, mats.wrap, .032, .004, 0, band, 0, 12).rotation.x = Math.PI / 2 - .16;
  }
}

function addBowString(root, surface) {
  const unit = new Vector3(0, 1, 0);
  const vector = new Vector3();
  const centre = new Vector3(0, -.024, -.11);
  const geometry = new CylinderGeometry(.0037, .0037, 1, 6);
  const tips = [-.62, .62].map(y => new Vector3(0, y, -.11));
  const halves = tips.map(() => {
    const strand = mesh(root, geometry, surface);
    strand.name = 'bow-string';
    return strand;
  });
  root.userData.setDraw = draw => {
    centre.z = -.11 - draw * .37;
    for (const [index, tip] of tips.entries()) {
      const strand = halves[index];
      vector.subVectors(tip, centre);
      strand.position.copy(centre).lerp(tip, .5);
      strand.scale.y = vector.length();
      strand.quaternion.setFromUnitVectors(unit, vector.normalize());
    }
  };
  root.userData.setDraw(0);
}

const shaftLengths = { axe: .67, poleaxe: 1.1, spear: 1.27, mace: .61, hammer: .61, maul: .83, staff: 1.07, wand: .43, crook: .94 };

export function createWeapon(id, trim = 0xb4a07a, battle = false) {
  if (!Object.hasOwn(weapons, id)) throw new RangeError(`Unknown NPC weapon: ${id}`);
  const root = group();
  root.name = `weapon:${id}`;
  const mats = {
    edge: material(0x9ba9ae, .7, .34),
    inset: material(0x555e61, .53, .49),
    fittings: material(trim, .63, .42),
    wood: material(0x533729, .02, .8),
    grip: material(0x2e2828, .03, .85),
    wrap: material(0x675249, .04, .86),
  };

  if (battle) {
    if (blades[id]) {
      forgedBlade(root, mats.edge, blades[id]);
      const guard = id === 'dagger' || id === 'cleaver' ? .16 : .23;
      box(root, mats.fittings, guard, .038, .044, 0, .12);
    } else if (id === 'bow') {
      tube(root, mats.wood, [[0, -.62, -.11], [0, -.33, .06], [0, 0, .115], [0, .33, .06], [0, .62, -.11]], .035, 8);
      addBowString(root, mats.edge);
    } else {
      const length = shaftLengths[id];
      box(root, mats.wood, .055, length + .27, .058, 0, (length - .27) / 2);
      if (id === 'spear') {
        cutout(root, mats.edge, [[-.09, 0], [0, .34], [.09, 0]], .05, 0, length - .04);
      } else {
        const hammer = ['axe', 'poleaxe', 'hammer', 'maul'].includes(id);
        box(root, hammer ? mats.edge : mats.fittings, hammer ? .3 : .13, .15, .14, 0, length - .03);
      }
    }
  } else if (blades[id]) {
    grip(root, mats);
    forgedBlade(root, mats.edge, blades[id]);
    const span = id === 'dagger' || id === 'cleaver' ? .096 : .13;
    tube(root, mats.fittings, [[-span, .17, -.013], [-span * .58, .12, 0], [span * .58, .12, 0], [span, .17, .015]], .014);
    if (id === 'rapier') {
      ring(root, mats.fittings, .084, .011, 0, .08, 0).rotation.x = Math.PI / 2;
      tube(root, mats.fittings, [[.11, .13, 0], [.096, -.06, 0], [.028, -.17, 0]], .012);
    }
  } else if (id === 'bow') {
    tube(root, mats.wood, [[0, -.62, -.11], [0, -.39, .025], [0, 0, .115], [0, .39, .025], [0, .62, -.11]], .027, 28);
    tube(root, mats.fittings, [[0, -.62, -.12], [0, -.38, .009], [0, 0, .088], [0, .38, .009], [0, .62, -.12]], .012, 28);
    for (const end of [-1, 1]) {
      tube(root, mats.inset, [[0, end * .545, -.071], [0, end * .592, -.092], [0, end * .62, -.11]], .022, 5);
    }
    addBowString(root, mats.edge);
    grip(root, mats);
  } else {
    const length = shaftLengths[id];
    shaft(root, mats, length);
    if (id === 'axe' || id === 'poleaxe') {
      beveledMetal(root, mats.edge, [[-.11, -.13], [.055, -.07], [.24, -.18], [.28, .06], [.19, .18], [.07, .1], [-.17, .1]], .036, .008, 0, length - .065);
      oval(root, mats.fittings, .067, .069, .03, 0, length - .04);
      if (id === 'poleaxe') forgedBlade(root, mats.edge, [[-.07, -.043, .043, .021], [.07, -.033, .033, .014], [.25, 0, 0, 0]], length);
    }
    if (id === 'spear') {
      forgedBlade(root, mats.edge, [[-.045, -.04, .04, .023], [.085, -.096, .096, .032], [.21, -.055, .055, .023], [.38, 0, 0, 0]], length - .02);
    }
    if (id === 'hammer' || id === 'maul') {
      const width = id === 'hammer' ? .33 : .47;
      beveledMetal(root, mats.inset, [[-width / 2, -.086], [width / 2, -.086], [width / 2, .086], [-width / 2, .086]], .173, .013, 0, length - .04);
      for (const side of [-1, 1]) {
        const cap = group(root, side * width * .47, length - .04);
        cap.rotation.y = Math.PI / 2;
        beveledMetal(cap, mats.edge, [[-.091, -.088], [.091, -.088], [.095, .086], [.067, .104], [-.071, .104], [-.095, .076]], .037, .009);
        box(root, mats.fittings, .018, .192, .204, side * width * .28, length - .04);
      }
    }
    if (id === 'mace') {
      oval(root, mats.inset, .08, .106, .08, 0, length);
      for (let i = 0; i < 6; i++) {
        const fin = group(root, 0, length);
        fin.rotation.y = i * Math.PI / 3;
        beveledMetal(fin, mats.edge, [[0, -.11], [.116, -.063], [.12, .06], [.046, .12], [0, .09]], .015, .004);
      }
    }
    if (id === 'staff' || id === 'wand') {
      ring(root, mats.fittings, id === 'wand' ? .058 : .105, .017, 0, length + .08, 0, id === 'wand' ? 4 : 10);
      const gem = mesh(root, new OctahedronGeometry(.053), material(trim, .34, .29), 0, length + .08);
      gem.scale.set(.8, 1, .77);
      gem.rotation.y = Math.PI / 8;
    }
    if (id === 'crook') {
      tube(root, mats.wood, [[0, length - .04, 0], [.06, length + .1, 0], [.16, length + .13, 0], [.25, length + .04, 0], [.22, length - .08, 0]], .03);
      lathe(root, mats.fittings, [[.023, -.027], [.035, -.017], [.032, .025], [.026, .039]], .95, .22, length - .08, 0, 10);
    }
  }
  return root;
}

export const offhands = Object.freeze({
  none: 'なし', buckler: '拳盾', round: '鋲打ち円盾', heater: '稜付きの盾', tower: '塔形の大盾',
  lantern: '格子灯', book: '留め金の写本', parryBlade: '受け流しの短刀',
});

function shieldFittings(root, trim, iron, size, fullArm) {
  const width = size * .38;
  const handle = [[-.015, -width, .025], [-.015, -width * .66, -.035], [-.015, width * .66, -.035], [-.015, width, .025]];
  tube(root, iron, handle, .012);
  for (const end of [-1, 1]) {
    oval(root, trim, .023, .018, .011, -.015, width * end, .008);
  }
  if (fullArm) {
    const loop = [[.087, -width * 1.24, .027], [.098, -width * .62, -.013], [.116, width * .5, -.012], [.112, width * 1.12, .027]];
    tube(root, iron, loop, .017);
  }
}

export function createOffhand(id, palette, battle = false) {
  if (!Object.hasOwn(offhands, id)) throw new RangeError(`Unknown NPC offhand: ${id}`);
  const root = group();
  root.name = `offhand:${id}`;
  if (id === 'none') return root;
  if (id === 'parryBlade') {
    const blade = createWeapon('dagger', palette.trim, battle);
    blade.rotation.x = Math.PI / 2;
    root.add(blade);
    return root;
  }
  const trim = material(palette.trim, .56, .45);
  const paint = material(palette.cloth, .24, .72);
  const iron = material(palette.metal, .75, .47);
  if (battle) {
    const sizes = { round: [.55, .55], buckler: [.34, .34], heater: [.42, .57], tower: [.46, .73], lantern: [.14, .22], book: [.2, .26] };
    const [width, height] = sizes[id];
    if (id === 'round' || id === 'buckler') {
      const shape = new CylinderGeometry(width / 2, width / 2, .065, 8);
      mesh(root, shape, paint, 0, 0, .06).rotation.x = Math.PI / 2;
    } else {
      box(root, paint, width, height, .065, 0, 0, .06);
    }
    return root;
  }
  if (id === 'round' || id === 'buckler') {
    const r = id === 'round' ? .29 : .18;
    const shell = lathe(root, paint, [[0, .021], [r * .72, .022], [r * .95, .037], [r, .055], [r * .95, .069], [r * .66, .083], [0, .093]], 1, 0, 0, 0, 24);
    shell.rotation.x = Math.PI / 2;
    ring(root, trim, r * .96, .011, 0, 0, .06);
    ring(root, iron, r * .35, .0055, 0, 0, .103);
    oval(root, iron, r * .25, r * .25, .045, 0, 0, .101);
    for (let i = 0; i < 8; i++) {
      const phase = i * Math.PI / 4;
      oval(root, trim, .010, .010, .01, Math.cos(phase) * r * .78, Math.sin(phase) * r * .78, .078);
    }
    shieldFittings(root, trim, iron, r, id === 'round');
  }
  if (id === 'heater' || id === 'tower') {
    const outline = id === 'heater' ?
      [[-.23, .25], [0, .31], [.23, .25], [.19, -.10], [0, -.33], [-.19, -.10]] :
      [[-.24, .32], [0, .42], [.24, .32], [.24, -.25], [0, -.41], [-.24, -.25]];
    beveledMetal(root, trim, outline, .032, .009, 0, 0, .044);
    beveledMetal(root, paint, outline.map(([x, y]) => [x * .88, y * .90]), .014, .005, 0, 0, .071);
    cutout(root, iron, outline.map(([x, y]) => [x * .76, y * .77]), .009, 0, 0, .015);
    tube(root, iron, [[0, -.25, .087], [0, 0, .125], [0, .23, .092]], .02);
    for (const side of [-1, 1]) box(root, trim, .018, .25, .019, side * .122, .062, .083).rotation.z = side * -.09;
    shieldFittings(root, trim, iron, id === 'tower' ? .38 : .31, true);
  }
  if (id === 'lantern') {
    const flame = material(0xeabf64, .1, .4);
    flame.emissive.setHex(0x9f4c12);
    flame.emissiveIntensity = .6;
    ring(root, trim, .075, .013, 0, .047, 0);
    const glass = beveledMetal(root, flame, [[-.051, -.065], [.049, -.065], [.058, .024], [0, .082], [-.059, .024]], .062, .011, 0, -.105);
    glass.rotation.y = Math.PI / 5;
    for (const side of [-1, 1]) {
      box(root, iron, .145, .031, .123, 0, -.102 + side * .102);
      for (const depth of [-1, 1]) box(root, trim, .016, .188, .016, side * .066, -.102, depth * .052);
    }
    tube(root, trim, [[-.054, -.179, .044], [0, -.149, .062], [.054, -.179, .044]], .008, 8);
    tube(root, trim, [[-.054, -.068, -.044], [0, -.097, -.065], [.054, -.068, -.044]], .008, 8);
  }
  if (id === 'book') {
    const paper = material(0xbeab91);
    box(root, paper, .19, .25, .059, 0, 0, .04);
    for (const sign of [-1, 1]) {
      beveledMetal(root, paint, [[-.105, -.13], [.095, -.13], [.108, -.109], [.108, .111], [.094, .133], [-.105, .133]], .01, .004, 0, 0, .04 + sign * .035);
      box(root, trim, .038, .035, .012, .068, sign * .083, .086);
    }
    box(root, iron, .035, .267, .079, -.097, 0, .04);
    const ink = material(0x796952);
    for (const offset of [.023, .037, .052]) box(root, ink, .003, .225, .0022, .097, -.005, offset);
    for (const seam of [-.086, 0, .087]) box(root, trim, .006, .021, .065, -.116, seam, .039);
  }
  return root;
}
