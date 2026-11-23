import { box, cutout, drape, group, lathe, material, oval, ring, shell, tube } from './mesh.js';

export const armorNames = Object.freeze({
  plate: '稜線板金鎧', brigandine: '鋲留め小札胴', vestment: '刺繍の祭衣', surcoat: '分割サーコート',
  lamellar: '銅縁の層甲', apron: '革の作業前掛け', scout: '重ね紐の野外装束',
  segmented: '分割式重甲', robe: '帯締めの長衣',
});

export const headNames = Object.freeze({
  barred: '横桟の兜', coif: '頭巾の下地', hood: '尖り頭巾', cap: '縁巻き帽',
  crested: '背稜付き兜', wrap: '布巻き', widehat: 'つば広帽', bald: '素顔', mask: '布の覆面',
  skull: '白骨', circlet: '編輪の冠', avian: '羽と嘴の面',
});

const clothShape = {
  robe: [.191, .225, .244, .174, 7],
  vestment: [.201, .225, .243, .187, 6],
  apron: [.188, .217, .226, .162, 5],
  brigandine: [.184, .213, .228, .169, 4],
  scout: [.175, .207, .218, .158, 5],
  surcoat: [.182, .207, .23, .171, 8],
};

function clothShell(torso, mats, style) {
  const [waist, middle, chest, shoulder, folds] = clothShape[style];
  shell(torso, mats.cloth, [
    [.012, waist, .103, -.003],
    [.103, waist + .01, .122, -.008],
    [.23, middle, .148],
    [.353, chest, .143],
    [.439, shoulder, .107, -.005],
    [.492, .09, .079],
    [.518, .073, .073],
  ], { facets: 28, folds, foldDepth: style === 'brigandine' ? .029 : .065 });
  for (const side of [-1, 1]) {
    const x = side * (style === 'vestment' ? .133 : .158);
    tube(torso, mats.edge, [[x * .75, .08, .101], [x, .245, .116], [x * .9, .385, .113], [side * .069, .489, .078]], .009);
    if (style === 'surcoat' || style === 'robe') {
      tube(torso, mats.trim, [[side * .028, .056, .126], [side * .023, .222, .16], [side * .035, .409, .123], [side * .056, .481, .072]], .006);
    }
  }
}

function platedShell(torso, mats, armor) {
  const width = armor === 'segmented' ? .27 : .235;
  shell(torso, mats.metal, [
    [.02, .169, .105, -.01], [.106, .196, .128, -.009], [.246, width, .167],
    [.38, width - .005, .151], [.455, .168, .109, -.005], [.508, .084, .071, -.009],
  ], { facets: 20 });
  if (armor === 'plate') {
    tube(torso, mats.trim, [[0, .09, .128], [0, .28, .169], [0, .44, .126]], .016);
    for (const side of [-1, 1]) {
      tube(torso, mats.edge, [[side * .048, .4, .141], [side * .136, .313, .148], [side * .19, .203, .097]], .012);
    }
  } else {
    const count = armor === 'segmented' ? 5 : 6;
    for (let i = 0; i < count; i++) {
      const y = .088 + i * .061;
      const r = width * (.86 + .14 * Math.sin(i * Math.PI / count));
      lathe(torso, i % 2 ? mats.metal : mats.edge, [[r - .013, y], [r + .003, y + .013], [r, y + .053]], .72);
      if (armor === 'lamellar') {
        for (const x of [-.125, -.045, .045, .125]) {
          oval(torso, mats.trim, .009, .011, .006, x, y + .027, .16 - x * x * 2);
        }
      }
    }
  }
}

