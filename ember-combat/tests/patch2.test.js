import { createPatch2Fixture as fixture } from './helpers/patch2.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CombatWorld,
  actor
} from '../src/combat/world.js';
import {
  MOVES,
  ENEMY_ACTIONS
} from '../src/data/moves.js';
import {
  WEAPONS,
  LEGACY_WEAPON_IDS
} from '../src/data/weapons.js';
import { WAVE_DIFFICULTIES } from '../src/data/waves.js';
import { installPatch2 } from '../src/patches/Patch2.js';
import { installParryRiposteAssist } from '../src/patches/parry-riposte-assist.js';
import {
  keyboardMenuInput,
  moveMenuFocus
} from '../src/ui/menu-input.js';
import { confirmTitle } from '../src/ui/title-input.js';

function perform(world, weapon = 'blackKnightSword', input = 'light', twoHand = false) {
  const a = world.player;
  world.enemies = [];
  world.setState(a, 'idle');
  world.equip(a, { weapon });
  a.twoHand = twoHand;
  a.stamina = 1000;
  const button = input.replace('Hold', '');
  const controls = (pressed, held, released = {}, dt = 0.01) => world.controls({
    pressed,
    held,
    released,
    move: {
      x: 0,
      y: 0
    }
  }, dt, 0);
  controls({ [button]: true }, { [button]: true });
  if (input.endsWith('Hold')) {
    controls({}, { [button]: true }, {}, 0.36);
  } else {
    controls({}, {}, { [button]: true });
  }
  assert.equal(a.state, 'attack');
  return a;
}
for (const [index, difficulty] of Object.keys(WAVE_DIFFICULTIES).entries()) {
  test(`Patch2 ${ difficulty }: real inputs fund each hit, double named costs, and apply the Black Knight light exception`, () => {
    const {world, variants} = fixture();
    variants[index].click();
    assert.equal(world.waveMode, true);
    assert.equal(world.waveDifficulty, difficulty);
    assert.equal(world.wave, 1);
    assert.ok(world.enemies.every(enemy => WAVE_DIFFICULTIES[difficulty].types.includes(enemy.type)));
    for (const weapon of [
        'blackKnightSword',
        'balderSideSword',
        'rapier',
        'heavyKnightMace',
        'heavyKnightGreatsword',
        'silverKnightSword',
        'silverKnightSpear'
      ]) {
      for (const twoHand of [false, true]) {
        for (const input of ['light', 'lightHold', 'heavy', 'heavyHold']) {
          const a = perform(world, weapon, input, twoHand);
          const source = MOVES[a.data.moveId];
          const halfPower = weapon === 'blackKnightSword' && a.data.moveId === 'blackKnight.combo';
          const costMultiplier = halfPower ? 1 : 2;
          const totalCost = source.player.cost * costMultiplier;
          const perHitCost = totalCost / (source.sequence?.length || 1);
          assert.equal(a.stamina, 1000 - perHitCost, weapon + '/' + input);
          assert.equal(a.data.cost, totalCost);
          for (const frame of a.data.windows || [a.data]) {
            assert.equal(frame.cost, perHitCost);
          }
          for (const frame of [
              a.data,
              ...a.data.windows || []
            ]) {
            const expectedPower = WEAPONS[weapon].ar * (source.twoHanded ? 1.4 : 1) * (twoHand ? 1.08 : 1) * (halfPower ? 0.5 : 1);
            assert.equal(frame.ar, expectedPower);
          }
          assert.equal(a.duration, source.duration / 4);
        }
      }
    }
  });
}
test('Patch2 adds four wave buttons and the DPS report to shared keyboard/gamepad navigation', () => {
  const {world, doc, waveButtons, variants, normalButtons} = fixture();
  assert.equal(waveButtons.length, 9);
  assert.deepEqual(waveButtons.slice(0, 4), normalButtons);
  assert.match(doc.getElementById('patch2-wave-description').textContent, /ネームド武器スタミナ消費2倍/);
  for (const [index, button] of variants.entries()) {
    assert.match(button.textContent, /ネームド武器スタミナ消費2倍/);
    assert.match(button.textContent, new RegExp(Object.values(WAVE_DIFFICULTIES)[index].label));
    moveMenuFocus(waveButtons, waveButtons[waveButtons.indexOf(button) - 1], 1);
    assert.equal(doc.activeElement, button);
    confirmTitle('gamepad', button, waveButtons, () => assert.fail('must activate selected variant'));
    assert.equal(world.waveDifficulty, button.dataset.patch2WaveDifficulty);
    keyboardMenuInput({
      code: 'Enter',
      preventDefault() {
      },
      stopImmediatePropagation() {
      }
    }, waveButtons, button, () => {
    });
    assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  }
});
test('Patch2 selection survives wave transitions and retry but clears on home and normal starts', () => {
  const {world, variants, normalButtons} = fixture();
  variants[2].click();
  for (const enemy of world.enemies) {
    enemy.hp = 0;
    world.kill(enemy);
  }
  world.step(1 / 120);
  assert.equal(world.wave, 2);
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  world.reset({
    weapon: 'blackKnightSword',
    mode: 'wave',
    waveDifficulty: 'hard'
  });
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  world.reset();
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  normalButtons[2].click();
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  variants[0].click();
  world.reset({ weapon: 'blackKnightSword' });
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  world.reset({
    weapon: 'blackKnightSword',
    mode: 'wave'
  });
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
});
test('Patch2 preserves ordinary move costs and makes parries and criticals free', () => {
  const {world, variants} = fixture();
  variants[0].click();
  for (const weapon of LEGACY_WEAPON_IDS) {
    const a = perform(world, weapon);
    const source = MOVES[a.data.moveId];
    assert.equal(a.stamina, 1000 - source.cost);
    assert.equal(a.data.cost, source.cost);
  }
  const a = world.player;
  world.setState(a, 'idle');
  world.equip(a, { weapon: 'blackKnightSword' });
  a.stamina = 1000;
  world.spend(a, 20);
  assert.equal(a.stamina, 980);
  world.startParry(a);
  assert.equal(a.stamina, 980);
  world.setState(a, 'idle');
  world.startMove(a, 'blackKnight.charged');
  assert.equal(a.stamina, 980 - MOVES['blackKnight.charged'].player.cost);
  assert.equal(a.data.cost, MOVES['blackKnight.charged'].player.cost);
  world.setState(a, 'idle');
  a.stamina = 1000;
  const target = actor('hollow', a.x, a.z - 1, { angle: 0 });
  world.enemies = [target];
  world.setState(target, 'parried', 2.6, { parriedBy: a.id });
  assert.equal(world.startAttack(a), true);
  assert.equal(a.state, 'critical');
  assert.equal(a.stamina, 1000);
});
test('Patch2 never modifies enemy executions or another world instance', () => {
  const {world, variants} = fixture();
  variants[3].click();
  const plain = new CombatWorld({
    weapon: 'blackKnightSword',
    mode: 'wave'
  });
  assert.equal(perform(plain).data.cost, MOVES['blackKnight.combo'].player.cost);
  for (const [type, actions] of Object.entries(ENEMY_ACTIONS)) {
    for (const id of Object.values(actions)) {
      const enemy = actor(type, 0, 0);
      const baseline = actor(type, 0, 0);
      assert.equal(world.startMove(enemy, id), true);
      assert.equal(plain.startMove(baseline, id), true);
      assert.equal(enemy.stamina, baseline.stamina);
      for (const key of ['cost', 'ar', 'duration', 'windup', 'active', 'recovery', 'playbackRate']) {
        assert.equal(enemy.data[key], baseline.data[key], `${ id }.${ key }`);
      }
      assert.deepEqual(enemy.data.windows, baseline.data.windows);
    }
  }
});
test('Patch2 rejects an unaffordable first hit without entering the motion or spending stamina', () => {
  const {world, variants} = fixture();
  variants[0].click();
  world.enemies = [];
  const player = world.player;
  player.stamina = 34;
  assert.equal(world.startMove(player, 'blackKnight.combo'), false);
  assert.equal(player.state, 'idle');
  assert.equal(player.stamina, 34);
  player.stamina = 100;
  assert.equal(world.startMove(player, 'blackKnight.combo'), true);
  assert.equal(player.stamina, 65);
  assert.equal(world.startMove(player, 'blackKnight.combo'), false);
  assert.equal(player.stamina, 65);
});
test('Patch2 detaches cleanly without disturbing the existing assist and can be reattached once', () => {
  const f = fixture({ assist: true });
  const {world, variants, waveButtons, doc, originalMethods, remove} = f;
  assert.equal(installPatch2({
    world,
    waveButtons,
    document: doc
  }), remove);
  assert.equal(waveButtons.length, 9);
  variants[0].click();
  variants[0].focus();
  perform(world);
  remove();
  remove();
  assert.equal(waveButtons.length, 4);
  assert.equal(doc.getElementById('patch2-wave-panel'), undefined);
  assert.equal(doc.activeElement, waveButtons[0]);
  for (const [name, original] of Object.entries(originalMethods)) {
    assert.equal(world[name], original);
  }
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  const detachAgain = installPatch2({
    world,
    waveButtons,
    document: doc
  });
  assert.equal(waveButtons.length, 9);
  waveButtons[4].click();
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  detachAgain();
});
test('Patch2 disabled switch adds no buttons or combat hooks', () => {
  const {world, waveButtons, doc, originalMethods, remove} = fixture({ enabled: false });
  assert.equal(waveButtons.length, 4);
  assert.equal(doc.getElementById('patch2-wave-panel'), undefined);
  for (const [name, original] of Object.entries(originalMethods)) {
    assert.equal(world[name], original);
  }
  waveButtons[0].click();
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  remove();
});
