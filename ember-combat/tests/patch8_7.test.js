import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { Group, PerspectiveCamera, Scene } from 'three';
import { PATCH8_EFFECTS, PATCH8_SUMMONER_PARTS } from '../patch8.js';
import { PATCH8_2_EFFECTS } from '../patch8_2.js';
import { PATCH8_3_EFFECTS } from '../patch8_3.js';
import { PATCH8_6_EFFECTS } from '../patch8_6.js';
import { installPatch8_7 } from '../patch8_7.js';
import { installPatch10 } from '../patch10.js';
import { installPatch10_1 } from '../patch10_1.js';
import { CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';
import { areaVisuals } from '../src/render/patch8-aoe-effects.js';
import { createPatch8PartEffects } from '../src/render/patch8-part-effects.js';
import { createPatch8PoisonEffects } from '../src/render/patch8-poison-effects.js';

const origin = { x: 0, y: 0, z: 0 };
const player = { x: 0, y: 0, z: -1.8 };
const effects = { ...PATCH8_EFFECTS, ...PATCH8_2_EFFECTS, ...PATCH8_3_EFFECTS, ...PATCH8_6_EFFECTS, ...PATCH8_SUMMONER_PARTS };

function recordShape(root, hash, id) {
  assert.ok(root?.children.length, id);
  root.updateMatrixWorld(true);
  let meshes = 0;
  root.traverse(object => {
    const positions = object.geometry?.attributes.position.array;
    if (!positions) return;
    meshes++;
    assert.ok(positions.every(Number.isFinite), id);
    const transform = object.matrixWorld.elements;
    assert.ok(transform.every(Number.isFinite), id);
    hash.update(Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength));
    hash.update(JSON.stringify(transform.map(value => Math.round(value * 1000))));
  });
  assert.ok(meshes > 0, id);
}

