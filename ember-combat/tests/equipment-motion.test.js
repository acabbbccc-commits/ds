import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WEAPONS,
  SHIELDS,
  ENEMY_LOADOUTS
} from '../src/data/weapons.js';
import { MOVES } from '../src/data/moves.js';
import { ARMOR_SETS } from '../src/data/equipment.js';
import { MOTIONS } from '../src/render/motion-registry.js';
import { validateCatalog } from '../src/combat/equipment-validation.js';
import {
  CombatWorld,
  actor
} from '../src/combat/world.js';
import { Rig } from '../src/render/rig.js';
import { Progression } from '../src/core/progression.js';
test('all weapons, unused actions and every combo stage resolve real renderer functions', () => {
  const r = validateCatalog();
  assert.equal(r.weapons, 14);
  assert.equal(r.moves, Object.keys(MOVES).length);
  assert.ok(r.stages > r.moves);
  const bad = structuredClone(MOVES);
  delete bad['blackKnight.combo'].sequence.at(-1).motionId;
  delete bad['sword.one.light.0'].motionId;
  assert.throws(() => validateCatalog({ moves: bad }), e => e.errors.length >= 2 && e.errors.some(e => e.code === 'MOVE_MOTION_MISSING' && e.details.stage === 4));
});
const defects = [
  [
    'WEAPON_MOVESET_MISSING',
    w => {
      w.moveIds = [];
    }
  ],
  [
    'WEAPON_MOVESET_MISSING',
    w => {
      delete w.moveIds;
    }
  ],
  [
    'MOVE_NOT_FOUND',
    (w, m) => {
      w.moveIds.push('missing.move');
    }
  ],
  [
    'MOVE_MOTION_MISSING',
    (w, m) => {
      m.motionId = '';
    }
  ],
  [
    'MOTION_NOT_REGISTERED',
    (w, m) => {
      m.motionId = 'missing.motion';
    }
  ],
  [
    'MOTION_NOT_REGISTERED',
    (w, m) => {
      m.motionId = 'toString';
    }
  ],
  [
    'MOVE_MOTION_MISSING',
    (w, m) => {
      m.sequence.at(-1).motionId = '';
    }
  ],
  [
    'MOVE_MOTION_MISSING',
    (w, m) => {
      m.sequence[1].motionId = '';
    }
  ],
  [
    'WEAPON_REQUIRED_MOVE_MISSING',
    w => {
      delete w.requiredMoves.two;
    }
  ]
];
for (const type of ['player', 'blackKnight', 'heavyMace']) {
  for (const [code, damage] of defects) {
    test(`${ type }: ${ code } rejects equip/start atomically`, () => {
      const w = new CombatWorld();
      const a = type === 'player' ? w.player : actor(type, 0, 0);
      const weaponId = 'blackKnightSword';
      const id = 'blackKnight.combo';
      w.equip(a, { weapon: weaponId });
      const old = WEAPONS[weaponId];
      const move = MOVES[id];
      const broken = structuredClone(old);
      const bad = structuredClone(move);
      damage(broken, bad);
      WEAPONS[weaponId] = broken;
      MOVES[id] = bad;
      try {
        const before = {
          stamina: a.stamina,
          state: a.state,
          x: a.x,
          z: a.z,
          data: a.data
        };
        assert.throws(() => w.startMove(a, id), e => e.code === code);
        assert.deepEqual({
          stamina: a.stamina,
          state: a.state,
          x: a.x,
          z: a.z,
          data: a.data
        }, before);
        const p = w.player;
        const previous = p.weapon;
        assert.throws(() => w.equip(p, { weapon: weaponId }), e => e.code === code);
        assert.equal(p.weapon, previous);
      } finally {
        WEAPONS[weaponId] = old;
        MOVES[id] = move;
      }
    });
  }
}
test('weapon change rejects stale AI move IDs for either actor without consumption', () => {
  for (const a of [
      actor('player', 0, 0),
      actor('blackKnight', 0, 0),
      actor('heavyMace', 0, 0)
    ]) {
    const w = new CombatWorld();
    w.equip(a, { weapon: 'sword' });
    const st = a.stamina;
    assert.throws(() => w.startMove(a, 'blackKnight.combo'), e => e.code === 'MOVE_NOT_ALLOWED_FOR_WEAPON');
    assert.equal(a.stamina, st);
    assert.equal(a.state, 'idle');
  }
});
test('simultaneous executions never share parent or later-stage hit flags', () => {
  const w = new CombatWorld();
  const a = w.player;
  const b = actor('hollow', 2, 0);
  w.equip(a, { weapon: 'blackKnightSword' });
  w.equip(b, { weapon: a.weapon });
  w.startMove(a, 'blackKnight.combo');
  w.startMove(b, 'blackKnight.combo');
  a.data.windows[2].hit.add(999);
  a.data.swung = true;
  assert.equal(b.data.windows[2].hit.size, 0);
  assert.equal(b.data.swung, false);
  assert.equal(MOVES['blackKnight.combo'].hit, undefined);
  assert.ok(a.data.cost > 0);
  assert.equal(b.data.cost, 0);
});
test('additional weapons have button mappings and every allowed move executes with normal stamina', () => {
  for (const weapon of Object.values(WEAPONS).filter(w => w.inputMapping !== 'legacy')) {
    const w = new CombatWorld({ weapon: weapon.id });
    const a = w.player;
    assert.equal(typeof weapon.inputMapping, 'object');
    for (const id of weapon.moveIds) {
      for (const hand of MOVES[id].hands) {
        w.setState(a, 'idle');
        a.twoHand = hand === 'two';
        a.stamina = 1000;
        assert.equal(w.startMove(a, id), true);
        assert.equal(a.data.moveId, id);
        assert.ok(a.stamina < 1000);
      }
    }
  }
});
test('equipment swaps preserve flask, body joints and mesh ownership across every armor/weapon/shield', () => {
  const w = new CombatWorld();
  const p = w.player;
  const rig = new Rig(p);
  const flask = rig.flask;
  for (const armorSet of Object.keys(ARMOR_SETS)) {
    for (const weapon of Object.keys(WEAPONS)) {
      for (const shield of Object.keys(SHIELDS)) {
        w.equip(p, {
          armorSet,
          weapon,
          shield
        });
        rig.update(0, 0);
        assert.equal(rig.flask, flask);
        assert.ok(rig.knightMelee.children.length);
        assert.equal(rig.root.scale.x, 1);
        p.twoHand = true;
        rig.update(0, 0);
        assert.equal(rig.shield.parent, rig.shieldBack);
        p.twoHand = false;
        rig.update(0, 0);
        assert.equal(rig.shield.parent, rig.lHand);
        for (const key of ['weapon', 'shield']) {
          assert.equal(rig[key].children.filter(c => c.name.startsWith(key + ':')).length, 1);
        }
      }
    }
  }
  rig.dispose();
});
test('ordinary enemies use scale one', () => {
  for (const type of Object.keys(ENEMY_LOADOUTS)) {
    const rig = new Rig(actor(type, 0, 0));
    rig.update(0, 0);
    assert.equal(rig.root.scale.x, 1);
    rig.dispose();
  }
});
test('legacy saves supply level one for every new ID and preserve existing upgrades', () => {
  const data = {
    version: 1,
    weaponLevels: { sword: 5 },
    ownedArmor: ['knight', 'havel'],
    armor: 'havel'
  };
  const p = new Progression({ getItem: () => JSON.stringify(data) });
  assert.equal(p.data.armor, 'havel');
  assert.equal(p.data.weaponLevels.sword, 5);
  for (const w of Object.values(WEAPONS).filter(w => !w.inputMapping)) {
    assert.equal(p.data.weaponLevels[w.id], 1);
  }
  assert.equal(p.buyArmor('blackKnight'), false);
});
test('render errors preserve the original cause and a stopped world cannot move or hit', () => {
  const w = new CombatWorld({ weapon: 'blackKnightSword' });
  w.startMove(w.player, 'blackKnight.combo');
  const rig = new Rig(w.player);
  const id = w.player.data.motionId;
  const fn = MOTIONS[id];
  delete MOTIONS[id];
  try {
    assert.throws(() => rig.update(0, 0), e => {
      w.stopForEquipmentError(e);
      return e.code === 'MOTION_NOT_REGISTERED';
    });
    const before = w.clock;
    assert.equal(w.step(0.1), false);
    assert.equal(w.clock, before);
    assert.equal(w.drainEvents().filter(e => e.type === 'equipmentError').length, 1);
  } finally {
    MOTIONS[id] = fn;
    rig.dispose();
  }
});
test('upgrades affect every combo window and armor swaps do not compound the favor ring', () => {
  const w = new CombatWorld({
    weapon: 'blackKnightSword',
    ring: 'favor'
  });
  const p = w.player;
  p.weaponLevels = { blackKnightSword: 5 };
  const maxima = [
    p.maxHp,
    p.maxStamina
  ];
  for (const armorSet of ['blackKnight', 'havel', 'balder', 'knight']) {
    w.equip(p, { armorSet });
    assert.deepEqual([
      p.maxHp,
      p.maxStamina
    ], [maxima[0] + (armorSet === 'havel' ? 180 : 0), maxima[1]]);
  }
  p.stamina = 1000;
  w.startMove(p, 'blackKnight.combo');
  for (const stage of p.data.windows) {
    assert.equal(stage.ar, p.data.ar);
    assert.equal(stage.poise, p.data.poise);
  }
});
test('shield poke is an explicit spear move and preserves shield guarding through execution', () => {
  const w = new CombatWorld({ weapon: 'spear' });
  const p = w.player;
  p.guard = true;
  assert.equal(w.startAttack(p), true);
  assert.equal(p.data.moveId, 'spear.one.shieldPoke.0');
  assert.equal(p.guard, true);
  w.setState(p, 'idle');
  p.hasShield = false;
  const before = p.stamina;
  assert.equal(w.startMove(p, 'spear.one.shieldPoke.0'), false);
  assert.equal(p.stamina, before);
});
test('legacy tower shield input keeps its kick and no shield cannot start a parry', () => {
  const w = new CombatWorld({ shield: 'tower' });
  w.controls({
    pressed: { parry: true },
    held: {},
    move: {
      x: 0,
      y: 0
    }
  }, 0, 0);
  assert.equal(w.player.state, 'kick');
  w.setState(w.player, 'idle');
  w.player.hasShield = false;
  assert.equal(w.startParry(w.player), false);
});
test('saved armor equip and restore use the same validation before changing the selection', () => {
  const p = new Progression();
  p.data.ownedArmor.push('havel');
  const previous = ARMOR_SETS.havel.modelId;
  ARMOR_SETS.havel.modelId = 'missing.model';
  try {
    assert.throws(() => p.equip('havel', 'none'), e => e.code === 'EQUIPMENT_NOT_FOUND');
    assert.equal(p.data.armor, 'knight');
    assert.throws(() => new Progression({
      getItem: () => JSON.stringify({
        version: 1,
        ownedArmor: ['havel'],
        armor: 'havel'
      })
    }), e => e.code === 'EQUIPMENT_NOT_FOUND');
  } finally {
    ARMOR_SETS.havel.modelId = previous;
  }
});
test('armor changes cap temporary QA health and stamina at the resulting maxima', () => {
  const progress = new Progression();
  const w = new CombatWorld({ progression: progress });
  const p = w.player;
  p.hp = p.maxHp = 30000;
  p.stamina = p.maxStamina = 5000;
  w.equip(p, { armorSet: 'blackKnight' });
  assert.equal(p.hp, p.maxHp);
  assert.equal(p.hp, progress.stats().maxHp);
  assert.equal(p.stamina, p.maxStamina);
  assert.equal(p.stamina, progress.stats().maxStamina);
});