function longCoat(torso, hip, mats, type, tailoring, panels) {
  const long = type === 'vestment' || type === 'robe';
  const hem = Math.max(-.79, (long ? -.59 : -.36) + (tailoring.hem ?? 0));
  for (const side of [-1, 1]) {
    const panel = group(hip, side * .112, .016, .117);
    panels.push({ node: panel, side, back: false });
    const edge = long ? .117 : .1;
    const inward = long ? .045 : .068;
    const drapeSide = ([height, left, right, z, fold]) => [
      height, side < 0 ? -right : left, side < 0 ? -left : right, z, fold,
    ];
    drape(panel, mats.cloth, [
      [0, -.074, .079, -.008, .003],
      [hem * .25, -.068, edge * .89, .008, .012],
      [hem * .62, -inward, edge, .015, .018],
      [hem * .86, -inward * .81, edge * 1.07, .017, .02],
      [hem, -inward * .54, edge, .006, .019],
    ].map(drapeSide), .016);
    const dye = type === 'vestment' ? mats.trim : mats.edge;
    tube(panel, dye, [[side * .038, -.005, .007], [side * .051, hem * .47, .028], [side * .055, hem * .93, .023]], .008);
    for (let i = 0; i < (long ? 4 : 2); i++) {
      const y = -.11 - i * .116;
      const embroidered = cutout(panel, mats.trim, [[-.012, 0], [0, .019], [.012, 0], [0, -.019]], .004, side * .049, y, .028);
      embroidered.rotation.z = side * -.16;
    }
    if (type !== 'apron') {
      const rear = group(hip, side * .104, .02, -.132);
      const width = tailoring.back === 'courtTrain' ? .151 : long ? .124 : .104;
      const backHem = hem + (type === 'surcoat' ? .091 : .045);
      drape(rear, mats.cloth, [
        [0, -.077, .083, .008, .003],
        [backHem * .25, -.075, width * .83, -.006, -.011],
        [backHem * .66, -.065, width, -.012, -.022],
        [backHem, -.038, width * 1.03, -.007, -.023],
      ].map(drapeSide), .016);
      tube(rear, mats.edge, [[side * .041, .004, -.004], [side * .066, backHem * .6, -.023], [side * .079, backHem * .95, -.024]], .007);
      panels.push({ node: rear, side, back: true });
    }
  }
  if (type === 'vestment') {
    for (const side of [-1, 1]) {
      tube(torso, mats.trim, [[side * .153, .43, .08], [side * .138, .33, .147], [side * .114, .06, .151]], .025);
    }
  }
}

function fitAnkle(ankle, shin, mats, armor, side) {
  const hard = armor === 'plate' || armor === 'lamellar' || armor === 'segmented';
  const wraps = armor === 'scout' || armor === 'apron' || armor === 'brigandine';
  const bootMaterial = hard ? mats.metal : mats.leather;
  const height = armor === 'segmented' ? .077 : .064;
  shell(ankle, bootMaterial, [
    [-.065, height * 1.02, .112, .075], [-.035, height * 1.11, .129, .076],
    [-.013, height, .117, .074], [.012, .056, .087, .043], [.039, .053, .061, .011],
  ], { facets: 16 });
  if (hard) {
    tube(ankle, mats.edge, [[-.041, -.019, .16], [0, -.009, .18], [.043, -.02, .159]], .006, 8);
  }
  if (wraps) {
    for (const v of [-.343, -.286]) {
      lathe(shin, mats.leather, [[.054, v - .014], [.069, v], [.069, v + .019], [.061, v + .022]], 1.06);
    }
    tube(shin, mats.trim, [[side * .034, -.208, .052], [side * .007, -.268, .069], [side * .033, -.316, .045]], .005, 8);
  } else if (!hard) {
    tube(shin, mats.edge, [[side * .054, -.108, .043], [side * .05, -.211, .05], [side * .046, -.309, .048]], .006, 9);
  }
}

function fitKnee(shin, mats, armor) {
  const size = armor === 'segmented' ? 1.1 : armor === 'lamellar' ? .83 : 1;
  const plate = group(shin, 0, -.053, .076);
  plate.scale.setScalar(size);
  cutout(plate, mats.metal, [[-.062, .031], [-.031, .059], [.029, .065], [.062, .028], [.057, -.027], [0, -.058], [-.058, -.024]], .04);
  cutout(plate, mats.edge, [[-.036, .022], [0, .043], [.036, .022], [.023, -.025], [0, -.041], [-.023, -.025]], .008, 0, 0, .039);
  for (const side of [-1, 1]) oval(plate, mats.trim, .008, .008, .005, side * .042, .006, .043);
}

