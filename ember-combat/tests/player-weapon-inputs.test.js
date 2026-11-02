import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';
import {
  WEAPON_ICONS,
  updateWeaponIcon
} from '../src/ui/weapon-icons.js';
const assignments = {
  blackKnightSword: ['blackKnight', 'combo', 'pound', 'golf', 'stab'],
  balderSideSword: ['balderSword', 'thrust', 'doubleThrust', 'doubleSlash', 'tripleSlash'],
  rapier: ['balderRapier', 'quickThrust', null, 'doubleThrust', null],
  heavyKnightMace: ['heavyMace', 'swing', 'doubleSwing', 'slam', 'charge'],
  heavyKnightGreatsword: ['heavyGreatsword', 'swing', 'doubleSwing', 'slam', 'charge'],
  silverKnightSword: ['silverSword', 'thrust', 'rightSlash', 'runningSlash', 'tripleSlash'],
  silverKnightSpear: ['silverSpear', 'lunge', 'triplePoke', 'spin', 'spinThrust']
};

function fixture(weapon, twoHand = false) {
  const w = new CombatWorld({ weapon });
  w.enemies = [];
  w.player.twoHand = twoHand;
  w.player.stamina = 1000;
  return w;
}

function frame(w, pressed = {}, held = {}, released = {}, dt = 0) {
  w.controls({
    pressed,
    held,
    released,
    move: {
      x: 0,
      y: 0
    }
  }, dt, 0);
}
for (const [weapon, [prefix, r1, r1Hold, r2, r2Hold]] of Object.entries(assignments)) {
  for (const twoHand of [false, true]) {
    for (const [button, tap, hold] of [['light',r1,r1Hold], ['heavy',r2,r2Hold]]) {
      const tapName = weapon === 'balderSideSword' && twoHand && button === 'light' ? 'heavySlash' : tap;
      test(`${ weapon } ${ twoHand ? 'two' : 'one' } ${ button }: short press and hold`, () => {
        const w = fixture(weapon, twoHand);
        const a = w.player;
        frame(w, { [button]: true }, { [button]: true }, {}, 0.01);
        if (hold) {
          assert.equal(a.state, 'idle');
          frame(w, {}, { [button]: true }, {}, 0.32);
          assert.equal(a.state, 'idle');
          frame(w, {}, {}, { [button]: true });
        }
        assert.equal(a.data.moveId, `${ prefix }.${ tapName }`);
        assert.ok(a.stamina < 1000);
        const long = fixture(weapon, twoHand);
        frame(long, { [button]: true }, { [button]: true }, {}, 0.01);
        frame(long, {}, { [button]: true }, {}, 0.35);
        assert.equal(long.player.data.moveId, `${ prefix }.${ hold || tapName }`);
        long.setState(long.player, 'idle');
        frame(long, {}, { [button]: true }, {}, 1);
        frame(long, {}, {}, { [button]: true });
        assert.equal(long.events.filter(e => e.type === 'attackStart').length, 1);
      });
    }
  }
  test(`${ weapon }: tap between render frames and dedicated HUD art`, () => {
    const w = fixture(weapon);
    frame(w, { light: true }, {}, { light: true });
    assert.equal(w.player.data.moveId, `${ prefix }.${ r1 }`);
    const icon = {
      dataset: {},
      setAttribute(k, v) {
        this[k] = v;
      }
    };
    updateWeaponIcon(icon, weapon);
    assert.equal(icon.innerHTML, WEAPON_ICONS[weapon]);
    assert.ok(icon.innerHTML.includes('<path'));
  });
}
test('switching weapon, resetting and clearing input cancel an unfinished hold', () => {
  const w = fixture('blackKnightSword');
  frame(w, { light: true }, { light: true }, {}, 0.2);
  frame(w, { weaponNext: true }, { light: true }, {}, 0.2);
  assert.equal(w.player.weapon, 'balderSideSword');
  frame(w, {}, {}, { light: true });
  assert.equal(w.player.state, 'idle');
  frame(w, { light: true }, { light: true }, {}, 0.2);
  frame(w);
  frame(w, {}, {}, { light: true });
  assert.equal(w.player.state, 'idle');
  frame(w, { light: true }, { light: true }, {}, 0.2);
  w.reset();
  assert.deepEqual(w.attackHolds, {});
});
test('movement and sprint do not override the additional weapon assignments', () => {
  const w = fixture('silverKnightSpear');
  w.controls({
    pressed: { heavy: true },
    held: {
      heavy: true,
      dodge: true
    },
    move: {
      x: 0,
      y: -1
    }
  }, 0.1, 0);
  w.controls({
    released: { heavy: true },
    held: { dodge: true },
    move: {
      x: 0,
      y: -1
    }
  }, 0.1, 0);
  assert.equal(w.player.data.moveId, 'silverSpear.spin');
});
test('all seven dedicated weapon illustrations are different', () => {
  assert.equal(new Set(Object.keys(assignments).map(id => WEAPON_ICONS[id])).size, 7);
});
