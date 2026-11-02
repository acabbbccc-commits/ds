import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Progression,
  PROGRESS_KEY,
  emptyAllocation,
  levelCost
} from '../src/core/progression.js';
import {
  ARMOR_SETS,
  equipmentStats
} from '../src/data/equipment.js';
import { CombatWorld } from '../src/combat/world.js';
import { Rig } from '../src/render/rig.js';

function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value)
  };
}

function kill(w, a) {
  a.hp = 0;
  w.kill(a);
}
test('allocation previews cumulative level costs, commits all three attributes atomically and persists', () => {
  const saved = storage();
  const p = new Progression(saved);
  p.earn(1000);
  const plan = {
    vitality: 1,
    endurance: 1,
    estus: 1
  };
  const q = p.quote(plan);
  assert.equal(q.cost, levelCost(1) + levelCost(2) + levelCost(3));
  assert.equal(q.level, 4);
  assert.deepEqual(q.stats, {
    maxHp: 624,
    maxStamina: 145,
    estusHeal: 330
  });
  assert.equal(p.data.souls, 1000);
  assert.equal(p.level, 1, 'preview cannot spend souls');
  assert.equal(p.levelUp(plan), true);
  assert.equal(p.data.souls, 1000 - q.cost);
  const reloaded = new Progression(saved);
  assert.deepEqual(reloaded.data, p.data);
  assert.equal(reloaded.level, 4);
  const before = JSON.stringify(p.data);
  for (const invalid of [
      {
        vitality: 99,
        endurance: 0,
        estus: 0
      },
      {
        vitality: -1,
        endurance: 0,
        estus: 0
      },
      {
        vitality: 0.5,
        endurance: 0,
        estus: 0
      },
      emptyAllocation()
    ]) {
    assert.equal(p.levelUp(invalid), false);
  }
  assert.equal(JSON.stringify(p.data), before);
});
test('stamina growth caps at 205, estus and HP have independent caps and ring bonuses follow growth', () => {
  const p = new Progression(storage());
  p.earn(1000000);
  assert.equal(p.levelUp({
    vitality: 2,
    endurance: 13,
    estus: 2
  }), true);
  assert.equal(p.stats().maxStamina, 205);
  assert.equal(p.quote({
    vitality: 0,
    endurance: 1,
    estus: 0
  }), null);
  const w = new CombatWorld({ progression: p });
  p.equip('knight', 'favor');
  w.reset();
  assert.equal(w.player.maxStamina, 246);
  assert.equal(w.player.maxHp, Math.round(654 * 1.2));
  assert.equal(w.player.estusHeal, 360);
  w.aiFrozen = true;
  w.player.hp = 100;
  w.heal(w.player);
  for (let i = 0; i < 80; i++) {
    w.step(1 / 120);
  }
  assert.equal(w.player.hp, 460, 'actual estus animation uses upgraded healing');
});
test('souls from each enemy survive defeat, victory, retry, title and reload without duplicate rewards', () => {
  const saved = storage();
  const p = new Progression(saved);
  const w = new CombatWorld({ progression: p });
  kill(w, w.enemies[0]);
  assert.equal(p.data.souls, 60);
  w.kill(w.enemies[0]);
  assert.equal(p.data.souls, 60);
  kill(w, w.player);
  assert.equal(w.outcome, 'defeat');
  assert.equal(p.data.souls, 60);
  w.reset();
  assert.equal(w.souls, 0);
  assert.equal(w.totalSouls, 60);
  for (const e of w.enemies) {
    kill(w, e);
  }
  assert.equal(w.outcome, 'victory');
  assert.equal(w.totalSouls, 140);
  assert.equal(new Progression(saved).data.souls, 140);
  w.reset({
    progression: p,
    mode: 'wave'
  });
  kill(w, w.enemies[0]);
  const balance = p.data.souls;
  w.step(1 / 120);
  assert.equal(p.data.souls, balance, 'wave transitions cannot credit the run again');
});
test('only finalized sets are sold; buying is once per whole set and equipping requires ownership', () => {
  const p = new Progression(storage());
  assert.deepEqual(Object.keys(ARMOR_SETS).filter(id => ARMOR_SETS[id].price !== null), ['knight', 'havel']);
  assert.ok(p.data.ownedArmor.includes('havel'));
  p.data.ownedArmor = ['knight'];
  assert.equal(p.equip('havel', 'havel'), false);
  assert.equal(p.buyArmor('havel'), false);
  p.earn(5000);
  assert.equal(p.buyArmor('havel'), true);
  assert.equal(p.data.souls, 0);
  p.earn(5000);
  assert.equal(p.buyArmor('havel'), false);
  assert.equal(p.data.souls, 5000);
  assert.equal(p.buyArmor('toString'), false);
  assert.equal(p.equip('havel', 'unknown'), false);
  assert.equal(p.equip('havel', 'wolf'), true);
  const w = new CombatWorld({
    progression: p,
    load: 20,
    ring: 'none'
  });
  assert.equal(w.player.armorSet, 'havel');
  assert.equal(w.player.maxPoise, 161);
  assert.equal(w.player.defense, 240);
  assert.equal(w.player.load, 110);
  assert.equal(w.startRoll(w.player, {
    x: 1,
    z: 0
  }), false);
  p.equip('havel', 'havel');
  w.reset();
  assert.ok(Math.abs(w.player.load - 110 / 1.5) < 1e-9);
  assert.equal(w.startRoll(w.player, {
    x: 1,
    z: 0
  }), true);
  p.equip('knight', 'none');
  w.reset();
  assert.equal(w.player.load, 35);
  assert.equal(w.player.defense, 118);
  assert.equal(w.player.maxPoise, 21);
});
test('Havel armor reduces actual physical damage and its rendered set has distinct geometry', () => {
  const knight = new CombatWorld({ armorSet: 'knight' });
  const havel = new CombatWorld({ armorSet: 'havel' });
  for (const w of [knight, havel]) {
    w.player.x = 0;
    w.player.z = 1;
    w.enemies[0].x = 0;
    w.enemies[0].z = 0;
    w.hit(w.enemies[0], w.player, {
      ar: 172,
      poise: 35,
      kind: 'light'
    });
  }
  assert.ok(havel.player.maxHp - havel.player.hp < knight.player.maxHp - knight.player.hp);
  assert.equal(knight.player.state, 'stagger');
  assert.equal(havel.player.state, 'idle');
  const rigs = [
    new Rig(knight.player),
    new Rig(havel.player)
  ];
  assert.notEqual(rigs[0].armor.color.getHex(), rigs[1].armor.color.getHex());
  assert.ok(rigs[1].spine.children.find(c => c.name.startsWith('armor:')).children[0].geometry.parameters.width > rigs[0].spine.children.find(c => c.name.startsWith('armor:')).children[0].geometry.parameters.width);
  for (const rig of rigs) {
    rig.update(0.016, 1);
    assert.ok(rig.root.matrixWorld.elements.every(Number.isFinite));
    rig.dispose();
  }
});
test('both outcomes restore HP, stamina, all consumables and status once the result opens', () => {
  for (const victory of [false, true]) {
    const w = new CombatWorld();
    assert.equal(w.restoreAfterBattle(), false);
    Object.assign(w.player, {
      hp: 1,
      stamina: -20,
      poison: 40,
      toxic: 20,
      bleed: 80,
      poisonBuild: 90,
      curseBuild: 70,
      staminaBuff: 30,
      ironTimer: 20,
      basePoise: 21,
      maxPoise: 121,
      buff: 'fire',
      buffTimer: 90
    });
    w.flasks = 0;
    for (const id of Object.keys(w.itemCounts)) {
      w.itemCounts[id] = 0;
    }
    if (victory) {
      for (const e of w.enemies) {
        kill(w, e);
      }
    } else {
      kill(w, w.player);
    }
    const outcome = w.outcome;
    assert.equal(w.restoreAfterBattle(), true);
    assert.equal(w.outcome, outcome);
    assert.equal(w.player.hp, w.player.maxHp);
    assert.equal(w.player.stamina, w.player.maxStamina);
    assert.equal(w.flasks, 5);
    assert.ok(Object.values(w.itemCounts).every(n => n === 3));
    assert.equal(w.player.poison, 0);
    assert.equal(w.player.toxic, 0);
    assert.equal(w.player.bleed, 0);
    assert.equal(w.player.curseBuild, 0);
    assert.equal(w.player.buff, 'none');
    assert.equal(w.player.maxPoise, 21);
    assert.equal(w.restoreAfterBattle(), false);
  }
});
test('victory cannot turn into defeat from poison, bleed, curse or a late hit during the result delay', () => {
  const w = new CombatWorld();
  w.player.hp = 1;
  w.player.poison = 40;
  w.player.toxic = 40;
  w.player.bleed = 100;
  w.player.curseBuild = 100;
  for (const e of w.enemies) {
    kill(w, e);
  }
  for (let i = 0; i < 250; i++) {
    w.step(1 / 120);
  }
  assert.equal(w.hit(w.enemies[0], w.player, {
    ar: 1000,
    poise: 100
  }), false);
  assert.equal(w.outcome, 'victory');
  assert.equal(w.player.hp, 1);
  assert.equal(w.events.some(e => e.type === 'defeat'), false);
  w.restoreAfterBattle();
  assert.equal(w.player.hp, w.player.maxHp);
});
test('corrupt saves and unavailable storage are handled without trusting injected stats or losing in-memory earnings', () => {
  const saved = storage();
  saved.setItem(PROGRESS_KEY, JSON.stringify({
    version: 1,
    souls: -20,
    attributes: {
      vitality: Infinity,
      endurance: 99,
      estus: 2
    },
    ownedArmor: ['havel', 'havel', 'unknown'],
    armor: 'unknown',
    ring: 'unknown',
    maxHp: 99999
  }));
  const p = new Progression(saved);
  assert.equal(p.data.souls, 0);
  assert.equal(p.data.armor, 'knight');
  assert.equal(p.data.ring, 'none');
  assert.equal(p.stats().maxHp, 594);
  assert.equal(p.stats().estusHeal, 360);
  assert.deepEqual(p.data.ownedArmor, ['knight', 'havel']);
  const broken = new Progression({
    getItem() {
      throw Error('blocked');
    },
    setItem() {
      throw Error('blocked');
    }
  }, { ring: 'wolf' });
  broken.earn(800);
  assert.equal(broken.data.souls, 800);
  assert.equal(broken.saveError, true);
  assert.equal(broken.data.ring, 'wolf');
  assert.deepEqual(equipmentStats(p.stats(), 'knight', 'none').maxHp, 594);
});