export function createArmor(rig, npc) {
  const { armor } = npc.loadout;
  if (!Object.hasOwn(armorNames, armor)) throw new RangeError(`Unknown NPC armor: ${armor}`);
  const { chest, pelvis, shoulders, forearms, shins, ankles } = rig;
  const { palette, tailoring = {} } = npc;
  const metal = ['plate', 'lamellar', 'segmented'].includes(armor);
  const mats = {
    cloth: material(palette.cloth, .04, .86),
    metal: material(palette.metal, .64, .5),
    trim: material(palette.trim, .53, .53),
    edge: material(palette.metal, .16, .82),
    leather: material(0x402d25, .03, .87),
  };
  const torso = group(chest);
  torso.name = `armor:${armor}`;
  if (metal) platedShell(torso, mats, armor);
  else clothShell(torso, mats, armor);
  const hip = group(pelvis);
  if (['robe', 'vestment', 'surcoat', 'apron'].includes(armor)) longCoat(torso, hip, mats, armor, tailoring, rig.clothPanels ?? []);
  if (armor === 'apron') {
    cutout(torso, mats.leather, [[-.143, .04], [.143, .04], [.127, .276], [.088, .333], [-.088, .333], [-.127, .276]], .035, 0, 0, .126);
    for (const side of [-1, 1]) {
      tube(torso, mats.trim, [[side * .067, .322, .164], [side * .091, .395, .138], [side * .129, .488, .055]], .012);
      for (let i = 0; i < 3; i++) oval(torso, mats.trim, .008, .011, .006, side * .115, .109 + i * .063, .165);
    }
  }
  if (armor === 'brigandine' || armor === 'scout') {
    for (let row = 0; row < 4; row++) {
      for (let col = -2; col <= 2; col++) {
        const x = col * .069;
        const z = .132 - x * x;
        if (armor === 'brigandine') oval(torso, mats.trim, .012, .012, .009, x, .098 + row * .078, z + .021);
        if (armor === 'scout' && col !== 0) {
          tube(torso, mats.leather, [[x - .03, .11 + row * .07, z], [x, .12 + row * .07, z + .016], [x + .03, .11 + row * .07, z]], .01, 4);
        }
      }
    }
  }
  shell(hip, mats.leather, [
    [-.026, .188, .133],
    [-.016, .205, .147],
    [.019, .207, .149],
    [.041, .192, .133],
    [.044, .18, .125],
  ], { facets: 24 });
  box(hip, mats.trim, .102, .061, .027, 0, .016, .154);
  box(hip, mats.leather, .071, .031, .012, 0, .016, .174);
  for (const side of [-1, 1]) {
    const keeper = group(hip, side * .119, .013, -.125);
    keeper.rotation.y = side * -.4;
    box(keeper, mats.edge, .024, .069, .018, 0, 0, -.012);
    oval(keeper, mats.trim, .006, .006, .004, 0, .018, -.023);
  }
  for (const index of [0, 1]) {
    const shoulder = shoulders[index];
    const forearm = forearms[index];
    const shin = shins[index];
    const handed = index === 0 ? -1 : 1;
    if (metal || armor === 'brigandine') {
      const cap = oval(shoulder, mats.metal, .12, .139, .128, handed * .028, -.029, 0);
      cap.rotation.z = handed * .29;
      for (let level = 0; level < (armor === 'segmented' ? 3 : 2); level++) {
        lathe(shoulder, mats.trim, [[.091, -.16 + level * .037], [.11, -.158 + level * .037], [.114, -.139 + level * .037]], 1.06, handed * .021);
      }
    } else if (index === 1 && (armor === 'scout' || armor === 'apron')) {
      oval(shoulder, mats.leather, .113, .13, .103, .022, -.043);
      box(shoulder, mats.trim, .091, .021, .017, .02, -.115, .09).rotation.z = .15;
    }
    if (metal || armor === 'brigandine') {
      tube(shoulder, mats.edge, [
        [handed * -.05, .035, .092],
        [handed * .035, .071, .103],
        [handed * .114, .019, .081],
        [handed * .131, -.047, .042],
      ], .012);
      const edgePlate = cutout(shoulder, mats.metal, [
        [handed * .018, .049], [handed * .077, .066], [handed * .124, .015],
        [handed * .109, -.071], [handed * .058, -.084], [handed * .033, -.055],
      ], .015, 0, -.035, .086);
      edgePlate.rotation.y = handed * .19;
    } else {
      const cuff = styleCuff(armor);
      lathe(shoulder, mats.edge, [[cuff, -.22], [cuff + .008, -.213], [cuff + .005, -.183], [cuff, -.177]], 1.04, handed * .008);
    }
    const sleeve = metal ? mats.metal : mats.edge;
    lathe(forearm, sleeve, [[.055, -.251], [.068, -.235], [.079, -.095], [.067, -.04]], .96);
    lathe(forearm, mats.trim, [[.06, -.251], [.072, -.251], [.07, -.227], [.062, -.225]], 1.02);
    if (metal) {
      lathe(shin, mats.metal, [[.063, -.326], [.076, -.297], [.088, -.099], [.071, -.037]], 1.05);
      fitKnee(shin, mats, armor);
      tube(shin, mats.edge, [[0, -.303, .066], [0, -.197, .093], [0, -.096, .083]], .008, 8);
    }
    if (ankles?.[index]) fitAnkle(ankles[index], shin, mats, armor, handed);
  }
  let cape;
  if (tailoring.cape > 0) {
    cape = group(chest, 0, .425, -.155);
    const length = tailoring.cape;
    for (const side of [-1, 1]) {
      const seam = group(cape, side * .102);
      seam.rotation.y = side * -.19;
      const width = ['torc', 'courtSleeves'].includes(tailoring.front) ? 1.29 : tailoring.front === 'throatWrap' ? .93 : 1.12;
      const torn = tailoring.front === 'tornHem' && side === -1;
      const tip = torn ? length * .8 : length;
      drape(seam, mats.cloth, [
        [0, -.089, .092, .01, -.004],
        [-tip * .22, -.114, .111, -.008, -.018],
        [-tip * .56, -.125 * width, .13 * width, -.028, -.027],
        [-tip * .86, -.108 * width, .133 * width, -.048, -.034],
        [-tip, -.087 * width, .119 * width, -.042, -.025],
      ], .018);
      tube(seam, mats.edge, [[side * .076, 0, .007], [side * .109 * width, -tip * .48, -.032], [side * .11 * width, -tip * .93, -.047]], .01);
    }
    for (const side of [-1, 1]) {
      oval(torso, mats.trim, .039, .035, .023, side * .149, .405, .128);
    }
  }
  return cape;
}

