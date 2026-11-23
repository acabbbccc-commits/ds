import { box, cutout, group, lathe, material, oval, ring, shell as shapedShell, tube } from './mesh.js';

const insigniaByFront = {
  elbowPlates: ['anchor', .08, .31, .91],
  tornHem: ['slash', .091, .303, .81],
  embroideredBands: ['bell', 0, .416, 1.1],
  foldedCollar: ['bars', -.086, .282, .82],
  nape: ['point', .028, .376, .98],
  utilityPocket: ['cross', -.091, .262, .79],
  throatWrap: ['crescent', .1, .322, .85],
  ribbedPlate: ['facets', -.087, .355, .88],
  hatFold: ['sun', -.087, .338, .85],
  crossStraps: ['anvil', .045, .304, .9],
  fauld: ['bars', .004, .282, 1.08],
  surveyorBag: ['point', -.092, .348, .96],
  trailingSleeves: ['facets', .007, .397, .93],
  potionRack: ['leaves', -.056, .262, .84],
  hipLames: ['crescent', .083, .335, .82],
  veil: ['slash', -.065, .373, .7],
  gorget: ['cross', .08, .354, 1.04],
  flatCrown: ['sun', 0, .4, 1.1],
  shoulderLames: ['point', -.043, .356, 1.08],
  highCollar: ['leaves', -.087, .34, .92],
  ribBuckle: ['bars', .008, .292, .73],
  splitCoat: ['anchor', .077, .352, .77],
  splitStole: ['cross', 0, .398, .93],
  lapels: ['point', -.092, .297, .79],
  torc: ['facets', -.075, .36, 1.06],
  gardenSleeve: ['leaves', .021, .379, 1.02],
  courtSleeves: ['sun', 0, .386, 1.24],
  orbitalHat: ['crescent', .072, .35, .93],
  pointedNape: ['facets', -.079, .33, .84],
  leatherBib: ['anvil', .037, .275, 1.15],
  wadersCollar: ['anchor', .066, .354, .82],
  bronzeFasteners: ['anvil', -.063, .264, .82],
  plumage: ['slash', .078, .368, 1.16],
};

const insigniaDesigns = {
  anchor: [[-.035, -.01], [-.03, -.033], [0, -.05], [.03, -.033], [.035, -.01], [.028, -.005], [.019, -.024], [.006, -.027], [.006, .043], [-.006, .043], [-.006, -.027], [-.019, -.024], [-.028, -.005]],
  anvil: [[-.047, .027], [.046, .027], [.032, .01], [.012, .008], [.008, -.018], [.025, -.022], [.025, -.034], [-.025, -.034], [-.025, -.022], [-.008, -.018], [-.013, .007]],
  bars: [[-.032, .033], [.032, .033], [.032, .018], [.006, .018], [.006, -.017], [.027, -.017], [.027, -.031], [-.027, -.031], [-.027, -.017], [-.006, -.017], [-.006, .018], [-.032, .018]],
  bell: [[-.038, -.021], [-.026, -.01], [-.022, .021], [-.011, .034], [0, .044], [.011, .034], [.022, .021], [.026, -.01], [.038, -.021], [.004, -.022], [.008, -.032], [0, -.044], [-.008, -.032], [-.004, -.022]],
  crescent: [[-.009, .04], [-.035, .028], [-.044, -.008], [-.027, -.038], [.006, -.045], [.034, -.023], [.009, -.028], [-.012, -.019], [-.023, .003], [-.018, .023]],
  cross: [[-.011, .042], [.011, .042], [.011, .016], [.038, .016], [.038, -.006], [.011, -.006], [.011, -.035], [-.011, -.035], [-.011, -.006], [-.038, -.006], [-.038, .016], [-.011, .016]],
  facets: [[0, .046], [.033, .015], [.029, -.019], [0, -.043], [-.029, -.019], [-.033, .015]],
  leaves: [[0, -.044], [.006, -.008], [.04, .029], [.007, .025], [0, .044], [-.007, .025], [-.04, .029], [-.006, -.008]],
  point: [[0, .046], [.033, -.026], [.008, -.012], [.008, -.037], [-.008, -.037], [-.008, -.012], [-.033, -.026]],
  slash: [[.022, .044], [.04, .028], [-.016, -.042], [-.039, -.042], [-.028, -.019]],
  sun: Array.from({ length: 16 }, (_, index) => {
    const angle = index * Math.PI / 8;
    const r = index % 2 ? .026 : .045;
    return [Math.sin(angle) * r, Math.cos(angle) * r];
  }),
};

