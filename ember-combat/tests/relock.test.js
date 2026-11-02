import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CombatWorld,
  actor
} from '../src/combat/world.js';

function fixture() {
  const w = new CombatWorld({ encounter: 'group' });
  Object.assign(w.player, {
    x: 0,
    z: 0
  });
  const [target, far, near] = w.enemies;
  Object.assign(target, {
    x: 0,
    z: 1,
    hp: 1
  });
  Object.assign(far, {
    x: 5,
    z: 0
  });
  Object.assign(near, {
    x: 2,
    z: 0
  });
  w.lock = target;
  return {
    w,
    target,
    far,
    near
  };
}

function finish(w, target, kind = 'riposte') {
  w.startCritical(w.player, target, kind);
  w.drainEvents();
  w.updateActor(w.player, 0.83);
  assert.equal(target.hp, 0);
}
test('lethal riposte switches to the nearest living lockable enemy and emits lock', () => {
  const {w, target, near} = fixture();
  w.enemies.push(actor('hollow', 0, 0, { hp: 0 }));
  finish(w, target);
  assert.equal(w.lock, near);
  assert.ok(w.events.some(e => e.type === 'lock' && e.id === near.id));
});
test('relock excludes obstructed and distant enemies', () => {
  const {w, target, near, far} = fixture();
  w.lineOfSight = (a, b) => b !== near;
  finish(w, target);
  assert.equal(w.lock, far);
  const other = fixture();
  other.near.x = 30;
  other.far.x = 40;
  finish(other.w, other.target);
  assert.equal(other.w.lock, null);
});
test('unlocked ripostes and backstabs do not acquire a new target', () => {
  for (const kind of ['riposte', 'backstab']) {
    const {w, target} = fixture();
    if (kind === 'riposte') {
      w.lock = null;
    }
    finish(w, target, kind);
    assert.equal(w.lock, null);
  }
});
test('the last enemy dying leaves lock cleared and completes combat', () => {
  const {w, target} = fixture();
  w.enemies = [target];
  finish(w, target);
  assert.equal(w.lock, null);
  assert.equal(w.finished, true);
  assert.ok(w.events.some(e => e.type === 'victory'));
});