function styleCuff(armor) {
  return armor === 'vestment' || armor === 'robe' ? .077 : .069;
}

function exposedFace(root, skin, shadow, id, tailoring) {
  const skull = id === 'skull';
  const weathered = ['leatherBib', 'crossStraps', 'splitCoat', 'tornHem'].includes(tailoring.front);
  const jaw = skull ? .065 : weathered ? .089 : .077;
  shell(root, skin, [
    [-.045, .019, .023, .043], [-.031, jaw * .81, .061, .025], [.006, jaw, .077, .027],
    [.056, .096, .086, .01], [.112, .1, .087], [.163, .091, .075, -.014],
    [.199, .07, .059, -.019], [.218, .02, .02, -.02],
  ], { facets: 22 });
  const brow = skin.clone();
  brow.color.multiplyScalar(skull ? .74 : .62);
  for (const side of [-1, 1]) {
    const x = side * .041;
    oval(root, shadow, skull ? .028 : .015, skull ? .029 : .006, .008, x, .097, .087);
    tube(root, brow, [[x - .015, .104, .086], [x, .114, .092], [x + .017, .111, .083]], skull ? .007 : .005, 6);
    if (skull) {
      oval(root, shadow, .008, .012, .008, side * .012, .047, .107);
      for (let i = 1; i <= 3; i++) box(root, shadow, .003, .017, .005, side * .012 * i, .014, .105 - i * .003);
    } else {
      oval(root, skin, .018, .034, .016, side * .095, .068, -.004);
    }
  }
  if (!skull) {
    cutout(root, skin, [[-.019, .005], [-.009, .037], [.009, .037], [.018, 0], [.008, -.012], [-.013, -.01]], .027, 0, .061, .085);
    tube(root, brow, [[-.021, .026, .097], [0, .024, .109], [.019, .026, .097]], .004, 6);
  }
}

