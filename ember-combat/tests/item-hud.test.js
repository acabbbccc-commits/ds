import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HUD } from '../src/ui/hud.js';
import {
  WEAPONS,
  SHIELDS
} from '../src/data/combat.js';
import { CombatWorld } from '../src/combat/world.js';
test('HUD follows estus and weapons through selection, pending changes and reset', () => {
  const nodes = new Map();
  const node = () => ({
    style: {},
    dataset: {},
    attributes: {},
    innerHTML: '',
    classList: {
      toggle() {
      }
    },
    parentElement: {
      classList: {
        toggle() {
        }
      }
    },
    setAttribute(key, value) {
      this.attributes[key] = value;
    },
    querySelector() {
      return node();
    },
    append() {
    },
    replaceChildren() {
    }
  });
  const original = globalThis.document;
  globalThis.document = {
    getElementById(id) {
      if (!nodes.has(id)) {
        nodes.set(id, node());
      }
      return nodes.get(id);
    },
    createElement: node,
    createElementNS: node
  };
  try {
    const world = new CombatWorld();
    world.enemies = [];
    const hud = new HUD({ parryGauge: false });
    const draw = () => hud.update(1 / 60, world, {
      project: () => ({
        x: 0,
        y: 0,
        visible: true
      })
    }, false);
    const select = action => world.controls({
      pressed: { [action]: true },
      held: {},
      move: {
        x: 0,
        y: 0
      }
    }, 0, 0);
    draw();
    assert.equal(nodes.get('flask-label').textContent, 'エスト瓶');
    assert.equal(nodes.get('flasks').textContent, 5);
    world.heal(world.player);
    draw();
    assert.equal(nodes.get('flasks').textContent, 4);
    world.updateActor(world.player, 1.1);
    world.flasks = 0;
    draw();
    assert.equal(nodes.get('flasks').textContent, 0);
    const weaponArtwork = new Set();
    for (const [id, weapon] of Object.entries(WEAPONS)) {
      draw();
      const icon = nodes.get('weapon-icon');
      assert.equal(icon.dataset.weapon, id);
      assert.equal(icon.attributes['aria-label'], weapon.label);
      assert.equal(nodes.get('weapon-name').textContent, weapon.label);
      assert.ok(icon.innerHTML.includes('<path'));
      weaponArtwork.add(icon.innerHTML);
      select('weaponNext');
    }
    assert.equal(weaponArtwork.size, Object.keys(WEAPONS).length);
    draw();
    assert.equal(nodes.get('weapon-icon').dataset.weapon, 'sword');
    world.player.state = 'attack';
    select('weaponNext');
    draw();
    assert.equal(nodes.get('weapon-icon').dataset.weapon, 'sword', 'pending switch keeps the equipped artwork');
    world.player.state = 'idle';
    world.controls({
      pressed: {},
      held: {}
    }, 0, 0);
    draw();
    assert.equal(nodes.get('weapon-icon').dataset.weapon, 'axe');
    const shieldArtwork = new Set();
    for (const [id, shield] of Object.entries(SHIELDS)) {
      draw();
      const icon = nodes.get('shield-icon');
      assert.equal(icon.dataset.shield, id);
      assert.equal(icon.attributes['aria-label'], shield.label);
      assert.equal(nodes.get('shield-name').textContent, shield.label + ' · 十字← / Zで切替');
      assert.ok(icon.innerHTML.includes('<path'));
      shieldArtwork.add(icon.innerHTML);
      select('shieldNext');
    }
    assert.equal(shieldArtwork.size, Object.keys(SHIELDS).length);
    draw();
    assert.equal(nodes.get('shield-icon').dataset.shield, 'kite');
    world.player.state = 'attack';
    select('shieldNext');
    draw();
    assert.equal(nodes.get('shield-icon').dataset.shield, 'kite');
    world.player.state = 'idle';
    world.controls({
      pressed: {},
      held: {}
    }, 0, 0);
    draw();
    assert.equal(nodes.get('shield-icon').dataset.shield, 'cracked');
    world.reset();
    hud.reset(world);
    draw();
    assert.equal(nodes.get('flasks').textContent, 5);
    assert.equal(nodes.get('weapon-icon').dataset.weapon, 'sword');
    assert.equal(nodes.get('shield-icon').dataset.shield, 'kite');
  } finally {
    globalThis.document = original;
  }
});
