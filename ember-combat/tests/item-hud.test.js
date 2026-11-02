import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HUD } from '../src/ui/hud.js';
import {
  ITEMS,
  WEAPONS,
  SHIELDS
} from '../src/data/combat.js';
import { CombatWorld } from '../src/combat/world.js';
test('HUD follows consumables and weapons through selection, pending changes and reset', () => {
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
    const artwork = new Set();
    for (const item of ITEMS) {
      draw();
      const icon = nodes.get('consumable-icon');
      assert.equal(icon.dataset.item, item.id);
      assert.equal(icon.attributes['aria-label'], item.label);
      assert.ok(icon.innerHTML.includes('<path'));
      artwork.add(icon.innerHTML);
      assert.equal(nodes.get('flask-label').textContent, item.label + ' · 十字↓ / Vで切替');
      assert.equal(nodes.get('flasks').textContent, item.id === 'estus' ? world.flasks : world.itemCounts[item.id]);
      select('itemNext');
    }
    assert.equal(artwork.size, ITEMS.length, 'every consumable has distinct artwork');
    draw();
    assert.equal(nodes.get('consumable-icon').dataset.item, 'estus');
    select('itemPrev');
    world.itemCounts.defense = 0;
    draw();
    assert.equal(nodes.get('consumable-icon').dataset.item, 'defense');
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
    assert.equal(nodes.get('consumable-icon').dataset.item, 'estus');
    assert.equal(nodes.get('weapon-icon').dataset.weapon, 'sword');
    assert.equal(nodes.get('shield-icon').dataset.shield, 'kite');
  } finally {
    globalThis.document = original;
  }
});