function fitInsignia(chest, finish, mats) {
  const design = insigniaByFront[finish];
  if (!design) return;
  const [motif, x, y, size] = design;
  const mount = group(chest, x, y, .169 - Math.abs(x) * .21);
  mount.name = `insignia:${motif}`;
  mount.rotation.y = x * 1.3;
  mount.scale.setScalar(size);
  oval(mount, mats.hide, .045, .049, .015);
  cutout(mount, mats.thread, insigniaDesigns[motif], .008, 0, 0, .014);
}

function fitBack(rig, style, mats) {
  const { chest, cape, pelvis } = rig;
  const { shell, thread, hide, dyed } = mats;
  const cloth = cape ?? chest;
  const y = cape ? -.24 : .24;
  const z = cape ? -.061 : -.151;
  if (['riveted', 'brooch', 'courtTrain', 'reliquary', 'stole', 'broad'].includes(style)) {
    const wide = style === 'broad' || style === 'courtTrain' ? .157 : .102;
    const length = style === 'stole' || style === 'courtTrain' ? .36 : .17;
    cutout(cloth, thread, [[0, .077], [wide, 0], [wide * .49, -length * .69], [0, -length], [-wide * .49, -length * .69], [-wide, 0]], .009, 0, y, z - .015);
    cutout(cloth, dyed, [[0, .053], [wide * .72, 0], [0, -length * .79], [-wide * .72, 0]], .009, 0, y, z - .026);
    for (const side of [-1, 1]) {
      oval(cloth, shell, .022, .019, .011, side * wide * .74, y, z - .022);
      tube(cloth, thread, [[side * wide * .63, y + .018, z - .012], [side * wide * .86, y - length * .35, z - .03], [side * wide * .57, y - length * .72, z - .047]], .005, 9);
    }
  }
  if (['metalRidge', 'neckPlates', 'cords'].includes(style)) {
    const base = style === 'neckPlates' ? .385 : .128;
    for (let i = 0; i < 4; i++) {
      const r = style === 'metalRidge' ? .137 : style === 'cords' ? .163 : .095;
      const level = base + i * .042;
      tube(chest, style === 'cords' ? thread : shell, [[-r, level, -.12], [0, level - .026, -.173], [r, level, -.12]], .012);
    }
  }
  if (['split', 'rolled', 'feathers'].includes(style) && cape) {
    for (const side of [-1, 1]) {
      const x = side * .094;
      const height = style === 'rolled' ? .23 : style === 'split' ? .45 : .55;
      cutout(cape, hide, [[-.026, 0], [.03, .023], [.075, -height * .79], [.025, -height - .015], [-.025, -height * .82]], .011, x, -.068, -.075).rotation.z = side * -.13;
      tube(cape, thread, [[x, -.055, -.08], [x * 1.12, -.11, -.086], [x * 1.25, -.13 - height * .32, -.089]], .005, 7);
      if (style === 'feathers') {
        for (let j = 0; j < 3; j++) {
          cutout(cape, j % 2 ? thread : shell, [[-.029, .014], [.036, .043], [.04, -.077], [0, -.163], [-.026, -.072]], .014, x + side * j * .021, -.49 - j * .041, -.093).rotation.z = side * -.29;
        }
      }
    }
  }
  if (style === 'coatVents') {
    for (const side of [-1, 1]) {
      const flap = [[-.057, .041], [.092, .034], [.106, -.17], [.039, -.224], [-.038, -.209], [-.034, -.068]];
      cutout(pelvis, dyed, flap.map(([x, y]) => [x * side, y]), .011, side * .088, -.009, -.152);
      tube(pelvis, thread, [[side * .028, -.076, -.155], [side * .056, -.105, -.166], [side * .138, -.076, -.156]], .005, 8);
    }
  }
  if (['utility', 'beltTools', 'waxCase', 'chartCase'].includes(style)) {
    const x = style === 'beltTools' ? -.144 : .123;
    const casework = group(pelvis, x, -.065, -.147);
    casework.rotation.z = x * 2.5;
    shapedShell(casework, hide, [[-.098, .046, .023, -.019], [-.071, .067, .043, -.017], [.038, .079, .041, -.018], [.072, .071, .032, -.016], [.089, .064, .018, -.016]], { facets: 16 });
    cutout(casework, hide, [[-.073, .055], [.073, .052], [.065, .011], [.025, -.017], [-.034, -.017], [-.064, .006]], .009, 0, 0, -.069);
    cutout(casework, thread, [[-.021, .013], [.021, .013], [.019, -.013], [-.019, -.013]], .008, 0, -.009, -.075);
    if (style === 'beltTools') {
      tube(casework, shell, [[-.035, -.07, -.067], [0, .06, -.067], [.033, .175, -.052]], .015);
    }
    if (style === 'chartCase') {
      lathe(casework, shell, [[.043, -.16], [.051, -.147], [.051, .17], [.043, .189]], 1, .049, -.029, -.028);
    }
  }
  if (style === 'hammerLoop') {
    ring(pelvis, thread, .069, .012, -.142, -.064, -.12);
    tube(chest, hide, [[-.171, .433, -.08], [-.101, .33, -.158], [.132, .048, -.115]], .021);
  }
  if (style === 'quiver' || style === 'surveyRoll') {
    const carrier = group(chest, .106, .219, z - .105);
    carrier.rotation.z = style === 'quiver' ? -.48 : -.54;
    const length = style === 'quiver' ? .35 : .225;
    lathe(carrier, hide, [[0, -length], [.05, -length], [.071, length], [.059, length]], 1);
    for (const end of [-length + .045, length - .032]) {
      lathe(carrier, thread, [[.049, end - .018], [.069, end - .01], [.072, end + .016]], 1);
    }
    if (style === 'quiver') {
      for (const x of [-.033, .002, .036]) {
        tube(carrier, shell, [[x, .26, 0], [x, .49, 0]], .007);
        cutout(carrier, thread, [[0, 0], [.021, .023], [.021, .071], [0, .05]], .007, x, .42);
      }
    }
  }
}