test('every patch8 part has a finite cue with distinct geometry or motion independent of color', () => {
  const scene = new Scene();
  const visuals = createPatch8PartEffects({ scene, camera: new PerspectiveCamera() });
  const poison = createPatch8PoisonEffects(scene);
  const root = scene.getObjectByName('patch8-part-effects');
  const poisonRoot = scene.getObjectByName('patch8-poison-effects');
  const seen = new Map();

  for (const [id, part] of Object.entries(effects)) {
    const hash = createHash('sha256');
    const decorate = areaVisuals[id] ?? visuals.field(id);
    if (decorate) {
      const decoration = new Group();
      const field = { radius: 2.4, color: 0xffffff, charges: 2, interval: 0.6 };
      const frame = decorate(decoration, field);
      frame(0.1, 0);
      recordShape(decoration, hash, id);
      frame(0.6, 0.8);
      recordShape(decoration, hash, id);
      decoration.traverse(object => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
    } else {
      visuals.play(id, origin, { player, phase: part.summonerOnly ? 'summon' : 'activate' });
      if (root.children.length) {
        recordShape(root.children[0], hash, id);
        visuals.update(0.21);
        recordShape(root.children[0], hash, id);
        visuals.clear();
      } else {
        poison.play(id, origin, { from: player });
        recordShape(poisonRoot.children[0], hash, id);
        poison.update(0.19);
        recordShape(poisonRoot.children[0], hash, id);
        poison.clear();
      }
    }
    const signature = hash.digest('hex');
    assert.ok(!seen.has(signature), `${id} and ${seen.get(signature)} share a cue`);
    seen.set(signature, id);
  }

  visuals.dispose();
  poison.dispose();
  assert.equal(scene.children.length, 0);
});

test('regular combo stages play primary, borrowed, modifier and placed-field cues', () => {
  const progression = new Progression({ getItem() {}, setItem() {} });
  progression.data.comboParts = {
    slots: [1, 2, 3],
    items: [
      ['repeat_next', 'poison_double'],
      ['followup', 'ground_tempo'],
      ['guard_charge', 'fire_charge']
    ].map(([effectId, secondaryEffectId], index) => ({
      id: index + 1, effectId, secondaryEffectId, button: 'light', rhythmId: 'longShortShort'
    }))
  };
  const world = new CombatWorld({ progression, weapon: 'sword', encounter: 'group',
    combo: { showDemonstration: false, continuousCombos: false } });
  const context = { world, scene: { scene: new Scene(), update() {} } };
  const patch = installPatch8_7(context);
  const root = context.scene.scene.getObjectByName('patch8-part-effects');
  world.aiFrozen = true;
  const enemy = world.enemies[0];
  Object.assign(enemy, { x: 0, z: 2, hp: 20000, maxHp: 20000 });
  world.setState(enemy, 'parried', 2.5, { parriedBy: world.player.id });
  const session = world.comboState.session;
  const dt = 1 / 120;
  const step = (pressed = {}) => world.step(dt, { move: { x: 0, y: 0 }, held: {}, released: {}, pressed });

  for (const note of session.chart.notes) {
    while (session.elapsed + dt + 1e-8 < note.time) step();
    step({ [note.button]: true });
  }
  for (let ticks = 0; world.comboState.session === session; ticks++) {
    assert.ok(ticks < 1200);
    step();
  }

  const events = world.drainEvents();
  const uses = Object.fromEntries(events.filter(event => event.type === 'patch8EffectActivated')
    .map(({ effectId, count }) => [effectId, count]));
  assert.deepEqual(uses, { repeat_next: 1, poison_double: 1, followup: 2, ground_tempo: 2, guard_charge: 1, fire_charge: 1 });
  for (const id of Object.keys(uses)) assert.ok(root.getObjectByName(id), id);
  const field = context.scene.scene.getObjectByName('patch8-ground-field');
  assert.ok(field.children[2]?.children.length);
  const guard = root.getObjectByName('guard_charge');
  assert.equal(guard.position.y, world.player.y + 0.03);
  context.mode = 'pause';
  context.scene.update(1);
  assert.equal(root.getObjectByName('guard_charge'), guard);
  context.mode = 'play';
  context.scene.update(1);
  assert.equal(root.children.length, 0);
  world.reset();
  assert.equal(context.scene.scene.getObjectByName('patch8-ground-field'), undefined);
  patch.uninstall();
  assert.equal(root.parent, null);
});

test('summoner parts play once at the summoned ally on a perfect combo', () => {
  const progression = new Progression({ getItem() {}, setItem() {} });
  progression.data.comboParts = {
    slots: [1, null, null],
    items: [{
      id: 1, effectId: 'summon_twin_gate', secondaryEffectId: 'summon_guardian', button: 'light', rhythmId: 'longShortShort'
    }]
  };
  const world = new CombatWorld({ progression, combo: { showDemonstration: false } });
  const context = {
    world, progression,
    scene: { scene: new Scene(), cameraRig: {}, rigs: [], update() {} },
    hud: { enemyEls: new Map() }, start() {}
  };
  installPatch8_7(context);
  installPatch10(context, { random: () => 0 });
  installPatch10_1(context, null);
  world.reset({ encounter: 'soldier-solo', playerMode: 'summoner', progression });
  world.setState(world.live()[0], 'parried', 2.6, { parriedBy: world.player.id });
  const combo = world.comboState;
  const session = combo.session;
  const root = context.scene.scene.getObjectByName('patch8-part-effects');
  assert.equal(root.children.length, 0);

  for (const note of session.chart.notes) {
    combo.advanceInput(note.time + 0.04 - session.elapsed, { [note.button]: true });
  }
  combo.advanceInput(session.chart.previewSeconds + session.chart.inputSeconds + 0.01 - session.elapsed, {});

  const allies = world.enemies.filter(actor => actor.summonOwner === world.player);
  assert.equal(allies.length, 2);
  assert.deepEqual(root.children.map(group => group.name), ['summon_twin_gate', 'summon_guardian']);
  for (const group of root.children) {
    assert.deepEqual(group.position.toArray(), [allies[0].x, allies[0].y + 0.03, allies[0].z]);
  }
});