export function createHeadgear(head, npc) {
  const id = npc.loadout.head;
  if (!Object.hasOwn(headNames, id)) throw new RangeError(`Unknown NPC headgear: ${id}`);
  const { palette, tailoring = {} } = npc;
  const root = group(head);
  root.name = `headgear:${id}`;
  const skin = material(id === 'skull' ? 0xb9b3a0 : palette.skin);
  const shadow = material(0x242126);
  const metal = material(palette.metal, .64, .49);
  const trim = material(palette.trim, .53, .49);
  const cloth = material(palette.cloth);
  const helmet = id === 'barred' || id === 'crested';
  if (!helmet && id !== 'avian') exposedFace(root, skin, shadow, id, tailoring);
  if (helmet) {
    const longNape = tailoring.front === 'pointedNape' || tailoring.front === 'gorget';
    shell(root, metal, [
      [-.038, .102, .092, longNape ? -.039 : -.018], [.018, .116, .113, -.009],
      [.094, .12, .12], [.151, .11, .102, -.01], [.206, .075, .07, -.016],
      [.23, .036, .039, -.023], [.237, 0, 0, -.022],
    ], { facets: 24 });
    cutout(root, shadow, [[-.101, .094], [0, .115], [.101, .094], [.091, .039], [0, .029], [-.092, .039]], .014, 0, 0, .11);
    for (const y of id === 'crested' ? [.05, .076, .095] : [.046, .075]) {
      tube(root, trim, [[-.103, y - .005, .108], [0, y, .139], [.103, y - .005, .108]], .006, 9);
    }
    for (const side of [-1, 1]) oval(root, trim, .019, .021, .017, side * .115, .074, .078);
    if (id === 'crested') {
      const crest = cutout(root, cloth, [[-.12, .021], [-.076, .101], [.036, .13], [.121, .081], [.096, 0]], .032, -.016, .198);
      crest.rotation.y = Math.PI / 2;
    }
  }
  if (id === 'widehat' || id === 'cap') {
    const wide = (id === 'widehat' ? .248 : .147) * (tailoring.hat ?? 1);
    const hat = group(root);
    if (tailoring.front === 'hatFold') hat.rotation.z = -.13;
    const crown = tailoring.front === 'flatCrown' ? .224 : tailoring.front === 'orbitalHat' ? .326 : .282;
    lathe(hat, cloth, [[0, .142], [wide, .142], [wide, .155], [.119, .174], [.111, crown - .039], [.078, crown], [0, crown + .007]], .89);
    lathe(hat, trim, [[wide - .012, .145], [wide + .001, .143], [wide + .002, .157]], .89);
    lathe(hat, trim, [[.114, .169], [.12, .176], [.119, .191], [.112, .193]], .9);
  }
  if (['hood', 'coif', 'mask', 'wrap'].includes(id)) {
    const tall = id === 'hood' ? .257 : .211;
    oval(root, cloth, .123, .106, .113, 0, tall - .10, -.036);
    for (const side of [-1, 1]) oval(root, cloth, .042, .116, .09, side * .092, .039, -.029);
    if (id === 'mask') oval(root, cloth, .105, .057, .1, 0, .039, .044);
    if (id === 'wrap') {
      lathe(root, cloth, [[.087, .116], [.119, .124], [.117, .182], [.077, .214]], 1.01);
      lathe(root, trim, [[.119, .137], [.12, .145], [.118, .153]], 1.01);
    }
    if (id === 'hood' || id === 'coif') {
      for (const side of [-1, 1]) {
        tube(root, trim, [[0, .195, .07], [side * .078, .147, .093], [side * .106, .043, .062], [side * .07, -.043, .054]], .012);
      }
    }
  }
  if (id === 'circlet') {
    lathe(root, trim, [[.101, .134], [.111, .139], [.105, .159], [.097, .16]], 1.06);
    cutout(root, trim, [[-.058, 0], [-.025, .045], [0, .069], [.025, .045], [.058, 0]], .013, 0, .15, .095);
    oval(root, cloth, .021, .026, .013, 0, .18, .112);
  }
  if (id === 'avian') {
    oval(root, metal, .12, .137, .105, 0, .08);
    cutout(root, trim, [[0, -.022], [.176, .044], [.073, .094], [0, .113]], .087, 0, .026, .099).rotation.y = -Math.PI / 2;
    for (const side of [-1, 1]) {
      oval(root, shadow, .022, .017, .012, side * .065, .102, .094);
      for (let i = 0; i < 4; i++) {
        cutout(root, i % 2 ? trim : cloth, [[-.03, -.05], [.025, -.074], [.035, .062], [0, .162]], .013, side * (.091 + i * .016), .105 - i * .025, -.052).rotation.z = -side * (.38 + .13 * i);
      }
    }
  }
  if (id === 'bald') {
    const hair = material(npc.id === 'foundry-titan' ? 0x4c352a : npc.id === 'anvil-foreman' ? 0x7e6d5c : 0x685040);
    if (npc.id !== 'bridge-hustler') {
      oval(root, hair, .083, npc.id === 'anvil-foreman' ? .051 : .088, .049, 0, -.012, .065);
    } else {
      tube(root, hair, [[-.099, .121, -.026], [-.089, .173, -.056], [0, .183, -.089], [.087, .159, -.051], [.101, .102, -.025]], .021);
    }
  }
  return root;
}