export function fitDetails(rig, npc, headgear) {
  const { front } = npc.tailoring;
  const { chest, forearms, pelvis, shoulders } = rig;
  const { cloth, metal, trim } = npc.palette;
  const shell = material(metal, .55, .54);
  const thread = material(trim, .28, .69);
  const dyed = material(cloth, .02, .9);
  const hide = material(0x554036, .03, .87);
  if (front === 'elbowPlates' || front === 'shoulderLames') {
    const pivots = front === 'elbowPlates' ? forearms : shoulders;
    for (const [index, joint] of pivots.entries()) {
      for (let level = 0; level < 3; level++) {
        const lames = cutout(joint, shell, [[-.058, .036], [.075, .025], [.081, -.031], [-.064, -.039]], .031, (index ? 1 : -1) * .041, -.063 - .05 * level, .067);
        lames.rotation.z = index ? -.15 : .15;
        oval(joint, thread, .008, .008, .005, (index ? 1 : -1) * .079, -.059 - .05 * level, .102);
      }
    }
  }
  if (['nape', 'pointedNape', 'gorget'].includes(front)) {
    for (const side of [-1, 1]) {
      const drop = front === 'pointedNape' ? -.156 : -.093;
      const plate = cutout(headgear, shell, [[-.056, .075], [.091, .092], [.057, drop], [-.055, -.061]], .029, side * .085, .02, -.072);
      plate.rotation.y = side * .67;
    }
    if (front === 'gorget') lathe(chest, shell, [[.12, .452], [.136, .469], [.112, .512], [.078, .53]], 1.08);
  }
  if (['foldedCollar', 'lapels', 'splitCoat'].includes(front)) {
    for (const side of [-1, 1]) {
      cutout(chest, hide, [[0, .018], [side * .072, .082], [side * .142, .015], [side * .118, -.113], [side * .069, -.165]], .017, 0, .348, .132);
      tube(chest, thread, [[side * .012, .381, .154], [side * .067, .355, .16], [side * .073, .212, .136]], .008);
      if (front === 'splitCoat') {
        cutout(pelvis, dyed, [[-.084, .018], [.071, .016], [.117, -.34], [-.068, -.301]], .02, side * .1, 0, .102);
      }
    }
  }
  if (['throatWrap', 'highCollar', 'wadersCollar', 'torc'].includes(front)) {
    const top = front === 'highCollar' ? .582 : .529;
    lathe(chest, front === 'torc' ? thread : dyed, [[.143, .432], [.128, .473], [.109, top], [.079, top]], .88);
    if (front !== 'torc') lathe(chest, thread, [[.104, top - .014], [.111, top], [.079, top]], .88);
    oval(chest, thread, .027, .028, .012, front === 'wadersCollar' ? -.073 : .064, .467, .112);
  }
  if (['embroideredBands', 'splitStole', 'veil'].includes(front)) {
    for (const side of [-1, 1]) {
      const x = .081 * side;
      tube(chest, front === 'veil' ? hide : dyed, [[x * 1.31, .456, .09], [x, .33, .167], [x * .83, .07, .165]], .018);
      for (let i = 0; i < 3; i++) {
        cutout(chest, thread, [[-.018, 0], [0, .021], [.018, 0], [0, -.021]], .007, x, .136 + i * .081, .176);
      }
    }
    if (front === 'veil') {
      cutout(headgear, hide, [[-.101, .043], [.097, .046], [.083, -.079], [0, -.117], [-.088, -.071]], .017, 0, .009, .104);
    }
  }
  if (['courtSleeves', 'gardenSleeve', 'trailingSleeves'].includes(front)) {
    const indices = front === 'gardenSleeve' ? [1] : [0, 1];
    for (const index of indices) {
      const arm = forearms[index];
      const width = front === 'courtSleeves' ? .139 : .109;
      lathe(arm, dyed, [[.071, -.063], [.081, -.096], [width, -.253], [width * .97, -.289], [width * .85, -.29]], .85);
      lathe(arm, thread, [[width * .89, -.29], [width, -.289], [width + .003, -.265]], .86);
    }
  }
  if (['utilityPocket', 'surveyorBag', 'potionRack'].includes(front)) {
    const bag = group(pelvis, front === 'utilityPocket' ? -.147 : .18, -.13, .088);
    const width = front === 'potionRack' ? .136 : .188;
    oval(bag, hide, width * .54, .107, .043, 0, .015, .03);
    cutout(bag, thread, [[-width * .48, .065], [width * .48, .06], [width * .44, -.021], [0, -.039], [-width * .42, -.02]], .016, 0, 0, .056);
    if (front === 'potionRack') {
      for (const [index, color] of [0x649c88, 0x9c5635, 0xbd952e].entries()) {
        oval(bag, material(color, .18, .49), .021, .04, .018, (index - 1) * .041, .096, .048);
        box(bag, shell, .023, .024, .022, (index - 1) * .041, .126, .048);
      }
    }
  }
  if (['crossStraps', 'ribBuckle', 'leatherBib', 'bronzeFasteners'].includes(front)) {
    if (front === 'leatherBib') {
      cutout(pelvis, hide, [[-.172, .045], [.163, .047], [.213, -.56], [.147, -.63], [-.205, -.59]], .042, 0, 0, .14);
      tube(pelvis, thread, [[-.13, .02, .187], [-.14, -.27, .188], [-.173, -.57, .184]], .014);
    }
    for (const side of [-1, 1]) {
      if (front === 'crossStraps') tube(chest, hide, [[side * .163, .419, .126], [side * .081, .28, .172], [-side * .111, .1, .173]], .021);
      if (front === 'ribBuckle') tube(chest, thread, [[0, .254, .181], [side * .102, .22, .173], [side * .128, .169, .16]], .012);
      if (front === 'bronzeFasteners') ring(chest, thread, .027, .006, side * .093, .303, .169, 10);
    }
  }
  if (['ribbedPlate', 'hipLames', 'fauld'].includes(front)) {
    for (const side of [-1, 1]) {
      const hip = front !== 'ribbedPlate';
      const base = group(hip ? pelvis : chest, side * .115, hip ? -.015 : .204, hip ? .134 : .149);
      base.rotation.y = side * .39;
      for (let i = 0; i < 3; i++) {
        const x = side * i * .012;
        const y = i * -.051;
        cutout(base, shell, [[-.08, .028], [.073, .035], [.077, -.032], [0, -.048], [-.079, -.036]], .021, x, y);
        box(base, thread, .13, .011, .01, x, y - .023, .024);
      }
    }
  }
  if (['hatFold', 'flatCrown', 'orbitalHat'].includes(front)) {
    if (front === 'orbitalHat') {
      ring(headgear, thread, .106, .012, 0, .273, 0, 16).rotation.x = Math.PI / 2;
      oval(headgear, thread, .031, .021, .018, 0, .269, .109);
    } else {
      oval(headgear, thread, .049, .026, .019, -.082, front === 'hatFold' ? .17 : .205, .092);
    }
  }
  if (front === 'plumage' || front === 'tornHem') {
    for (const side of [-1, 1]) {
      for (let index = 0; index < 3; index++) {
        const node = cutout(shoulders[side === -1 ? 0 : 1], index % 2 ? dyed : shell,
          [[-.04, .011], [.029, .04], [.061, -.051], [.007, -.147], [-.026, -.075]], .019, side * (.037 + index * .035), .065 - index * .025, -.05);
        node.rotation.z = -side * (.2 + .17 * index);
      }
    }
  }
  fitInsignia(chest, front, { thread, hide });
  fitBack(rig, npc.tailoring.back, { shell, thread, hide, dyed });
}
